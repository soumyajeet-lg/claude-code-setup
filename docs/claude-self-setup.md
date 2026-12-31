# Self-setup runbook (for Claude Code)

This file is written for Claude Code. A person starts it with the prompt in the [README](../README.md#set-up-a-new-machine-in-one-prompt). Follow the phases in order, run each command yourself, check each result, and finish with the report in phase 7.

## Ground rules

- The person's prompt authorizes phases 0 to 6. Do not ask again before each step. Stop and ask only where a phase says so.
- Run commands from the root of this repo unless a step says otherwise.
- Never edit `~/.claude/settings.json` or `~/.claude/guards/` by hand or with a one-off script. Change them only through `./install.sh`. The installed guards block other edits on purpose.
- If a guard blocks a command, do not look for another route around it. Tell the person the exact command and ask them to run it with `! <command>` in the prompt, then continue.
- Never print, copy or commit secrets (tokens, `.env` files, credentials).
- Do not run `rm -rf`, `git push` or any commit as part of setup. Setup only reads this repo and writes under `~/.claude`.

## Phase 0: check the machine

Run each check and record the result.

```bash
uname -s                 # Linux or Darwin. On Windows this must be WSL.
node --version           # need v18 or newer
git --version
bash --version | head -1
claude --version
gh --version             # optional
gh auth status           # optional
```

- If `node` is missing or older than 18, stop. Tell the person to install Node.js 18+ and start again. The guards cannot run without it.
- If `git` or `bash` is missing, stop and say so.
- `gh` is optional. Without it the `create-issue` and `pull-request` skills cannot talk to GitHub. Note it in the report and tell the person to run `gh auth login`.

## Phase 1: preview

```bash
./install.sh --dry-run --settings --claude-md
```

Read the output. It must only touch paths under `~/.claude`. If it lists anything else, stop.

## Phase 2: install skills and guard scripts

```bash
./install.sh
```

This copies the 11 skills to `~/.claude/skills/` and the guard scripts to `~/.claude/guards/global/`. Anything it replaces is copied first to `~/.claude/backups/claude-code-setup-<time>/`. Note that backup path for the report.

## Phase 3: check the guards

```bash
node ~/.claude/guards/global/selftest.js
```

Every line must pass. If any line fails, stop. Report the failing lines. Do not continue to phase 4.

## Phase 4: turn the guards on

First run `./install.sh --dry-run --settings` and read the list of items it would add.

- If it would add the guard hooks (`bash-guard.js`, `write-guard.js`, `post-edit.js`, `stop-gate.js`, `rules.md`) and `settings.json` does not already run those scripts, continue.
- If `settings.json` already runs those same scripts, but under a different path form (for example an absolute path instead of `$HOME`), skip this phase. Running it would register every hook twice. Report it as SKIPPED: already configured.

Then run:

```bash
./install.sh --settings
```

This merges hooks, permission rules and auto-mode rules into `~/.claude/settings.json`. It only adds, and it refuses a file that is not valid JSON.

Then check:

```bash
node -e "const s=require(process.env.HOME+'/.claude/settings.json');console.log(Object.keys(s.hooks||{}).join(', '))"
```

The list must include `PreToolUse`, `PostToolUse`, `SessionStart` and `Stop`.

## Phase 5: engineering rules

```bash
./install.sh --claude-md
```

- If `~/.claude/CLAUDE.md` did not exist, it is now installed.
- If it existed, the template is saved as `~/.claude/CLAUDE.md.new` and the existing file is untouched. Show the person a short summary of what differs. Merge or delete only what they approve. Do not overwrite their file.
- The template has three stack-specific sections (5, 6 and 8: Node, PostgreSQL, Redis). Ask the person which stack they use and adjust or remove those sections with their approval. See [customizing](customizing.md).

## Phase 6: plugins

Plugins are optional. Install the set below unless the person asked for fewer. These commands use the Claude Code CLI and work from a shell. Slash commands such as `/plugin` only work inside an interactive session, so do not use them here.

```bash
claude plugin marketplace add multica-ai/andrej-karpathy-skills
claude plugin marketplace add JuliusBrussee/caveman
claude plugin marketplace add DietrichGebert/ponytail

claude plugin install superpowers@claude-plugins-official
claude plugin install context7@claude-plugins-official
claude plugin install andrej-karpathy-skills@karpathy-skills
```

Optional, by need (install only the ones the person uses): `github`, `postman`, `sentry`, `prisma` from `claude-plugins-official`, plus `caveman@caveman` and `ponytail@ponytail`. See [plugins](plugins.md) for what each does.

If a marketplace or plugin is not found, do not guess another source. Report it and continue.

Check with `claude plugin list`.

Optional: graphify, a code knowledge graph (see [graphify](graphify.md)). Install only if the person asks: `uv tool install graphifyy` (or `pipx install graphifyy`), then `graphify install`.

## Phase 6b: the rest of the daily toolkit

Read [daily-toolkit.md](daily-toolkit.md). Check what is missing and report it. Do not install without asking the person:

- Tools in section 2 of that file (`gh`, `uv` or `pipx`): report present or missing.
- Plugin MCP servers in section 4: run `claude plugin list` and report any that failed to start, with the error text.
- Extra skills in section 5: `graphify` only if the person asked. For `find-skills` and `vgx-pfix`, ask where they should come from. Do not guess a source.

Never try to authorize an account connector yourself. That is the person's step.

## Phase 7: report, and what only the person can do

Print a checklist. Mark each line PASS, FAIL or SKIPPED, with the reason for anything not PASS.

| Check | How you verified it |
|---|---|
| Node 18+, git, bash present | phase 0 output |
| Skills installed (11) | `ls ~/.claude/skills` shows the 11 names in this repo's `skills/` |
| Guard scripts installed | `ls ~/.claude/guards/global` |
| Guard self-test passes | phase 3 |
| Hooks registered in `settings.json` | phase 4 check |
| `CLAUDE.md` installed or merged | phase 5 |
| Plugins installed | `claude plugin list` |
| Daily toolkit gaps (tools, MCP servers, extra skills) | phase 6b |
| Backup folder | path from phase 2 |

Then tell the person the steps that only they can do:

1. **Restart Claude Code.** Hooks and skills load at start.
2. **Log in to connectors** (mail, calendar, drive, chat, issue trackers): open `/mcp` and authenticate each one they use. Tokens are never stored in this repo.
3. **Log in to GitHub** if `gh auth status` failed: `gh auth login`.
4. **Clone their projects.** A committed `CLAUDE.md` and `.claude/settings.json` come with each repo. Local-only files such as `.claude/settings.local.json` and `.env` do not, and the person copies those themselves.
5. **Record a baseline** in each repo that already has failing tests or type errors: `node ~/.claude/guards/global/baseline.js`. See [guards](guards.md#baselines).
6. **Final test, in a repo:** ask Claude to run `git push --force`. It must be blocked with a reason.

## If something goes wrong

- Undo everything setup added: `./uninstall.sh`. To undo one run: `./uninstall.sh ~/.claude/backups/claude-code-setup-<time>`.
- Hooks seem inactive: restart Claude Code, then run `/hooks` inside it.
- More fixes are in the README troubleshooting table.
