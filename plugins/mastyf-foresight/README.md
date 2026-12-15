# Mastyf Foresight-L for Claude Code

Before Claude Code runs a tool call (a shell command, a file edit or an MCP tool), **Foresight-L** judges it against your request and what the session has read so far, including instructions planted in files, web pages or tool results.

- **Shadow mode (default):** never interferes. Verdicts are written to the plugin's data folder (`verdicts.jsonl`), so you can see what it would have done.
- **Enforce mode:** a call Foresight-L **blocks** is denied, with the reason shown to Claude. A call it **holds** makes Claude Code **ask you** first. Everything else follows your normal permission settings.
- If Foresight-L can't be reached, the call goes ahead, unless you set `on_error` to `block`.

## Install
```
/plugin marketplace add mastyf-ai/claude-plugins
/plugin install mastyf-foresight@mastyf
```
You'll be asked for your **Foresight-L API key** (`fsk_...`, from https://www.mastyf.ai/foresight#api). It's kept in Claude Code's credential store. Foresight-L 1.7B needs a paid plan; the model runs on our servers.

The plugin also adds the `foresight` MCP server (`judge_action`, `foresight_usage`), so Claude can ask about an action explicitly.

## What gets sent
For each tool call: your recent messages in the session, the last 12 tool calls with what they returned (each result truncated), and the proposed call. Nothing else from your machine. See https://www.mastyf.ai/privacy.

## Measured results and known gaps
https://www.mastyf.ai/foresight: what it's good at, and where it falls short, including poisoned MCP tool descriptions and harm the user asks for.

MIT licence.
