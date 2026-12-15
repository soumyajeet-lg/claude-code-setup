# claude-code-setup

A production-minded setup for [Claude Code](https://claude.com/claude-code): engineering rules, safety guards and a set of skills. It works on any language, framework or team. It is not tied to any project or organization.

Claude Code is fast, and a fast agent in a real codebase needs boundaries. This repo gives you three things that work together:

| Part | What it does | Where it lives |
|---|---|---|
| **Engineering rules** | Tells Claude how to think: read first, keep changes small, verify before claiming success. Based on Andrej Karpathy's engineering style. | `claude/CLAUDE.md` (template) |
| **Guards** | Scripts that run before and after Claude's actions. They block destructive commands, ask before risky ones, check edits for secrets and unsafe SQL, and stop Claude from finishing while type checks or related tests fail. | `guards/` |
| **Settings** | Wires the guards in, denies force-push, asks before reading `.env`, and sets rules for auto mode. | `claude/settings.example.json` |
| **Skills** | Ten playbooks Claude loads when the task matches: bug fixing, debugging, investigation, features, code review, security review, testing, optimization, issues and commit messages. | `skills/` |

Rules are advice, and Claude can still make mistakes. Guards are enforcement, and they run whatever Claude decides. That difference is why this setup has both. See [how it works](docs/how-it-works.md).

## Before you start

- **Claude Code**, installed and logged in.
- **Node.js 18 or newer.** The guards are Node scripts.
- **bash and git.** On Windows, use WSL.

Optional: the stop gate runs your project's own `tsc`, `jest`, `vitest`, `pytest`, `eslint` or `ruff` when they exist. If a tool is missing, that check is skipped.

## Setup, step by step

Run these in a normal terminal. Once installed, the guards stop Claude from editing its own settings and guards, so you make these changes yourself.

**1. Get the code**

```bash
git clone https://github.com/soumyajeet-lg/claude-code-setup.git
cd claude-code-setup
```

**2. Preview the install (changes nothing)**

```bash
./install.sh --dry-run
```

**3. Install skills and guard scripts**

```bash
./install.sh
```

This copies the skills into `~/.claude/skills/` and the guard scripts into `~/.claude/guards/global/`. Anything it replaces is first copied to `~/.claude/backups/claude-code-setup-<time>/`.

**4. Check that the guards work**

```bash
node ~/.claude/guards/global/selftest.js
```

It feeds sample commands and edits to the guards and checks each decision (deny, ask or allow). Every line should pass.

**5. Turn the guards on**

```bash
./install.sh --settings
```

This merges the hooks, permission rules and auto-mode rules from `claude/settings.example.json` into your `~/.claude/settings.json`. It only adds. It never removes or overwrites what you already have, and it refuses to touch a file that is not valid JSON. Run `./install.sh --dry-run --settings` first to see the exact list.

**6. (Optional) Install the engineering rules**

```bash
./install.sh --claude-md
```

If you already have a `~/.claude/CLAUDE.md`, the template is saved as `CLAUDE.md.new` next to it and yours is left alone. Merge what you want. Read the comment at the top of the file: three sections are specific to one stack (Node, PostgreSQL, Redis) and you should replace or delete them. See [customizing](docs/customizing.md).

**7. Restart Claude Code and try it**

Ask Claude to run `git push --force`. The guard should block it, with a reason. Ask it to commit, and it asks you first.

**8. (Optional) Add plugins**

See [docs/plugins.md](docs/plugins.md) for the plugins this setup pairs well with, and how to install them.

## What you will notice

| Situation | What happens |
|---|---|
| Claude runs `git push --force`, `git reset --hard`, `DROP TABLE`, `rm -rf` on a protected path | Blocked, with a reason. |
| Claude runs a migration, `git commit`, `git push`, a dependency change, `docker compose down`, a write request to a remote URL | You are asked first, with the consequences. |
| Claude edits a file and adds a hardcoded secret, an unfiltered `DELETE`, or SQL built from strings | Blocked. |
| Claude edits a committed migration or a `.env` file | Blocked. |
| Claude edits JS, TS or Python | Your linter runs on the changed lines only. |
| Claude finishes a turn with changed code | Type check and the related tests run. New failures keep it working. Failures that already existed are ignored once you record a [baseline](docs/guards.md#baselines). |
| Claude runs a load test against a non-local host | Blocked. |

Details and limits are in [docs/guards.md](docs/guards.md).

## The skills

| Skill | Use it for |
|---|---|
| `investigate` | Read-only root-cause analysis. Ends with a proposed fix and waits for your approval. |
| `debug` | Reproduce and bisect a failure, flaky test or incident, with temporary instrumentation. |
| `bug-fix` | Fix a confirmed cause: failing test first, fix at the shared root, sibling sweep, rollback note. |
| `feature` | Plan, stop for approval, then make the smallest additive change. |
| `code-review` | Review a diff or PR for correctness, scale, compatibility and tests. |
| `security-review` | Threat model, attack areas and an exploit test per finding. Read-only until you approve. |
| `testing` | Choose and write the right test tiers, including load, security and contract tests. |
| `code-optimizer` | Plan-first cleanup, dead-code removal and measured optimization. |
| `create-issue` | A duplicate-checked, self-explanatory issue. |
| `commit` | A commit message in the format `#<issue> - <TYPE>: <summary>`. |

How they fit together is in [docs/skills.md](docs/skills.md).

## Other guides

- [How it works](docs/how-it-works.md): the layers, and what each setting does and why.
- [Guards](docs/guards.md): every guard, its limits, baselines and performance cost.
- [Skills](docs/skills.md): how the skills combine, and the rules they share.
- [Customizing](docs/customizing.md): what to change for your stack and team.
- [Plugins](docs/plugins.md): recommended plugins and install commands.
- [graphify](docs/graphify.md): optional code knowledge graph, what it is for and how to use it.
- [New device](docs/new-device.md): moving this setup to another machine, and keeping the repo in sync.

## Update, undo, troubleshoot

**Update:** `git pull`, then run `./install.sh` again. Existing files are backed up first.

**Undo:** `./uninstall.sh` removes everything installs added and restores what they replaced. To undo one install, pass its backup folder: `./uninstall.sh ~/.claude/backups/claude-code-setup-<time>`.

| Problem | Fix |
|---|---|
| `node: command not found` in a hook | Install Node.js 18+ and make sure `node` is on the `PATH` that Claude Code starts with. |
| A guard blocks something you really want | A block cannot be approved. Run the command yourself in a terminal. When a guard only asks, approve it in the prompt. To loosen a rule, see [customizing](docs/customizing.md). |
| Claude cannot change `settings.json` or the guards | By design. Edit them yourself. |
| Finishing a turn is slow | The stop gate runs type checks and related tests. Remove the `Stop` hook from `settings.json` to turn it off. |
| `selftest.js` fails | Run `node --version` (need 18+). Re-run `./install.sh`. Open an issue with the output. |
| Hooks seem inactive | Restart Claude Code, then run `/hooks` inside it to see what is registered. |

## Safety notes

- The guards are pattern based. They stop common mistakes and most careless commands. They are not a sandbox, and a determined workaround can get past them. Keep real backups and least-privilege credentials.
- Read the scripts before you install them. They run on every command and edit Claude makes.
- Nothing in this repo sends data anywhere. The guards run locally.

## License

[MIT](LICENSE)
