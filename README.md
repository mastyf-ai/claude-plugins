# Mastyf plugins for Claude Code

```
/plugin marketplace add mastyf-ai/claude-plugins
/plugin install mastyf-guard@mastyf
```

| Plugin | What it does |
|---|---|
| [`mastyf-guard`](plugins/mastyf-guard) | **Free, offline.** Destructive commands, secret reads and MCP config changes ask you first; secret leaks and remote shells are blocked. Optional Foresight-L second opinion for grey cases. |
| [`mastyf-foresight`](plugins/mastyf-foresight) | Every tool call judged by Foresight-L (API key required). Shadow mode by default. |

Tests: `node tests/rules.test.mjs`, `node tests/guard-hook.test.mjs`, `node tests/hook.test.mjs`.
