# Agent Config Isolation Feasibility Research

Date: 2026-07-08
Workspace: `/Users/roj/Documents/agentConfSwitch`

## Question

Can a local tool create multiple task-specific configurations for local coding agents, where each configuration has its own hooks, MCP servers, plugins, instructions, skills, and runtime environment, and switching configurations does not affect already-running agents?

## Short Answer

Yes. The technically sound design is a launch-time isolation layer. The strictest option is per-run snapshots, but this project's intended product shape is fixed named environments:

- Generate fixed per-agent runtime homes, such as `$ACS_HOME/codex/<name>` and `$ACS_HOME/claude/<name>`.
- Start each agent process with that runtime home through the agent's documented environment variable or CLI flags.
- Treat switching as "new process starts from a selected fixed environment", not as "mutate global config".
- Use adapters for non-standard installations such as Superpowers.

This is feasible for Codex and Claude Code on the current machine. Full isolation has caveats around OS keychain credentials, system-managed policy, fixed local ports, global daemons, and project-local config checked into the target repository.

## Primary Sources

- OpenAI Codex Advanced Configuration: https://developers.openai.com/codex/config-advanced
- OpenAI Codex AGENTS.md discovery: https://developers.openai.com/codex/guides/agents-md
- OpenAI Codex Skills: https://developers.openai.com/codex/skills
- OpenAI Codex MCP: https://developers.openai.com/codex/mcp
- OpenAI Codex Plugins: https://developers.openai.com/codex/plugins
- OpenAI Codex Build Plugins: https://developers.openai.com/codex/plugins/build
- OpenAI Codex Hooks: https://developers.openai.com/codex/hooks
- Claude Code Settings: https://code.claude.com/docs/en/settings
- Claude Code Environment Variables: https://code.claude.com/docs/en/env-vars
- Claude Code `.claude` directory: https://code.claude.com/docs/en/claude-directory
- Claude Code CLI Reference: https://code.claude.com/docs/en/cli-reference
- Claude Code MCP: https://code.claude.com/docs/en/mcp
- Claude Code Skills: https://code.claude.com/docs/en/skills
- Claude Code Hooks: https://code.claude.com/docs/en/hooks
- Superpowers README: https://raw.githubusercontent.com/obra/superpowers/main/README.md
- Superpowers Codex plugin manifest: https://raw.githubusercontent.com/obra/superpowers/main/.codex-plugin/plugin.json
- Superpowers Claude plugin manifest: https://raw.githubusercontent.com/obra/superpowers/main/.claude-plugin/plugin.json

## Local Evidence

Current local versions:

- `codex-cli 0.142.5`
- `Claude Code 2.1.204`

Codex global state currently includes:

- `/Users/roj/.codex/config.toml`
- `/Users/roj/.codex/hooks.json`
- `/Users/roj/.codex/AGENTS.md`
- enabled MCP servers
- enabled plugins
- hook trust state
- project trust entries

Claude Code global state currently includes:

- `/Users/roj/.claude/settings.json`
- `/Users/roj/.claude/settings.local.json`
- global hooks
- enabled plugins
- skills under `/Users/roj/.claude/skills`

Minimal isolation experiments:

- `CODEX_HOME=<empty-dir> codex mcp list` returned no MCP servers.
- `CODEX_HOME=<empty-dir> codex plugin list` returned no marketplace plugins.
- `CODEX_HOME=<dir-with-config> codex features list` reflected the config written into that directory.
- `claude --help` confirms per-run flags including `--settings`, `--mcp-config`, `--plugin-dir`, `--bare`, `--safe-mode`, and `--disable-slash-commands`.
- Claude docs confirm `CLAUDE_CONFIG_DIR` overrides the default `~/.claude` directory.

## Codex Feasibility

Codex is highly feasible for this model.

Supported isolation controls:

- `CODEX_HOME` changes the Codex home directory and therefore moves user-level config, auth file storage, hooks, plugin state, memories, logs, and related state away from `~/.codex`.
- `--profile` overlays `$CODEX_HOME/<profile>.config.toml` on top of base config.
- `-c/--config` provides one-off runtime overrides.
- `AGENTS.md` global discovery uses `CODEX_HOME`, while project `AGENTS.md` still comes from the target repo.
- MCP servers live in config layers and can be generated per runtime home.
- Skills can be scoped through user skill roots and disabled through `[[skills.config]]`.
- Plugins can be enabled or disabled in config, and plugin bundles can include skills, MCP server config, and hooks.
- Hooks can live in `$CODEX_HOME/hooks.json` or config, and plugin-bundled hooks can be loaded with enabled plugins.

Implication:

AgentConfSwitch can generate a fixed Codex runtime home per config and launch:

```bash
CODEX_HOME=/path/to/.agent_conf/codex/<profile> codex --profile <profile> -C <repo>
```

Running Codex sessions should not see switches to other environments because they already started with a resolved process environment and selected config home. Re-applying the same fixed environment while a session is running should be treated as an explicit operation because hook scripts or external files may be read later by that running process.

Main Codex caveats:

- Project-local `.codex/config.toml` and project `AGENTS.md` still load from the target repository when trusted; the launcher must decide whether to allow, override, or neutralize project-local layers.
- Auth may be stored in OS keychain depending on auth mode, so account isolation is separate from config isolation.
- Hook trust state is per config home; generated hooks may need first-run trust or `--dangerously-bypass-hook-trust` for controlled automation.
- MCP servers that bind fixed ports or write global files can still conflict unless the adapter rewrites ports and paths.

## Claude Code Feasibility

Claude Code is also feasible, and the cleanest control is `CLAUDE_CONFIG_DIR`.

Supported isolation controls:

- `CLAUDE_CONFIG_DIR` overrides the default `~/.claude` directory. Claude docs state settings, session history, plugins, and Linux/Windows credentials live under that path; macOS credentials remain in Keychain.
- `--settings <file-or-json>` provides temporary session overrides above user/project/local settings.
- `--mcp-config <file-or-json>` can load explicit MCP config for a session.
- `--plugin-dir <path>` loads plugin directories for the current session.
- `--bare` skips hooks, LSP, plugin sync, auto-memory, keychain reads, background prefetches, and CLAUDE.md auto-discovery, while allowing explicit `--settings`, `--mcp-config`, `--plugin-dir`, `--agents`, and prompt files.
- `--safe-mode` disables customizations for troubleshooting.
- `--disable-slash-commands` can remove all skills/commands for a session.

Implication:

AgentConfSwitch can generate a fixed Claude runtime home per config and launch:

```bash
CLAUDE_CONFIG_DIR=/path/to/.agent_conf/claude/<profile> claude --settings /path/to/.agent_conf/claude/<profile>/settings.json --mcp-config /path/to/.agent_conf/claude/<profile>/mcp.json --plugin-dir /path/to/plugin
```

For stronger isolation from accidental global/project discovery, use:

```bash
CLAUDE_CONFIG_DIR=/path/to/.agent_conf/claude/<profile> claude --bare --settings /path/to/.agent_conf/claude/<profile>/settings.json --mcp-config /path/to/.agent_conf/claude/<profile>/mcp.json --plugin-dir /path/to/plugin
```

Main Claude caveats:

- On macOS, Claude docs state credentials are in system Keychain, so config isolation does not automatically mean account isolation.
- Managed settings cannot be overridden.
- Project `.claude/settings.json`, `.claude/skills`, `.mcp.json`, and `CLAUDE.md` may still be loaded unless using `--bare` or controlling the project inputs.
- Some settings arrays merge across scopes, so "disable everything globally then add only selected items" is safer than relying on override semantics.

## Superpowers And Non-Standard Installations

Superpowers is feasible but must be treated as an adapter, not as a single universal install primitive.

Evidence:

- Superpowers supports multiple harnesses and says installation differs by harness.
- It is available through official Claude and Codex plugin flows.
- Its Codex plugin manifest points at `skills: "./skills/"`.
- Its Claude plugin manifest is a Claude plugin manifest.
- Older/manual Codex docs describe clone + symlink into `~/.agents/skills`, which is a global-style install and should not be the default for this project.

Adapter strategy:

- If a package provides an official plugin for the target harness, install or copy it into the generated runtime home and enable only for that config.
- If it is a pure skills directory, symlink or copy it into the config-specific skills root.
- If it modifies `~/.claude`, `~/.codex`, `~/.agents`, shell rc files, or fixed global paths, classify it as a "global mutation adapter" and either sandbox it into a temporary home or require explicit approval.
- If it requires a daemon, fixed port, browser profile, or external auth state, declare those runtime resources in the config so conflicts can be detected before launch.

## Recommended Architecture

Use three layers:

1. Catalog
   - Stores reusable components: hooks, skills, plugins, MCP definitions, instruction files, env templates, adapters.

2. Profile spec
   - User-facing config such as `debug-java`, `write-code`, `copy-analysis`.
   - References catalog components by id and version.

3. Environment materializer
   - Resolves a profile to a fixed runtime directory.
   - Copies or symlinks selected components.
   - Writes generated `config.toml`, `settings.json`, `hooks.json`, MCP configs, `AGENTS.md` or `CLAUDE.md`.
   - Launches Codex or Claude with the right environment and flags.

The materializer should never mutate `~/.codex`, `~/.claude`, or `~/.agents` by default.

## Feasibility Matrix

| Surface | Codex | Claude Code | Feasibility |
| --- | --- | --- | --- |
| Separate global config | `CODEX_HOME` | `CLAUDE_CONFIG_DIR` | High |
| One-off overrides | `-c`, flags, `--profile` | `--settings`, CLI flags | High |
| Hooks | home/project/plugin hooks | settings hooks | High |
| MCP | `config.toml`, plugin MCP | `.mcp.json`, `--mcp-config` | High |
| Plugins | plugin config/cache under home | settings/plugins, `--plugin-dir` | Medium-high |
| Skills | user/repo/system/plugin skills | `.claude/skills`, plugins, commands | High |
| Instructions | `AGENTS.md` via home/repo | `CLAUDE.md` via home/repo | High |
| Running session unaffected by switch | process env + fixed selected env | process env + fixed selected env | High if the same env is not re-applied while running |
| Account isolation | auth/keychain caveats | macOS Keychain caveat | Medium |
| Daemon/port isolation | adapter-dependent | adapter-dependent | Medium |
| Managed policy bypass | not appropriate | not possible | Low, by design |

## Conclusion

The project is technically feasible.

The first version should not try to virtualize the whole OS. It should implement deterministic config materialization plus process-level home isolation:

- Codex: `CODEX_HOME` first, then `--profile` and generated config.
- Claude Code: `CLAUDE_CONFIG_DIR` first, then `--settings`, `--mcp-config`, `--plugin-dir`; use `--bare` for strict sessions.
- Non-standard packages: adapter contract with copy/symlink/install/probe modes and explicit global-mutation warnings.

The biggest design risk is not whether isolation is possible. It is whether the tool can normalize many agent-specific configuration formats without becoming an unsafe global config editor. The product boundary should be: generate fixed isolated environment homes and launch agents; never silently rewrite the user's real global homes.
