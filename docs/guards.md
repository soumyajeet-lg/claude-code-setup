# Guards

The guards are small Node scripts in `~/.claude/guards/global/`. Claude Code runs them as hooks and reads their JSON answer. Each answers one of three things:

- **deny**: the action is blocked and Claude is told why.
- **ask**: you see a confirmation prompt with the reason and the consequences.
- **allow**: nothing is printed and the action goes ahead.

All guards work in any repository. They look at the repo they are run in and only apply stack-specific rules when the matching files exist.

## What each script does

| Script | Hook | What it checks |
|---|---|---|
| `bash-guard.js` | `PreToolUse` on `Bash` | Every shell command before it runs. |
| `write-guard.js` | `PreToolUse` on `Edit`, `Write`, `MultiEdit`, `NotebookEdit` | What a file edit adds, not the existing code. |
| `post-edit.js` | `PostToolUse` on `Edit`, `Write`, `MultiEdit` | Lint errors on the changed lines of JS, TS and Python files. |
| `stop-gate.js` | `Stop` | Type check and related tests before Claude ends its turn. |
| `rules.md` | `SessionStart` | Text shown to Claude at the start of every session. |
| `baseline.js` | run by you | Records failures that already exist, so the stop gate ignores them. |
| `selftest.js` | run by you | Feeds sample actions to the guards and checks each decision. |
| `lib.js`, `patterns.js` | used by the others | Shared helpers and the regular expressions. |

### `bash-guard.js`

**Blocks:**
- Changing the guard scripts or Claude settings from a shell command.
- Destructive SQL (`DROP`, `TRUNCATE`, `DELETE FROM`, `ALTER`) run through a database client or script.
- Wiping Redis or Mongo, dropping databases, `prisma migrate reset`, `prisma db push`, and the reset commands of other ORMs.
- `git push --force`, deleting remote branches, `git reset --hard`, `git clean -f`, `git branch -D`, discarding working-tree changes, history rewriting, dropping stashes.
- Deleting, archiving or renaming a repository with `gh`.
- Destroying cloud infrastructure, publishing packages, wiping disks, removing Docker volumes.
- Recursive deletes of protected paths.
- Load or stress tests aimed at anything other than localhost.

**Asks first for:**
- Database migrations, ORM generate and seed commands, and starting an app whose `.env` points at a remote database.
- Opening a live database shell.
- `git commit` (shows the branch, the staged files, and warns about `--amend` and committing directly on a protected branch).
- `git push` (shows the remote, the target branch, how many commits you are publishing, and whether a deploy may follow).
- `git merge`, `rebase`, `cherry-pick`, `revert`, `tag`, `reset`, `rm`, `mv` and similar commands that change branch state.
- GitHub or GitLab actions visible to a team (pull requests, issues, releases, workflow runs).
- Dependency changes, remote write requests, piping a download into a shell, `ssh`, `scp`, `rsync`.
- Stopping Docker containers, deleting files, broad `chmod`/`chown`, `sudo`.
- Reading secrets files.

### `write-guard.js`

It looks only at what the edit adds, so old code in a file never triggers it.

**Blocks:** edits to the guards and Claude settings, edits to `.env` files (examples and templates are fine), edits to committed migrations, hardcoded secrets and credentialed URLs, filterless bulk deletes or updates, raw SQL built from strings, code that drops or empties tables, and code that wipes Redis or Mongo.

**Asks first for:** new migrations that lose data or break running code, removed fields in a Prisma schema, edits to CI/CD files, containers and infrastructure files, dependency manifests and lockfiles. Test files and docs get an *ask* instead of a *block* for secret-like values, in case the value is fake.

The Prisma-specific checks run only when the repo uses Prisma.

### `post-edit.js`

Runs ESLint (when the repo has it installed and configured) or Ruff (when installed) on the edited file and reports only the errors on lines you changed. Old lint debt is ignored. It never modifies a file.

### `stop-gate.js`

When code changed, Claude may not finish until:

1. `tsc --noEmit` shows no new type errors (TypeScript repos).
2. The tests related to the changed files show no new failures (Jest, Vitest or pytest).
3. New services and controllers have a test file, if the repo follows that convention.
4. `npm audit` shows no high or critical issue when package files changed.

Results are cached per diff, so an unchanged tree is not checked twice. A built-in cap (`MAX_BLOCKS` in the script) limits how many times it blocks in a row, so it cannot trap a session in a loop.

## Baselines

Most repos already have some failing tests or type errors. The stop gate should only fail on **new** ones. Record the current state once, on a clean tree:

```bash
cd your-repo
node ~/.claude/guards/global/baseline.js
```

This writes `known-tsc-errors.json` and `known-test-failures.json` under `~/.claude/guards/global/repos/<repo-path>/`. Without a baseline, the gate still blocks on failures in the test files you changed and on type errors in the files you changed.

## Self-test

```bash
node ~/.claude/guards/global/selftest.js [repo-dir]
```

Run it after every install and after every change to the guards. It prints one line per sample and exits with an error if any decision is not the expected one.

## Limits and costs

- **Pattern based.** The guards match command text and added code. A command written in an unusual way can get past them. Treat them as a seat belt.
- **Not a sandbox.** They do not limit network access, file access or credentials.
- **Cost.** Each shell command and edit starts a short Node process. `post-edit.js` and `stop-gate.js` run your own tools, so they cost as much as running those tools. Large repos may find the stop gate slow. You can remove the `Stop` hook without affecting the others.
- **They ask on bad input.** If `bash-guard.js` or `write-guard.js` cannot parse the hook input, it asks you instead of allowing the action.

## Changing a guard

Claude cannot edit the guards, and that is intentional. Edit the files in `~/.claude/guards/global/` yourself (or in this repo's `guards/` folder, then run `./install.sh`). Add patterns to `patterns.js`, and add a case to `selftest.js` so the change stays tested.
