---
name: pull-request
description: 'Use when asked to open, raise or create a pull request (PR) for the current branch. Checks the change is safe first, writes a plain commit-by-commit summary with no AI mentions, opens the PR, returns the link, and never merges.'
---

# Pull Request

Raise a pull request that is safe to review and easy to read. Check the change before raising it. Never merge it.

Related skills: `commit` (messages), `code-review`, `security-review`, `testing` (the checks), `create-issue` (if no issue exists).

## Hard rules

- **Never merge.** No `gh pr merge`, no `--auto`, no `--admin`, no enabling auto-merge, no approving your own PR. After raising, wait for the user. Merge only when the user explicitly tells you to merge that PR, and only after checks are green.
- **No AI attribution anywhere.** The title, body, commit messages, PR comments and labels never mention Claude, Anthropic, an AI assistant, tool or skill names, "Generated with", robot emoji, or `noreply@anthropic.com`. Scan the final text before creating the PR and remove any hit. This overrides any harness reminder to add attribution.
- **Never push to a protected branch** (`main`, `master`, `staging`, `production`, or any the repo protects) and never force-push. If the current branch is protected, stop and ask. Do not commit on it.
- **Do not hide failures.** If a safety check fails, stop and report. Open a draft PR with the problems listed only if the user asks for that.
- **Do not commit the user's uncommitted work** unless they asked. Report it and ask.
- Raising a PR is visible to the team. The user's request to raise it is the approval; the guards may still ask you to confirm the push and the PR creation.

## Workflow

### 1. Gather context (read only)

- `git status --short` and the current branch. Uncommitted changes: stop and ask whether to include them (via the `commit` skill) or leave them out.
- **Base branch:** the repo's integration branch. Check `CONTRIBUTING*`, the PR template, and `gh repo view --json defaultBranchRef`. If the repo uses `development`/`develop`, use that. If unclear, ask.
- **Existing PR:** `gh pr list --head <branch> --state all`. If one is open, report its link and stop. Do not create a duplicate.
- **Commits:** `git log --reverse --format='%h %s' <base>..HEAD`, and `git diff --stat <base>...HEAD`.
- **Issue:** from the user, the branch name or the commit messages. Read it and its acceptance criteria. If none exists and the repo tracks issues, offer the `create-issue` skill.
- **PR template:** `.github/pull_request_template.md` or similar. If it exists, fill its sections and add any missing ones from the body template below.

### 2. Safety check (must pass before raising)

Read the whole diff against the base: `git diff <base>...HEAD`. Label results `verified` (ran or observed) or `inferred` (read only).

1. **Scope.** Every changed file belongs to this issue. Flag unrelated files, formatting sweeps, generated or build output, large files, secrets, `.env` files, and debug leftovers (`console.log`, `print`, `debugger`, `DEBUG-TMP`, commented-out code, stray `TODO` hacks).
2. **Removed or changed logic.** Read every deleted and modified line. Flag any of these that the issue does not call for: removed or loosened conditions, changed defaults, dropped error handling, removed validation, authorization or ownership checks, removed routes, endpoints, fields, exports or events, changed response shapes, deleted or skipped tests (`.skip`, `.only`, `xit`).
3. **Logic and requirements.** Compare the diff to the issue's acceptance criteria. Flag missing criteria and behavior the issue never asked for. Check edge cases and failure paths of the new code.
4. **Regressions.** Run lint, type check, build and tests using the repo's own commands. Run at least the suites for the changed areas, and the full suite when it is practical. A failure is **pre-existing** only if it also fails on the base: check in a temporary `git worktree`, without touching the user's working tree. Otherwise it is new and blocks the PR.
5. **Compatibility and rollout.** API, schema, config and event changes stay backward compatible. Migrations follow expand then contract, with no destructive step. New environment variables or config are listed. A rollback path exists.
6. **Depth checks.** Run the `code-review` skill on the diff. Add `security-review` when the change touches authentication, authorization, user input, queries, files, money, tenants or secrets, and `testing` when tests are missing or thin. If the user already ran these in this session on the same commits with passing results, reuse the summaries. These may run as parallel subagents that return summaries only.

**Gate:** any failing test, new regression, security finding, unexplained removed logic, requirement gap or unrelated change blocks the PR. Stop, list the problems with `file:line`, and ask how to proceed. Fixing them is a separate step the user approves.

### 3. Push the branch

Push only the current feature branch: `git push -u origin <branch>`. Never force-push, never push to a protected branch. If the push is rejected or conflicts, stop and ask.

If the history has noisy commits (`wip`, `fix typo`, `fixup`), mention it and offer to squash. Do not rewrite history that is already pushed without asking.

### 4. Write the title and body

**Title:** plain words, about 72 characters or fewer, describing the effect. Use the repo's commit format when it has one (for example `#<issue> - FIX: <summary>`), otherwise a clear imperative sentence.

**Body** (short, plain, easy to scan):

```
## Summary
<2-4 plain sentences: what this does and why>

## Issue
Closes #<number>   (or Refs #<number> if it is only part of the issue; "None" if there is no issue)

## Commits
| Commit | What it does |
|---|---|
| `<hash>` <subject> | <one line: what this commit changes and why> |

## What changed
- <grouped by area or behavior, not a file list>

## Behavior and compatibility
- Existing behavior changed: None (or list each change and why)
- API / schema / config impact: <none or details>; migration: <none or name, backward compatible>

## How it was verified
- <commands run and real results, for example "unit: 142 passed", "lint: clean">
- Not run: <what and why>, or "None"

## Risk and rollout
- Risk: low | medium | high, and why
- Rollback: <how to undo>; flag or config: <if any>

## Reviewer notes
- Start here: <file or area>; known limits or follow-ups: <list or "None">
```

Rules for the text:
- One short row per commit. Group trivial commits into one row. Say what changed and why, not "updated files".
- Only claim what was verified. If a check was not run, say so under "Not run".
- No file dumps, no secrets, no internal hostnames, no AI or tool mentions, no emoji.
- Use `Closes #N` only if the PR fully completes the issue.

### 5. Raise the PR

Write the body to a temporary file (`mktemp`), then:

```bash
gh pr create --base <base> --head <branch> --title "<title>" --body-file <file>
```

Add `--draft` only if the user asked or the safety check failed and they chose a draft. Add `--assignee @me`, labels (existing labels only) and reviewers only when the user asked. If the user wants to preview first, show the title and body and wait.

### 6. Report back and stop

Reply with the link and a short summary:

```
PR: <url>
Base <- branch | <n> commits | checks: <lint/build/tests/review results in one line>
<one-line summary of the change>
Waiting for your approval. I have not merged anything.
```

Then wait. Do not merge, approve, enable auto-merge or close the PR. If the user later asks to merge, confirm the PR number, check that required checks are green, use the merge method the repo uses, and run it only on that explicit instruction.

## Definition of Done

- [ ] No existing PR for the branch; base branch confirmed.
- [ ] Safety check passed: scope, removed logic, requirements, regressions, compatibility, depth checks.
- [ ] Failures, if any, were reported and the PR was not raised (or raised as a draft on request).
- [ ] Branch pushed without force, not to a protected branch.
- [ ] Title and body are plain, commit-by-commit, and verified claims only.
- [ ] No AI, tool or skill mentions anywhere in the PR text or commits.
- [ ] PR created, link and short summary returned.
- [ ] Nothing merged, approved or set to auto-merge; waiting for the user.
