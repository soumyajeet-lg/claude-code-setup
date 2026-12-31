# Moving to a new device

This repo is the source of truth for your setup, so a new machine takes a few minutes.

**Fastest way:** let Claude Code do it. Use the one-prompt box in the [README](../README.md#set-up-a-new-machine-in-one-prompt), which sends Claude through [claude-self-setup.md](claude-self-setup.md). The checklist below is the same work done by hand.

## Checklist

**1. Install the basics**
- Claude Code, then log in.
- Node.js 18+, git, bash (WSL on Windows).
- The GitHub CLI (`gh`), if you use skills or plugins that call it, then `gh auth login`.

**2. Install this setup**

```bash
git clone https://github.com/soumyajeet-lg/claude-code-setup.git
cd claude-code-setup
./install.sh --dry-run          # look first
./install.sh --settings         # skills + guards + hooks and permissions
./install.sh --claude-md        # optional: the engineering rules
node ~/.claude/guards/global/selftest.js
```

**3. Add plugins**

Follow [plugins.md](plugins.md). Plugin caches are not copied between machines, so each plugin is installed again.

**4. Reconnect accounts**

Connectors (mail, calendar, drive, chat, issue trackers and so on) are tied to your account and need to be authorized again on the new machine. Open `/mcp` inside Claude Code and authenticate each one you use. Tokens are never stored in this repo.

**5. Bring your projects**

- Clone your repos. A committed `CLAUDE.md` and `.claude/settings.json` come with them.
- Local-only files (`.claude/settings.local.json`, repo-specific skills that are not committed) do not. Copy them over yourself.
- Record a guard baseline in each repo that already has failing tests or type errors: `node ~/.claude/guards/global/baseline.js`.

**6. Check it works**

Start Claude Code in a repo and ask it to run `git push --force`. It should be blocked.

## What is not copied, on purpose

| Item | Why |
|---|---|
| Login and credentials | Secrets. Log in again. |
| Conversation history, caches, session data | Local and large. |
| Plugin caches | Reinstalled from their marketplaces. |
| Per-repo guard baselines | They describe one machine's checkout. Re-record them. |

## Keeping this repo in sync with your live setup

If you improve a skill or a guard directly in `~/.claude`, copy the change back so the repo stays the source of truth. For example:

```bash
cp -a ~/.claude/skills/commit skills/        # one skill
cp ~/.claude/guards/global/*.js guards/      # the guard scripts
git diff                                     # review before committing
```

Before you commit, look through the diff for anything that is specific to you (names, domains, paths, tokens). This repo is public.

## Keep personal settings separate

Your real `~/.claude/settings.json` often holds details about your own company and projects. Keep that file out of this repo. If you want it tracked, use a separate private repository.
