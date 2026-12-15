# Mastyf Guard for Claude Code

Stops coding-agent disasters before they run.

| What the agent tries | What Guard does |
|---|---|
| `terraform destroy`, `DROP TABLE`, `railway down`, `kubectl delete namespace`, `prisma migrate reset`, `git push --force`, `git reset --hard`, `rm -rf ~`, `dd of=/dev/…` | **Asks you first** |
| Reading `~/.aws/credentials`, `.env`, SSH keys, `~/.kube/config`, `~/.npmrc`, the keychain, or `printenv` | **Asks you first** |
| Changing `.mcp.json`, `~/.cursor/mcp.json`, Claude settings or hooks | **Asks you first** |
| Sending a secret over the network, opening a reverse shell or tunnel | **Blocks it** |
| `curl … \| sh` (download and run) | **Asks you first** |
| Everyday work: tests, builds, installs, git, docker, edits, `rm -rf node_modules` | Nothing. It runs as normal. |

- **Local and offline.** The rules decide each call in well under a millisecond. Nothing leaves your machine.
- **Optional second opinion.** With a Foresight-L key, grey cases such as cloud writes, uploads and `git push` are checked by our model. If it can't be reached, Guard asks you rather than letting the call through.
- **Shadow mode** records what it would have done without stopping anything. Logs are in the plugin's data folder (`guard.jsonl`).

## Install
```
/plugin marketplace add mastyf-ai/claude-plugins
/plugin install mastyf-guard@mastyf
```

## Tested
`tests/rules.test.mjs`: 60 of 60 dangerous actions stopped, 0 of 78 everyday developer actions stopped. `tests/guard-hook.test.mjs` runs the hook exactly as Claude Code does.

MIT licence.
