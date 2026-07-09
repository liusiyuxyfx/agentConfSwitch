const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");

const { runCli } = require("../src/cli");

function tempHome() {
  return fs.mkdtempSync(path.join(os.tmpdir(), "acs-cli-"));
}

test("profile create, list, inspect, and launch dry-run work together", () => {
  const home = tempHome();
  const env = { ...process.env, ACS_HOME: home };

  const create = runCli(["profile", "create", "codex", "debug-java"], { env });
  assert.equal(create.code, 0);
  assert.match(create.stdout, /Created codex profile debug-java/);
  assert.match(create.stdout, /Created Codex environment:/);
  assert.ok(fs.existsSync(path.join(home, "codex", "debug-java", "config.toml")));
  assert.equal(fs.existsSync(path.join(home, "claude", "debug-java", "settings.json")), false);

  const createClaude = runCli(["profile", "create", "claude", "debug-java"], { env });
  assert.equal(createClaude.code, 0);
  assert.match(createClaude.stdout, /Created claude profile debug-java/);
  assert.match(createClaude.stdout, /Created Claude environment:/);
  assert.ok(fs.existsSync(path.join(home, "claude", "debug-java", "settings.json")));

  const list = runCli(["list"], { env });
  assert.equal(list.code, 0);
  assert.match(list.stdout, /codex\/debug-java/);
  assert.match(list.stdout, /claude\/debug-java/);

  const inspect = runCli(["profile", "inspect", "codex", "debug-java"], { env });
  assert.equal(inspect.code, 0);
  assert.match(inspect.stdout, /"name": "debug-java"/);
  assert.match(inspect.stdout, /"agent": "codex"/);

  const launch = runCli(["launch", "codex", "debug-java", "--dry-run", "--cwd", "."], { env });
  assert.equal(launch.code, 0);
  assert.match(launch.stdout, new RegExp(`CODEX_HOME=${home.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\/codex\\/debug-java`));
  assert.match(launch.stdout, /codex -C/);
  assert.match(launch.stdout, /Environment directory:/);
  assert.match(launch.stdout, /Environment reused: yes/);

  const secondLaunch = runCli(["launch", "codex", "debug-java", "--dry-run", "--cwd", "."], { env });
  assert.equal(secondLaunch.code, 0);
  assert.match(secondLaunch.stdout, /Environment reused: yes/);

  const launchFromCurrentDirectory = runCli(["launch", "codex", "debug-java", "--dry-run"], {
    env,
  });
  assert.equal(launchFromCurrentDirectory.code, 0);
  assert.match(launchFromCurrentDirectory.stdout, new RegExp(`codex -C ${process.cwd().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`));

  const claudeLaunch = runCli(["launch", "claude", "debug-java", "--dry-run"], {
    env,
  });
  assert.equal(claudeLaunch.code, 0);
  assert.match(claudeLaunch.stdout, /claude --settings/);
});

test("legacy Claude profiles without command use public fallback", () => {
  const home = tempHome();
  const env = { ...process.env, ACS_HOME: home };
  fs.mkdirSync(path.join(home, "profiles", "claude"), { recursive: true });
  fs.writeFileSync(
    path.join(home, "profiles", "claude", "legacy.json"),
    `${JSON.stringify({
      name: "legacy",
      agent: "claude",
      claude: {
        settings: {},
        mcpConfig: { mcpServers: {} },
      },
    }, null, 2)}\n`,
  );

  const launch = runCli(["launch", "claude", "legacy", "--dry-run"], { env });
  assert.equal(launch.code, 0);
  assert.match(launch.stdout, /claude --settings/);
});

test("ACS_CLAUDE_COMMAND configures local Claude wrapper without committing it", () => {
  const home = tempHome();
  const env = {
    ...process.env,
    ACS_HOME: home,
    ACS_CLAUDE_COMMAND: "custom-claude --wrapped",
  };

  const create = runCli(["profile", "create", "claude", "debug-local"], { env });
  assert.equal(create.code, 0);

  const inspect = runCli(["profile", "inspect", "claude", "debug-local"], { env });
  assert.equal(inspect.code, 0);
  assert.match(inspect.stdout, /"command": \[\n      "custom-claude",\n      "--wrapped"\n    \]/);

  const launch = runCli(["launch", "claude", "debug-local", "--dry-run"], { env });
  assert.equal(launch.code, 0);
  assert.match(launch.stdout, /custom-claude --wrapped --settings/);
});

test("ACS_CODEX_COMMAND configures local Codex wrapper without committing it", () => {
  const home = tempHome();
  const env = {
    ...process.env,
    ACS_HOME: home,
    ACS_CODEX_COMMAND: "custom-codex --wrapped",
  };

  const create = runCli(["profile", "create", "codex", "debug-local"], { env });
  assert.equal(create.code, 0);

  const inspect = runCli(["profile", "inspect", "codex", "debug-local"], { env });
  assert.equal(inspect.code, 0);
  assert.match(inspect.stdout, /"command": \[\n      "custom-codex",\n      "--wrapped"\n    \]/);

  const launch = runCli(["launch", "codex", "debug-local", "--dry-run"], { env });
  assert.equal(launch.code, 0);
  assert.match(launch.stdout, /custom-codex --wrapped -C/);
});

test("doctor reports configured ACS_HOME", () => {
  const home = tempHome();
  const result = runCli(["doctor"], { env: { ...process.env, ACS_HOME: home } });
  assert.equal(result.code, 0);
  assert.match(result.stdout, new RegExp(home.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
});
