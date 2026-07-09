const { spawnSync } = require("node:child_process");
const path = require("node:path");

const {
  createProfile,
  getAcsHome,
  listProfiles,
  loadProfile,
} = require("./profile-store");
const { materializeEnvironment } = require("./materializer");

function parseOptions(args) {
  const options = { _: [], passthrough: [] };
  let passthrough = false;

  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (passthrough) {
      options.passthrough.push(arg);
      continue;
    }
    if (arg === "--") {
      passthrough = true;
      continue;
    }
    if (arg === "--dry-run") {
      options.dryRun = true;
      continue;
    }
    if (arg === "--force") {
      options.force = true;
      continue;
    }
    if (arg === "--preset" || arg === "--cwd") {
      options[arg.slice(2)] = args[index + 1];
      index += 1;
      continue;
    }
    options._.push(arg);
  }

  return options;
}

function parseCommandString(commandText) {
  if (!commandText || !commandText.trim()) {
    return null;
  }

  const words = [];
  let current = "";
  let quote = null;
  let escaping = false;

  for (const char of commandText.trim()) {
    if (escaping) {
      current += char;
      escaping = false;
      continue;
    }
    if (char === "\\") {
      escaping = true;
      continue;
    }
    if (quote) {
      if (char === quote) {
        quote = null;
      } else {
        current += char;
      }
      continue;
    }
    if (char === "'" || char === '"') {
      quote = char;
      continue;
    }
    if (/\s/.test(char)) {
      if (current) {
        words.push(current);
        current = "";
      }
      continue;
    }
    current += char;
  }

  if (quote) {
    throw new Error("Unclosed quote in ACS_CLAUDE_COMMAND");
  }
  if (escaping) {
    current += "\\";
  }
  if (current) {
    words.push(current);
  }

  return words.length > 0 ? words : null;
}

function shellQuote(value) {
  if (/^[A-Za-z0-9_./:@%+=,-]+$/.test(value)) {
    return value;
  }
  return `'${value.replace(/'/g, "'\\''")}'`;
}

function formatEnv(env) {
  return Object.entries(env)
    .map(([key, value]) => `${key}=${shellQuote(String(value))}`)
    .join(" ");
}

function buildLaunch({ agent, run, profile, cwd, extraArgs = [], defaultAgentCommand = null }) {
  const profileEnv = profile.env || {};
  if (agent === "codex") {
    const codex = profile.codex || {};
    const commandVector = Array.isArray(codex.command) && codex.command.length > 0
      ? codex.command
      : defaultAgentCommand || ["codex"];
    const [command, ...commandArgs] = commandVector;
    const env = { ...profileEnv, CODEX_HOME: run.codexHome };
    const args = [
      ...commandArgs,
      "-C",
      path.resolve(cwd),
      ...(codex.args || []),
      ...extraArgs,
    ];
    return {
      command,
      args,
      cwd: path.resolve(cwd),
      env,
      display: `${formatEnv(env)} ${shellQuote(command)} ${args.map(shellQuote).join(" ")}`,
    };
  }

  if (agent === "claude") {
    const claude = profile.claude || {};
    const commandVector = Array.isArray(claude.command) && claude.command.length > 0
      ? claude.command
      : defaultAgentCommand || ["claude"];
    const [command, ...commandArgs] = commandVector;
    const env = { ...profileEnv, CLAUDE_CONFIG_DIR: run.claudeHome };
    const args = [...commandArgs];
    if (claude.bare) {
      args.push("--bare");
    }
    args.push("--settings", run.claudeSettingsPath);
    if (run.claudeMcpConfigPath) {
      args.push("--mcp-config", run.claudeMcpConfigPath);
    }
    for (const pluginDir of claude.pluginDirs || []) {
      args.push("--plugin-dir", pluginDir);
    }
    args.push(...(claude.args || []), ...extraArgs);
    return {
      command,
      args,
      cwd: path.resolve(cwd),
      env,
      display: `(cd ${shellQuote(path.resolve(cwd))} && ${formatEnv(env)} ${shellQuote(command)} ${args
        .map(shellQuote)
        .join(" ")})`,
    };
  }

  throw new Error(`Unsupported agent: ${agent}`);
}

function printHelp(write) {
  write(`Agent Conf Switch

Usage:
  acs doctor
  acs list [codex|claude]
  acs profile create <codex|claude> <name> [--preset minimal|debug] [--force]
  acs profile inspect <codex|claude> <name>
  acs materialize <codex|claude> <profile> [--cwd <dir>] [--force]
  acs launch <codex|claude> <profile> [--cwd <dir>] [--dry-run] [-- <agent args...>]
`);
}

function commandExists(command) {
  const result = spawnSync(command, ["--version"], { encoding: "utf8" });
  return {
    ok: result.status === 0,
    output: (result.stdout || result.stderr || "").trim(),
  };
}

function runCli(argv, options = {}) {
  const env = options.env || process.env;
  const acsHome = getAcsHome(env);
  let stdout = "";
  let stderr = "";
  const write = (text = "") => {
    stdout += `${text}`;
  };
  const writeLine = (text = "") => {
    stdout += `${text}\n`;
  };
  const writeError = (text = "") => {
    stderr += `${text}\n`;
  };

  try {
    const [command, subcommand, maybeName, ...rest] = argv;
    if (!command || command === "help" || command === "--help" || command === "-h") {
      printHelp(write);
      return { code: 0, stdout, stderr };
    }

    if (command === "doctor") {
      const codex = commandExists("codex");
      const claude = commandExists("claude");
      writeLine(`ACS_HOME: ${acsHome}`);
      writeLine(`Codex: ${codex.ok ? codex.output : "not found"}`);
      writeLine(`Claude Code: ${claude.ok ? claude.output : "not found"}`);
      return { code: 0, stdout, stderr };
    }

    if (command === "list") {
      const profiles = listProfiles(acsHome, subcommand);
      if (profiles.length === 0) {
        writeLine("No profiles found.");
      } else {
        for (const profile of profiles) {
          writeLine(profile);
        }
      }
      return { code: 0, stdout, stderr };
    }

    if (command === "profile" && subcommand === "create") {
      const opts = parseOptions(rest);
      const agent = maybeName;
      const name = opts._[0];
      const profilePath = createProfile(acsHome, agent, name, {}, {
        command: parseCommandString(env[`ACS_${agent.toUpperCase()}_COMMAND`]),
        overwrite: Boolean(opts.force),
        preset: opts.preset,
      });
      const profile = loadProfile(acsHome, agent, name);
      const cwd = process.cwd();
      const agentEnv = materializeEnvironment({
        acsHome,
        agent,
        cwd,
        profile,
        force: Boolean(opts.force),
      });
      writeLine(`Created ${agent} profile ${name}: ${profilePath}`);
      writeLine(`Created ${agent === "codex" ? "Codex" : "Claude"} environment: ${agentEnv.envDir}`);
      return { code: 0, stdout, stderr };
    }

    if (command === "profile" && subcommand === "inspect") {
      const opts = parseOptions(rest);
      const agent = maybeName;
      const name = opts._[0];
      const profile = loadProfile(acsHome, agent, name);
      writeLine(JSON.stringify(profile, null, 2));
      return { code: 0, stdout, stderr };
    }

    if (command === "materialize" || command === "launch") {
      const agent = subcommand;
      const profileName = maybeName;
      const opts = parseOptions(rest);
      const cwd = path.resolve(opts.cwd || process.cwd());
      const profile = loadProfile(acsHome, agent, profileName);
      const run = materializeEnvironment({
        acsHome,
        agent,
        cwd,
        profile,
        force: command === "materialize" && Boolean(opts.force),
      });
      const launch = buildLaunch({
        agent,
        run,
        profile,
        cwd,
        defaultAgentCommand: parseCommandString(env[`ACS_${agent.toUpperCase()}_COMMAND`]),
        extraArgs: opts.passthrough,
      });

      writeLine(`Environment directory: ${run.envDir}`);
      writeLine(`Environment reused: ${run.reused ? "yes" : "no"}`);
      writeLine(`Command: ${launch.display}`);

      if (command === "materialize" || opts.dryRun) {
        return { code: 0, stdout, stderr };
      }

      const child = spawnSync(launch.command, launch.args, {
        cwd: launch.cwd,
        env: { ...process.env, ...launch.env },
        stdio: "inherit",
      });
      return { code: child.status || 0, stdout, stderr };
    }

    writeError(`Unknown command: ${argv.join(" ")}`);
    printHelp(write);
    return { code: 1, stdout, stderr };
  } catch (error) {
    writeError(error.message);
    return { code: 1, stdout, stderr };
  }
}

module.exports = {
  buildLaunch,
  parseCommandString,
  runCli,
};
