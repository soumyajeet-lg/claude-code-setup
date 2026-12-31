# claude-code-setup

This repo is a portable Claude Code setup: engineering rules, safety guards, settings and skills. It is not an application.

## If the person asks you to set up this machine

Read `docs/claude-self-setup.md` and follow it phase by phase. Run the steps yourself, verify each one, and finish with its report. Do not skip the guard self-test, and do not edit `~/.claude/settings.json` or `~/.claude/guards/` except through `./install.sh`.

## If the person asks you to change this repo

- `skills/`, `guards/`, `claude/` and `docs/` are the source of truth. Edit them here, not in `~/.claude`.
- Keep the repo free of anything personal: names, company or project names, domains, paths, tokens. It is public.
- After a change to `guards/`, run `node guards/selftest.js` and make sure it passes.
- Keep `README.md` and `docs/` in step with the change.
- Commit, push and open PRs only when asked.
