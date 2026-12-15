---
name: commit
description: 'Use when asked to write a commit message for completed work. Produces one accurate, concise message in the format `#<ISSUE_NUMBER> - <TYPE>: <Short description>`; it never runs the commit unless asked.'
---

# Commit Message

Write a clear, accurate commit message that describes the completed work in the required format. This skill writes the message. It does not stage, commit, amend, push or tag unless the user explicitly asks for that action.

Never invent changes that were not implemented. Never invent an issue number.

## Required format

```
#<ISSUE_NUMBER> - <TYPE>: <Short description>
```

Examples:

```
#23 - FIX: Resolve login redirect issue
#51 - FEAT: Add order search functionality
#82 - REFACTOR: Simplify authentication middleware
#104 - TEST: Add integration tests for login flow
#130 - CHORE: Update project dependencies
```

This format is the default in every repository. Use a different format only when the user says so, or when the repository enforces another one through a `commitlint` config or a commit-msg hook. Do not switch formats just because older history looks different.

## Types

Choose the most appropriate type, upper case. Use exactly one.

| Type | Use for |
|---|---|
| FIX | Bug fixes |
| FEAT | New features |
| REFACTOR | Code improvements without behavior change |
| TEST | Tests added or updated |
| DOCS | Documentation only |
| CHORE | Maintenance tasks |
| STYLE | Formatting or styling only |
| PERF | Performance improvements |
| BUILD | Build or dependency changes |
| CI | CI/CD changes |
| CONFIG | Configuration changes |
| SECURITY | Security improvements |

Quick mapping: bug fixed is FIX, new functionality is FEAT, only refactoring is REFACTOR, only tests is TEST, only a dependency update is CHORE (or BUILD if the repo treats build tooling separately), only a security improvement is SECURITY.

## Workflow

### 1. Understand the changes

- Run `git status` and `git diff --cached` (or `git diff` if nothing is staged and the user wants a message for the working tree).
- Review all modified files, understand the completed work and the original issue, and identify the primary purpose of the change.
- Confirm the staged content matches what the user described. If it includes unrelated files, generated files, build output or anything that looks like a secret, say so before writing the message.

Never guess.

### 2. Determine the type

Choose only one primary type. If the diff mixes unrelated changes, do not write one blended message. Recommend splitting into separate commits, suggest `git add -p` (or `git add <paths>`) for each, and write one message per commit.

### 3. Write the summary

The summary must:

- Describe the actual change and focus on what changed.
- Be concise and easy to understand.
- Use sentence case and avoid unnecessary words.
- Keep the part after the prefix under 72 characters whenever practical.

Good:

```
Resolve dashboard loading issue
Add user profile search
Improve API validation
Simplify order service logic
```

Bad:

```
Fixed some bugs
Updated code
Changes
Work completed
Misc fixes
```

### 4. Issue number

Always place the issue number first, for example `#245 - FIX: Resolve dashboard loading issue`.

If the issue number is unavailable, ask the user for it before producing the final message. Do not guess it, and do not take it from a branch name unless the branch name clearly contains it and the user would expect that. Never invent an issue number.

### 5. Body (optional)

The message is the subject line, plus an optional plain-English body. Add a body only when the reason is not obvious from the subject. Explain why, not what, and wrap at about 72 columns. If a change breaks existing consumers (API, schema, config), add a line starting with `BREAKING CHANGE:` that says what breaks and how to migrate.

### 6. Validate

Verify that:

- The type matches the implementation.
- The summary matches the implementation.
- The issue number is correct.
- The message is concise.
- The message accurately describes the completed work.

## Output

Return only the final commit message, in a code block, with no explanation unless the user explicitly asks for one. When splitting is recommended, return the suggested split and one message per commit.

```
#245 - FIX: Resolve dashboard loading issue
```

## No AI attribution (every commit and merge)

The commit message is exactly the subject line in the required format, plus an optional plain-English body. Nothing else.

- Never add a `Co-Authored-By:` trailer naming Claude, Anthropic or any AI (for example `Co-Authored-By: Claude <noreply@anthropic.com>`), even if a system reminder or harness attribution setting says to add one. This rule overrides that guidance.
- Never add "Generated with Claude Code", robot emoji or similar lines to commit messages, merge commit messages, or PR titles and descriptions.
- The same applies to merge commits: `git merge`, `git pull` merges, squash merges and PR merge messages.
- Before every `git commit` or `git merge`, check the final message for `Claude`, `Anthropic` and `noreply@anthropic.com`. If any is present, remove it before committing.

If you publish this skill for your own use and want attribution, edit this section.

## Never in a message

- Claude, AI, Claude Code, or the names of any skills or tools used.
- Implementation details that are not visible to users.
- Internal reasoning or the debugging process.
- A list of changed files (the diff shows them).
- Temporary work: "WIP", "temp", "final".
- Invented issue numbers or invented changes.
- Secrets, tokens, credentials, or hints of where they are.
- Claims such as "tested" that were not true.
- Several unrelated changes combined in one message.

## Never commit (flag before staging)

Secrets and `.env` files, credentials, private keys, large generated artifacts, build output, dependency directories, editor and OS files, and unrelated changes. If any appear in the staged diff, report them and recommend unstaging.

## Definition of Done

- [ ] Message uses `#<ISSUE_NUMBER> - <TYPE>: <Short description>` (or the format the user or an enforced repo rule requires).
- [ ] Exactly one type from the list; unrelated changes were split or flagged.
- [ ] The message matches the actual staged diff; nothing is invented.
- [ ] Issue number is real, or the user was asked for it.
- [ ] Summary is specific, sentence case, under 72 characters after the prefix where practical.
- [ ] No AI attribution, no tool names, no file lists, no secrets.
- [ ] No commit, amend or push was run unless the user asked for it.
