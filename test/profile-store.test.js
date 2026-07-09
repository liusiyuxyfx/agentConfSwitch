const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");

const {
  createProfile,
  getAcsHome,
  listProfiles,
  loadProfile,
} = require("../src/profile-store");

function tempHome() {
  return fs.mkdtempSync(path.join(os.tmpdir(), "acs-profile-store-"));
}

test("getAcsHome uses ACS_HOME when provided", () => {
  const home = tempHome();
  assert.equal(getAcsHome({ ACS_HOME: home }), home);
});

test("getAcsHome defaults to ~/.agent_conf", () => {
  assert.equal(getAcsHome({}), path.join(os.homedir(), ".agent_conf"));
});

test("createProfile writes agent-scoped profiles and listProfiles returns names", () => {
  const home = tempHome();

  const profilePath = createProfile(home, "codex", "debug-java", {
    description: "Debug Java services",
    codex: { config: { model: "gpt-5.5" } },
  });

  assert.equal(profilePath, path.join(home, "profiles", "codex", "debug-java.json"));
  assert.deepEqual(listProfiles(home, "codex"), ["debug-java"]);
  assert.deepEqual(listProfiles(home), ["codex/debug-java"]);
  assert.equal(loadProfile(home, "codex", "debug-java").name, "debug-java");
  assert.equal(loadProfile(home, "codex", "debug-java").agent, "codex");
  assert.equal(loadProfile(home, "codex", "debug-java").codex.config.model, "gpt-5.5");
});

test("createProfile rejects unsafe profile names", () => {
  const home = tempHome();
  assert.throws(() => createProfile(home, "codex", "../bad", {}), /Invalid profile name/);
});

test("createProfile rejects unsupported agents", () => {
  const home = tempHome();
  assert.throws(() => createProfile(home, "other", "debug-java", {}), /Unsupported agent/);
});

test("default Claude profile uses public Claude command", () => {
  const home = tempHome();
  createProfile(home, "claude", "debug-java", {});
  const profile = loadProfile(home, "claude", "debug-java");

  assert.deepEqual(profile.claude.command, ["claude"]);
});

test("agent command can be configured at creation", () => {
  const home = tempHome();
  createProfile(home, "claude", "debug-java", {}, {
    command: ["custom-claude", "--wrapped"],
  });
  createProfile(home, "codex", "debug-java", {}, {
    command: ["custom-codex", "--wrapped"],
  });

  assert.deepEqual(loadProfile(home, "claude", "debug-java").claude.command, [
    "custom-claude",
    "--wrapped",
  ]);
  assert.deepEqual(loadProfile(home, "codex", "debug-java").codex.command, [
    "custom-codex",
    "--wrapped",
  ]);
});
