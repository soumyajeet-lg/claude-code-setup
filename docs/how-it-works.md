# How it works

This setup has four layers. Each one does a different job, and each covers a gap in the others.

| Layer | File | Strength | Weakness |
|---|---|---|---|
| Rules | `~/.claude/CLAUDE.md` | Shapes how Claude thinks in every session | It is advice. Claude can drift or misread it. |
| Skills | `~/.claude/skills/<name>/SKILL.md` | Full playbooks, loaded only when the task matches | Loaded by Claude's judgment, so a vague request may not trigger one. |
| Settings | `~/.claude/settings.json` | Permissions and hooks are enforced by Claude Code, not by Claude | Needs rules written for it. |
| Guards | `~/.claude/guards/global/*.js` | Run on every command and edit, whatever Claude decides | Pattern based, so they catch common cases, not every case. |

The rule of thumb: put judgment in rules and skills, and put "never" in settings and guards.

## One request, end to end

1. **Session starts.** A `SessionStart` hook prints `rules.md` (a short list of production guardrails) into the conversation. Claude also loads `CLAUDE.md`.
2. **You ask for something.** If it matches a skill's description (for example "fix this bug"), Claude loads that skill and follows its steps.
3. **Claude wants to run a command.** `bash-guard.js` reads it first. It answers *deny* (blocked, with a reason), *ask* (you approve or refuse), or *allow*.
4. **Claude wants to edit a file.** `write-guard.js` looks at what the edit adds and answers the same way.
5. **The edit lands.** `post-edit.js` runs your linter on the changed lines and reports problems.
6. **Claude wants to commit.** A review agent reads the staged diff and fails the commit for real problems such as a missing authorization check or an N+1 query.
7. **Claude finishes.** `stop-gate.js` runs the type check and the tests related to the changed files. New failures stop it from finishing.

## The settings, key by key

`claude/settings.example.json` contains these parts.

### `permissions`

| Key | Meaning |
|---|---|
| `deny` | Commands Claude can never run. The example denies `git push --force` and `git push -f`. |
| `ask` | Actions that always need your yes. The example asks before reading any `.env` file, so secrets do not land in the transcript. |
| `disableBypassPermissionsMode` | Removes the "skip all permission prompts" mode. Without it, one setting could switch every prompt off. Delete this line if you want that mode available. |

### `hooks`

A hook runs your command at a point in Claude's lifecycle. The command gets the event as JSON on stdin and answers with JSON on stdout.

| Event | Matcher | Runs | Purpose |
|---|---|---|---|
| `SessionStart` | all | `cat rules.md` | Puts the guardrails in front of Claude at the start. |
| `PreToolUse` | `Bash` | `bash-guard.js` | Deny or ask before shell commands. |
| `PreToolUse` | `Bash`, only for `git commit*` | Review agent | Reviews the staged diff before it is committed. |
| `PreToolUse` | `Edit`, `Write`, `MultiEdit`, `NotebookEdit` | `write-guard.js` | Deny or ask before file changes. |
| `PostToolUse` | `Edit`, `Write`, `MultiEdit` | `post-edit.js` | Lint the changed lines. Never modifies files. |
| `Stop` | all | `stop-gate.js` | Type check and related tests before Claude finishes. |

The hook paths use `$HOME`, so the same file works for any user name.

### `autoMode`

Auto mode lets Claude proceed without asking for each action. These lists tell its classifier what to hold back.

- `soft_deny`: actions that need your explicit request in this conversation (commit, push, migrations, dependency changes).
- `hard_deny`: actions that are never allowed (destructive database statements, wiping Redis or Mongo, force-pushing, destroying cloud infrastructure, load tests against remote hosts).
- `$defaults` keeps the built-in rules and adds yours on top.

You can also add an `environment` list that describes your own setup, such as trusted repos and domains. See [customizing](customizing.md).

## The engineering rules

`claude/CLAUDE.md` is organized so Claude works in the order a careful engineer would:

1. **Think before coding.** Understand the problem and read the real code first.
2. **Simplicity first.** The simplest solution that correctly solves the problem.
3. **Understand existing systems.** Reuse what the repo already has.
4. **Minimal changes.** Touch only what is needed.
5. **Verify everything.** Run it, read the diff, and never claim a test passed unless it ran.

The remaining sections turn these into specifics: workflow phases, architecture, performance, security, reliability, testing, review, change management and a definition of done.

## What this setup cannot do

- It cannot make Claude correct. It makes mistakes cheaper to catch and harder to cause.
- It cannot stop a destructive action that arrives by a route the guards do not recognize. Treat the guards as a seat belt, not a vault.
- It does not isolate Claude from your network or your credentials. Use a disposable environment for anything risky.
