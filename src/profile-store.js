const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const PROFILE_NAME_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$/;
const SUPPORTED_AGENTS = new Set(["codex", "claude"]);

function getAcsHome(env = process.env) {
  return path.resolve(env.ACS_HOME || path.join(os.homedir(), ".agent_conf"));
}

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function validateAgent(agent) {
  if (typeof agent !== "string" || !SUPPORTED_AGENTS.has(agent)) {
    throw new Error(`Unsupported agent: ${agent}`);
  }
}

function validateProfileName(name) {
  if (typeof name !== "string" || !PROFILE_NAME_PATTERN.test(name)) {
    throw new Error(`Invalid profile name: ${name}`);
  }
}

function profilesDir(acsHome, agent) {
  if (!agent) {
    return path.join(acsHome, "profiles");
  }
  validateAgent(agent);
  return path.join(acsHome, "profiles", agent);
}

function profilePath(acsHome, agent, name) {
  validateAgent(agent);
  validateProfileName(name);
  return path.join(profilesDir(acsHome, agent), `${name}.json`);
}

function defaultProfile(agent, name, options = {}) {
  validateAgent(agent);
  const preset = options.preset || "minimal";
  const description =
    preset === "debug"
      ? `Debugging profile for ${agent}.`
      : `Minimal isolated ${agent} configuration profile.`;
  const base = {
    name,
    agent,
    description,
    env: {},
  };

  if (agent === "codex") {
    return {
      ...base,
      codex: {
        command: options.command || ["codex"],
        agentsMd: `# ${name}\n\nUse the task-specific Codex configuration materialized by Agent Conf Switch.\n`,
        hooks: { hooks: {} },
        config: {
          sandbox_mode: "workspace-write",
          approval_policy: "on-request",
          features: {
            hooks: true,
          },
        },
        args: [],
      },
    };
  }

  return {
    ...base,
    claude: {
      bare: false,
      command: options.command || ["claude"],
      claudeMd: `# ${name}\n\nUse the task-specific Claude Code configuration materialized by Agent Conf Switch.\n`,
      settings: {
        hooks: {},
        enabledPlugins: {},
      },
      mcpConfig: {
        mcpServers: {},
      },
      pluginDirs: [],
      args: [],
    },
  };
}

function createProfile(acsHome, agent, name, profile = {}, options = {}) {
  validateAgent(agent);
  validateProfileName(name);
  ensureDir(profilesDir(acsHome, agent));

  const target = profilePath(acsHome, agent, name);
  if (fs.existsSync(target) && !options.overwrite) {
    throw new Error(`Profile already exists: ${agent}/${name}`);
  }

  const body = {
    ...defaultProfile(agent, name, {
      command: options.command,
      preset: options.preset,
    }),
    ...profile,
    name,
    agent,
  };

  fs.writeFileSync(target, `${JSON.stringify(body, null, 2)}\n`);
  return target;
}

function loadProfile(acsHome, agent, name) {
  const target = profilePath(acsHome, agent, name);
  if (!fs.existsSync(target)) {
    throw new Error(`Profile not found: ${agent}/${name}`);
  }

  const profile = JSON.parse(fs.readFileSync(target, "utf8"));
  if (!profile.name) {
    profile.name = name;
  }
  if (!profile.agent) {
    profile.agent = agent;
  }
  return profile;
}

function listProfiles(acsHome, agent) {
  if (agent) {
    const dir = profilesDir(acsHome, agent);
    if (!fs.existsSync(dir)) {
      return [];
    }
    return fs
      .readdirSync(dir)
      .filter((file) => file.endsWith(".json"))
      .map((file) => path.basename(file, ".json"))
      .sort();
  }

  const dir = profilesDir(acsHome);
  if (!fs.existsSync(dir)) {
    return [];
  }

  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && SUPPORTED_AGENTS.has(entry.name))
    .flatMap((entry) =>
      listProfiles(acsHome, entry.name).map((profileName) => `${entry.name}/${profileName}`),
    )
    .sort();
}

module.exports = {
  createProfile,
  defaultProfile,
  getAcsHome,
  listProfiles,
  loadProfile,
  profilePath,
  validateAgent,
  validateProfileName,
};
