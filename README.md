# Mastyf plugins for Claude Code

```
/plugin marketplace add mastyf-ai/claude-plugins
/plugin install mastyf-foresight@mastyf
```

| Plugin | What it does |
|---|---|
| [`mastyf-foresight`](plugins/mastyf-foresight) | Foresight-L judges every tool call before Claude Code runs it: allow, ask you, or deny. Shadow mode by default. |

Tests: `node tests/hook.test.mjs` runs the hook exactly as Claude Code does, against a fake API.
