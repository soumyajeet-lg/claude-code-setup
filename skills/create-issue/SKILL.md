---
name: create-issue
description: 'Use when asked to create, raise, log, or file an issue or ticket ("create an issue", "raise a ticket", "log this bug", "open a GitHub issue", "file this", "make a ticket for this") for a bug, enhancement, feature, or architecture change, or after a bugfix or investigation that should be tracked, even if the user does not say "issue". Picks the correct repository, searches for duplicates first, and writes a self-explanatory issue.'
---

# Create Issue

Turn what was found or fixed in this session into an issue that a teammate, QA, or non-technical stakeholder can act on without asking follow-up questions.

GitHub via the `gh` CLI is the primary path below. For another tracker (GitLab `glab`, Jira, Linear, Azure DevOps), keep the same steps and swap the commands; use its API or CLI, and fall back to giving the user the finished title and body to paste.

The final output is always: **issue number + URL**, plus one line saying whether it was newly created, an existing duplicate, or linked to related issues.

## Prerequisites and safety

- `gh auth status` must succeed. If not, stop and tell the user to run `gh auth login`.
- Creating an issue publishes content to an external system. If the user asked only to draft or preview, show the title and body and wait for approval before creating.
- **Redact** before writing: tokens, passwords, connection strings, `.env` values, private keys, real customer data or PII, internal hostnames and IPs. Use placeholders such as `<ACCESS_TOKEN>`, `<BASE_URL>`, `<REDACTED>`. Describe data conditions ("a user with no linked profile"), never paste real records or unsanitized logs.
- **Security-sensitive findings** (exploitable vulnerability, exposed credential, data leak): do not post exploit details, payloads, or affected-endpoint specifics in a public repository or a broadly visible tracker. Recommend a private channel instead (GitHub private security advisory, a private tracker, or the security contact), and offer to create only a neutral issue ("Security review needed for <area>") with no detail. If a credential was exposed, say it must be rotated.

## Workflow

Follow in order. Do not skip the duplicate search.

### 1. Collect context

Gather what is known before asking the user anything:

1. The conversation: problem, findings, root cause, fix.
2. Code state (use the repo's default branch name; try `master` or `develop` if `main` does not exist):
   ```bash
   git rev-parse --abbrev-ref HEAD
   git status --short
   git diff --stat <default-branch>...HEAD
   git log --oneline <default-branch>..HEAD
   ```
3. Decide the **implementation status**, which changes how the issue reads:
   - `Fixed on branch` - code written; the issue documents it and links the branch, commit, or PR.
   - `Fix proposed` - change described, not implemented; the issue is a work item.
   - `Needs investigation` - root cause unknown.

### 2. Pick the target repository

```bash
git remote get-url origin
gh repo list <owner> --limit 100 --json name,description
```

- The owner (the org or user) is the owner shown in `origin`, for example `<owner>`. `gh repo list <owner>` shows all repos of that owner.
- Match the issue to a repo by: which files changed, which service owns the broken behavior (frontend vs backend vs another service), and the repo descriptions.
- If the bug is **visible in the frontend but caused by the backend**, file it in the **backend** repo and mention the frontend screen in the reproduction steps. The same rule applies to any symptom visible in one layer but caused by another: file it where the cause lives.
- If it spans multiple repos, create the issue in the repo where the main fix lives and list the other repos under "Affected repositories".
- If the target repo is genuinely ambiguous, **ask the user** and list the candidate repos. Do not guess.

### 3. Search for duplicates and related issues

Run at least 3 searches with different keyword sets (feature name, endpoint or route, error message, model or table name, symptom in plain words). Include closed issues.

```bash
gh issue list --repo <owner>/<repo> --state all --limit 30 --search "<keywords>" --json number,title,state,url,labels
gh issue view <number> --repo <owner>/<repo> --json title,body,state,comments,url
```

| Result | Meaning | Action |
|---|---|---|
| Exact duplicate | Same root cause and same symptom | Create nothing. If it is closed but the bug is back, tell the user and ask whether to reopen or file a regression issue. Otherwise return its number and URL and stop. |
| Related | Same module, overlapping symptom, partial fix, cause or effect | Create the new issue and list it under "Related issues" with one line on how it relates. |
| Unrelated | Only shares keywords | Ignore. |

If unsure whether something is an exact duplicate, show the user the candidate (number, title, one-line summary) and ask.

### 4. Classify type, severity, priority

- **Bug** - supposed to work, does not.
- **Enhancement** - improves existing behavior (performance, UX, validation, refactor).
- **Feature** - new capability.
- **Architecture** - large structural change: new service, cross-module schema redesign, auth, deployment, or data-flow change, technology migration.

HLD / LLD / architecture sections are included **only** for **Feature** and **Architecture**. Never for Bug or Enhancement.

**Severity** (impact if it happens) and **priority** (when to fix) are different:

| Severity | Meaning |
|---|---|
| Critical | Data loss or corruption, security exposure, outage, or a core flow blocked for many users with no workaround |
| High | Major feature broken, or a workaround is painful |
| Medium | Feature degraded, workaround exists |
| Low | Cosmetic or minor |

State severity from evidence (who is affected, how many, is there a workaround). Suggest a priority only as a recommendation, and let the team set it.

### 5. Gather reproduction details from the code

Do not invent paths, routes, or fields. Look them up.

- **User-interface (frontend) issues:** find the exact navigation path.
  - Search the router files (`app/` or `pages/` directories, `routes.tsx`, `router.ts`, `App.tsx`, sidebar or menu config) to find the route and the menu labels a user clicks.
  - Write it as clicks a human follows, for example `Login as <role> → Sidebar: Orders → Click an order row → "History" tab → Click "Add note"`.
  - Note the required role or permission and any data that must exist first.
- **Service or API (backend) issues:** find the exact trigger.
  - Locate the handler (for example `@Controller` and `@Get`/`@Post` in NestJS) to get the method and the full path, including any global prefix and version (for NestJS check `main.ts` for `setGlobalPrefix` and versioning).
  - Note the auth requirement (guards, roles), the required headers, and a minimal request body that triggers the bug (take it from the DTO/schema).
  - State how it is triggered: Postman/curl directly, a specific frontend action, a cron job, a queue consumer, or a webhook.
  - Give a ready-to-run `curl` with placeholders for host and token.
  - If the bug depends on DB state, describe the data condition (for example "a user with no linked profile"). Never paste real records.
- **Library, CLI, or batch issues:** exact command, input, and version.
- **Environment:** local, dev, staging, or production, plus the branch or commit and relevant versions.
- Mark anything you could not reproduce as such. Use labels `verified` (reproduced or measured), `inferred` (from reading code), `assumed` (unconfirmed) for the root cause and impact.

### 6. Write the title

A non-technical person should understand it from the title alone.

- Format: `[Type] <what is wrong or needed> <where>`, 50-90 characters, one line.
- Describe the user-visible effect, not the code cause. No class names, function names, file paths, or stack-trace text.

Good:
- `[Bug] Lead follow-up list is empty after changing the lead source`
- `[Bug] Employee onboarding form fails to save when phone number has spaces`
- `[Bug] Order history is empty after changing the delivery address`
- `[Feature] Let recruiters filter candidates by years of experience`
- `[Feature] Let admins export the audit log as CSV`
- `[Architecture] Move notification sending to a background queue`

Bad:
- `Fix null pointer in FollowUpService.findAll` (code cause, not effect)
- `Bug in leads` (too vague)
- `Update DTO validation for onboarding endpoint and also fix mapping` (technical, run-on)

### 7. Write the body

Read [references/templates.md](references/templates.md) and use the template for the type.

- Lead with a 2-3 sentence plain-language Summary.
- Steps are concrete and numbered; someone new to the project can follow them.
- Acceptance criteria are a testable checklist: each item is observable and yes/no.
- Cite code as `path/to/file.ext:line` where useful, and link relevant commits, branches, and PRs (`#123`, short SHAs, full URLs).
- Delete template sections with nothing meaningful in them instead of writing "N/A". Keep "Related issues" with "None found" so it is clear the search was done.
- Mermaid diagrams are fine in HLD sections (GitHub renders them).

Write the body to a temp file to avoid shell-quoting problems, and delete it afterward:

```bash
body=$(mktemp)
cat > "$body" << 'EOF'
...body...
EOF
```

### 8. Labels and assignment

```bash
gh label list --repo <owner>/<repo> --limit 100
```

- Use only labels that already exist: the type label (`bug`, `enhancement`, `feature`, and so on) plus any matching area or priority labels. Do not create new labels unless the user asks.
- Assign only if the user asked (`--assignee @me` for themselves).

### 9. Definition of ready, then create

Check before creating:

- [ ] Title is plain language, describes the effect, and has no code identifiers
- [ ] Correct repository; cross-repo impact listed if any
- [ ] Duplicate search done (at least 3 searches, open and closed)
- [ ] Reproduction steps are exact: navigation clicks for frontend, method + path + curl for backend, placeholders only
- [ ] Expected vs actual behavior both stated
- [ ] Root cause and fix described at the level known, with evidence labels, or "needs investigation"
- [ ] Severity stated with its reason
- [ ] Acceptance criteria are testable; test/verification steps included, including regression checks
- [ ] HLD/LLD only if Feature or Architecture
- [ ] No secrets, tokens, real customer data, internal hostnames, or exploit details in a public repo

If the user asks to **preview first**, show the title and body and wait for approval before running `gh issue create`.

```bash
gh issue create --repo <owner>/<repo> \
  --title "<title>" \
  --body-file "$body" \
  --label "<label1>,<label2>"
```

If a fix branch exists and a PR is open, add a comment on the PR linking the issue, or tell the user to add `Fixes #<number>` to the PR description. Do not edit the PR unless asked.

### 10. Report back

Reply with only:

```
Created: #<number> — <title>
<url>
Repo: <owner>/<repo> | Type: <type> | Related: #a, #b (or none)
```

For an exact duplicate:

```
Already exists: #<number> — <title> (<state>)
<url>
No new issue created.
```

## Definition of Done

- [ ] Duplicate search was run and its result drove the action.
- [ ] The readiness checklist above passed.
- [ ] The issue exists (or a preview was approved or declined) and the user has the number and URL.
- [ ] No secrets, PII, or public exploit details were published.
- [ ] No labels were created and no one was assigned unless asked.
