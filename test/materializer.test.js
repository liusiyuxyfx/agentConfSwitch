const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");

const { materializeEnvironment } = require("../src/materializer");
const { toToml } = require("../src/toml");

function tempHome() {
  return fs.mkdtempSync(path.join(os.tmpdir(), "acs-materializer-"));
}

test("toToml renders nested config, quoted keys, and array tables", () => {
  const toml = toToml({
    model: "gpt-5.5",
    features: { hooks: true },
    plugins: {
      "superpowers@openai-curated": { enabled: true },
    },
    skills: {
      config: [{ path: "/tmp/skill/SKILL.md", enabled: false }],
    },
  });

  assert.match(toml, /model = "gpt-5\.5"/);
  assert.match(toml, /\[features\]\nhooks = true/);
  assert.match(toml, /\[plugins\."superpowers@openai-curated"\]\nenabled = true/);
  assert.match(toml, /\[\[skills\.config\]\]\npath = "\/tmp\/skill\/SKILL\.md"\nenabled = false/);
});

test("materializeEnvironment writes fixed Codex and Claude agent directories", () => {
  const home = tempHome();
  const profile = {
    name: "debug-java",
    env: { NO_PROXY: "*" },
    codex: {
      agentsMd: "# Debug Java\n",
      hooks: { hooks: { SessionStart: [] } },
      config: {
        model: "gpt-5.5",
        features: { hooks: true },
      },
    },
    claude: {
      claudeMd: "# Debug Java\n",
      mcpConfig: { mcpServers: {} },
      settings: { model: "sonnet", hooks: {} },
    },
  };
  const codexEnv = materializeEnvironment({
    acsHome: home,
    agent: "codex",
    cwd: "/tmp/project",
    profile,
  });
  const claudeEnv = materializeEnvironment({
    acsHome: home,
    agent: "claude",
    cwd: "/tmp/project",
    profile,
  });

  assert.equal(codexEnv.profileName, "debug-java");
  assert.equal(codexEnv.agent, "codex");
  assert.equal(codexEnv.envDir, path.join(home, "codex", "debug-java"));
  assert.equal(codexEnv.codexHome, path.join(home, "codex", "debug-java"));
  assert.ok(fs.existsSync(path.join(codexEnv.envDir, "manifest.json")));
  assert.match(fs.readFileSync(path.join(codexEnv.codexHome, "config.toml"), "utf8"), /model = "gpt-5\.5"/);
  assert.match(fs.readFileSync(path.join(codexEnv.codexHome, "AGENTS.md"), "utf8"), /Debug Java/);

  assert.equal(claudeEnv.envDir, path.join(home, "claude", "debug-java"));
  assert.equal(claudeEnv.claudeHome, path.join(home, "claude", "debug-java"));
  assert.equal(claudeEnv.claudeSettingsPath, path.join(home, "claude", "debug-java", "settings.json"));
  assert.equal(claudeEnv.claudeMcpConfigPath, path.join(home, "claude", "debug-java", "mcp.json"));
  assert.equal(JSON.parse(fs.readFileSync(path.join(claudeEnv.claudeSettingsPath), "utf8")).model, "sonnet");
  assert.match(fs.readFileSync(path.join(claudeEnv.claudeHome, "CLAUDE.md"), "utf8"), /Debug Java/);
});

test("materializeEnvironment reuses an existing fixed environment unless forced", () => {
  const home = tempHome();
  const first = materializeEnvironment({
    acsHome: home,
    agent: "codex",
    cwd: "/tmp/project",
    profile: {
      name: "debug-java",
      codex: { config: { model: "gpt-5.5" } },
      claude: { settings: { model: "sonnet" } },
    },
  });

  assert.equal(first.envDir, path.join(home, "codex", "debug-java"));
  const configPath = path.join(first.codexHome, "config.toml");
  fs.writeFileSync(configPath, 'model = "manual"\n');

  const second = materializeEnvironment({
    acsHome: home,
    agent: "codex",
    cwd: "/tmp/project",
    profile: {
      name: "debug-java",
      codex: { config: { model: "gpt-5.4" } },
      claude: { settings: { model: "sonnet" } },
    },
  });

  assert.equal(second.envDir, first.envDir);
  assert.match(fs.readFileSync(configPath, "utf8"), /manual/);

  materializeEnvironment({
    acsHome: home,
    agent: "codex",
    cwd: "/tmp/project",
    force: true,
    profile: {
      name: "debug-java",
      codex: { config: { model: "gpt-5.4" } },
      claude: { settings: { model: "sonnet" } },
    },
  });

  assert.match(fs.readFileSync(configPath, "utf8"), /gpt-5\.4/);
});
