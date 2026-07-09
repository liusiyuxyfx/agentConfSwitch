# Agent Config Switch MVP Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a local CLI that materializes task-specific fixed Codex and Claude Code environment homes without mutating the user's global agent configuration.

**Architecture:** The CLI stores profile specs under `ACS_HOME`, materializes each profile into fixed `codex/<profile>` and `claude/<profile>` directories, and prints or executes the agent command with the correct environment variables. Launch reuses an existing agent directory unless the user explicitly re-applies it with `materialize --force`.

**Tech Stack:** Node.js 26, built-in `node:test`, CommonJS modules, no third-party dependencies.

---

### Task 1: Profile Store

**Files:**
- Create: `src/profile-store.js`
- Test: `test/profile-store.test.js`

- [x] **Step 1: Write failing tests for profile creation and listing**

Run: `npm test -- test/profile-store.test.js`

Expected: FAIL because `src/profile-store.js` does not exist.

- [x] **Step 2: Implement profile storage**

Create `src/profile-store.js` with functions for resolving `ACS_HOME`, creating profile files, reading profiles, and listing profile names.

- [x] **Step 3: Verify profile tests pass**

Run: `npm test -- test/profile-store.test.js`

Expected: PASS.

### Task 2: Runtime Materializer

**Files:**
- Create: `src/materializer.js`
- Create: `src/toml.js`
- Test: `test/materializer.test.js`

- [x] **Step 1: Write failing tests for Codex and Claude materialization**

Run: `npm test -- test/materializer.test.js`

Expected: FAIL because materializer modules do not exist.

- [x] **Step 2: Implement TOML rendering**

Create `src/toml.js` to serialize primitives, arrays, nested tables, quoted keys, and array-of-table entries.

- [x] **Step 3: Implement fixed environment materialization**

Create `src/materializer.js` to write `codex/<profile>/manifest.json`, `codex/<profile>/config.toml`, optional `codex/<profile>/hooks.json`, optional `codex/<profile>/AGENTS.md`, `claude/<profile>/settings.json`, optional `claude/<profile>/mcp.json`, and optional `claude/<profile>/CLAUDE.md`.

- [x] **Step 4: Verify materializer tests pass**

Run: `npm test -- test/materializer.test.js`

Expected: PASS.

### Task 3: CLI Commands

**Files:**
- Create: `bin/acs.js`
- Create: `src/cli.js`
- Test: `test/cli.test.js`

- [x] **Step 1: Write failing CLI tests**

Run: `npm test -- test/cli.test.js`

Expected: FAIL because CLI modules do not exist.

- [x] **Step 2: Implement commands**

Implement `doctor`, `list`, `list <agent>`, `profile create <agent> <name>`, `profile inspect <agent> <name>`, `materialize`, `materialize --force`, and `launch --dry-run`. `profile create` requires an agent and creates only that agent's fixed directory immediately.

- [x] **Step 3: Verify CLI tests pass**

Run: `npm test -- test/cli.test.js`

Expected: PASS.

### Task 4: User Docs

**Files:**
- Create: `README.md`
- Create: `examples/profiles/codex-debug-java.json`
- Create: `examples/profiles/claude-debug-java.json`
- Modify: `package.json`

- [x] **Step 1: Document install and trial commands**

Include `npm test`, `node bin/acs.js doctor`, profile creation, dry-run launch, and real launch examples.

- [x] **Step 2: Add sample profile**

Provide a Java debugging profile with minimal Codex and Claude sections.

- [x] **Step 3: Run full smoke checks**

Run: `npm test`, `node bin/acs.js doctor`, `node bin/acs.js launch codex debug-java --dry-run --cwd .` after creating a temp profile.

Expected: tests pass and dry-run shows isolated runtime homes.
