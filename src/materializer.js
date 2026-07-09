const fs = require("node:fs");
const path = require("node:path");

const { toToml } = require("./toml");

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function writeJson(filePath, value) {
  fs.writeFileSync(filePath, `${JSON.stringify(value, null, 2)}\n`);
}

function removeDir(dir) {
  fs.rmSync(dir, { recursive: true, force: true });
}

function mergeCodexConfig(profile) {
  const codex = profile.codex || {};
  const config = { ...(codex.config || {}) };

  if (codex.plugins && !config.plugins) {
    config.plugins = codex.plugins;
  }
  if (codex.mcp_servers && !config.mcp_servers) {
    config.mcp_servers = codex.mcp_servers;
  }
  if (codex.skills && !config.skills) {
    config.skills = codex.skills;
  }

  return config;
}

function readManifest(envDir) {
  const manifestPath = path.join(envDir, "manifest.json");
  if (!fs.existsSync(manifestPath)) {
    return null;
  }
  return JSON.parse(fs.readFileSync(manifestPath, "utf8"));
}

function environmentPaths(acsHome, agent, profileName) {
  if (agent !== "codex" && agent !== "claude") {
    throw new Error(`Unsupported agent: ${agent}`);
  }
  const codexHome = path.join(acsHome, "codex", profileName);
  const claudeHome = path.join(acsHome, "claude", profileName);
  const envDir = agent === "codex" ? codexHome : claudeHome;
  return {
    envDir,
    codexHome,
    claudeHome,
    codexConfigPath: path.join(codexHome, "config.toml"),
    claudeSettingsPath: path.join(claudeHome, "settings.json"),
    claudeMcpConfigPath: path.join(claudeHome, "mcp.json"),
    manifestPath: path.join(envDir, "manifest.json"),
  };
}

function materializeEnvironment({ acsHome, agent, cwd, profile, force = false }) {
  if (!profile || !profile.name) {
    throw new Error("Profile with name is required");
  }

  const profileName = profile.name;
  const paths = environmentPaths(acsHome, agent, profileName);
  const existingManifest = readManifest(paths.envDir);

  if (existingManifest && !force) {
    return {
      ...existingManifest,
      ...paths,
      profileName,
      agent,
      reused: true,
    };
  }

  if (force) {
    removeDir(paths.envDir);
  }

  const { envDir, codexHome, claudeHome } = paths;
  ensureDir(envDir);

  let claudeMcpConfigPath = null;
  if (agent === "codex") {
    const codex = profile.codex || {};
    fs.writeFileSync(paths.codexConfigPath, toToml(mergeCodexConfig(profile)));
    if (codex.hooks) {
      writeJson(path.join(codexHome, "hooks.json"), codex.hooks);
    }
    if (codex.agentsMd) {
      fs.writeFileSync(path.join(codexHome, "AGENTS.md"), codex.agentsMd);
    }
  } else {
    const claude = profile.claude || {};
    writeJson(paths.claudeSettingsPath, claude.settings || {});

    if (claude.mcpConfig) {
      claudeMcpConfigPath = paths.claudeMcpConfigPath;
      writeJson(claudeMcpConfigPath, claude.mcpConfig);
    }
    if (claude.claudeMd) {
      fs.writeFileSync(path.join(claudeHome, "CLAUDE.md"), claude.claudeMd);
    }
  }

  const manifest = {
    profile: profileName,
    agent,
    cwd: path.resolve(cwd || process.cwd()),
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    envDir,
    codexHome,
    claudeHome,
    claudeSettingsPath: agent === "claude" ? paths.claudeSettingsPath : null,
    claudeMcpConfigPath,
  };
  writeJson(paths.manifestPath, manifest);

  return {
    ...manifest,
    ...paths,
    profileName,
    reused: false,
  };
}

module.exports = {
  materializeEnvironment,
};
