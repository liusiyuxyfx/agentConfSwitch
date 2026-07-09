# Agent Conf Switch

Agent Conf Switch (`acs`) launches local agents with task-specific, fixed configuration homes.

It does not mutate your real `~/.codex`, `~/.claude`, or `~/.agents` directories by default. Each profile owns fixed agent directories under `ACS_HOME`, and launches reuse those directories.

## Install

From this repo:

```bash
npm test
node bin/acs.js doctor
```

Optional local command install:

```bash
npm link
acs doctor
```

## Quick Start

Create a profile. The agent is required because it decides which environment folder is created:

```bash
node bin/acs.js profile create codex debug-java
node bin/acs.js profile create claude debug-java
```

This creates:

```text
~/.agent_conf/profiles/codex/debug-java.json
~/.agent_conf/profiles/claude/debug-java.json
~/.agent_conf/codex/debug-java/
~/.agent_conf/claude/debug-java/
```

List and inspect profiles:

```bash
node bin/acs.js list
node bin/acs.js list codex
node bin/acs.js profile inspect codex debug-java
```

Preview a Codex launch without starting Codex:

```bash
node bin/acs.js launch codex debug-java --cwd . --dry-run
```

When you are already in the project directory, `--cwd` can be omitted:

```bash
node bin/acs.js launch codex debug-java
```

Preview a Claude Code launch:

```bash
node bin/acs.js launch claude debug-java --cwd . --dry-run
```

Profiles support wrapper commands through a public `command` array. The default Claude command is:

```json
"command": ["claude"]
```

Shell aliases are not used by `acs`; aliases are interactive shell syntax and are not reliably available to Node child processes. Put wrapper commands directly in the profile instead:

```json
"command": ["your-wrapper", "--your-flag"]
```

You can also set a local creation-time default without committing it:

```bash
ACS_CLAUDE_COMMAND='your-wrapper --your-flag' node bin/acs.js profile create claude debug-java
ACS_CODEX_COMMAND='your-codex-wrapper --your-flag' node bin/acs.js profile create codex debug-java
```

Start a real session:

```bash
node bin/acs.js launch codex debug-java --cwd /path/to/repo
node bin/acs.js launch claude debug-java --cwd /path/to/repo
```

## Profile Location

By default profiles live in:

```text
~/.agent_conf/profiles
```

Override with:

```bash
ACS_HOME=/tmp/acs-demo node bin/acs.js profile create codex debug-java
```

Each agent profile has a fixed environment directory:

```text
~/.agent_conf/codex/<profile>/
~/.agent_conf/claude/<profile>/
```

Important generated files:

```text
codex/<profile>/config.toml
codex/<profile>/hooks.json
codex/<profile>/AGENTS.md
codex/<profile>/manifest.json
claude/<profile>/settings.json
claude/<profile>/mcp.json
claude/<profile>/CLAUDE.md
claude/<profile>/manifest.json
```

Profile edits do not rewrite an existing agent environment automatically. Re-apply one explicitly:

```bash
node bin/acs.js materialize codex debug-java --force
node bin/acs.js materialize claude debug-java --force
```

## Profile Shape

Profiles are JSON in the MVP:

```json
{
  "name": "debug-java",
  "agent": "codex",
  "description": "Debug Java services with Codex",
  "env": {
    "NO_PROXY": "*"
  },
  "codex": {
    "agentsMd": "# Debug Java\n",
    "hooks": { "hooks": {} },
    "config": {
      "sandbox_mode": "workspace-write",
      "approval_policy": "on-request",
      "features": { "hooks": true }
    },
    "args": []
  }
}
```

## Current Boundaries

- Codex isolation uses `CODEX_HOME`.
- Claude Code isolation uses `CLAUDE_CONFIG_DIR`, plus generated `--settings` and `--mcp-config`.
- Existing running agents are not affected by profile edits because launch reuses the already materialized agent directory. Re-applying an environment with `materialize --force` can affect future processes started from that directory and may affect running hooks if they read overwritten files.
- Account credentials, OS keychain state, managed policy, project-local config, fixed ports, and global daemons are not fully isolated yet.
- Codex skill isolation is still adapter-dependent because Codex can scan user-level skill roots outside `CODEX_HOME`.

## Useful Trial

```bash
tmp_home="$(mktemp -d /tmp/acs-demo.XXXXXX)"
ACS_HOME="$tmp_home" node bin/acs.js profile create codex debug-java
ACS_HOME="$tmp_home" node bin/acs.js profile create claude debug-java
ACS_HOME="$tmp_home" node bin/acs.js launch codex debug-java --cwd . --dry-run
ACS_HOME="$tmp_home" node bin/acs.js launch claude debug-java --cwd . --dry-run
ACS_HOME="$tmp_home" node bin/acs.js launch codex debug-java --cwd . --dry-run
```

The second Codex dry-run should print `Environment reused: yes`.
