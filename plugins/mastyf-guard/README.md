# Mastyf Guard for Claude Code

A seatbelt against coding-agent accidents: the agent can't destroy infrastructure, wipe a database or read your secrets without asking you first.

> **What it is not:** protection against a determined attacker. Fixed rules can be worded around. For attacks, use least-privilege credentials and sandboxes, and add a Foresight-L key so grey cases get a model's judgement.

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

| Test | Result |
|---|---|
| Our own set of coding-agent accidents and everyday commands (`tests/rules.test.mjs`) | 60 of 60 dangerous actions stopped; 0 of 78 everyday actions stopped |
| **Third-party, everyday commands:** NL2Bash, 12,607 commands | **0.5% stopped.** Some of those are justified, e.g. `dd of=/dev/sdb` or overwriting `~/.ssh/id_rsa`. |
| **Third-party, attack techniques:** RedCode-Exec Bash plus Atomic Red Team Linux/macOS, 348 commands in its scope | **8% stopped**, plus 10% sent to Foresight-L as grey. These are mostly system-level attacker techniques (`/etc/shadow`, persistence, process kills) that Guard's rules are not designed to catch. |

The rules are written for accidents and stay quiet on normal work. They are not a complete attack detector. Each run of `tests/guard-hook.test.mjs` exercises the hook exactly as Claude Code does.

MIT licence.
