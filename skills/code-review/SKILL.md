---
name: code-review
description: 'Use when reviewing a diff, branch, PR, or file before merge, or when asked "review this", "is this production ready", "can we merge", "will this scale", or to check for bugs, regressions, business-logic changes, compatibility breaks, N+1 queries, heavy joins, risky migrations, dead code, security risks, or missing tests.'
---

# Code Review

## Overview

Review like an engineer who will be paged if this breaks: find what is wrong, prove it where possible, and say exactly what must happen before merge. Review only; never change code unless asked.

## Workflow

1. **Review the right thing.** Before reading line by line, check scope and shape:
   - Diff size and focus: one logical change, or several mixed together? A diff too large to review well (rough guide: more than ~400 changed lines, or unrelated concerns mixed) should be flagged and a split proposed (refactor separate from behavior change, migration separate from code that uses it).
   - PR hygiene: a description that states what and why, a linked issue or acceptance criteria, no unrelated formatting churn, no generated or vendored files mixed in, no committed secrets or debug leftovers.
   - Does the change solve the stated problem at the right layer (root cause, shared code path) rather than patching one caller?
2. **Context.** Read the issue and acceptance criteria, the diff, and the surrounding code. Read the repo's CLAUDE.md, contribution guide, README, and neighbouring files to learn its conventions and what "done" means here.
3. **Blast radius.** Grep every caller of each changed function, and every consumer of changed response shapes, events or message schemas, queues, database columns, config keys, and environment variables (in-repo callers and, where visible, external ones). List them.
4. **Review** each relevant area in [references/checklists.md](references/checklists.md). Priority order when time is short: correctness, security, data integrity, compatibility, performance, reliability, scalability, maintainability, style.
5. **Measure where you can.** Run the existing tests, linters, and type checks for the touched area. If a disposable test database exists, count queries and run `EXPLAIN` on new queries. Do not run anything that writes to a shared or production environment. Label every finding `verified` or `inferred`.
6. **Report** with the template below. Every section is filled; "none found" is valid, a missing section is not.

## Review areas (details in references/checklists.md)

1. Correctness
2. Error-handling taxonomy (caller error, transient, permanent, programmer error, partial failure)
3. Business logic and API/contract compatibility (versioning, external consumers, event schemas)
4. Concurrency, idempotency, data integrity
5. Data access and scale (N+1, over-fetching, unbounded reads, indexes, backpressure, caching)
6. Reliability and resource management (timeouts, bounded retries with backoff and jitter, cleanup, graceful shutdown)
7. Observability of the new path (structured logs, metrics, alerts, no secrets or personal data in logs)
8. Rollout safety (config, feature flags, expand/contract migrations, lock risk on large tables, rollback)
9. Dependencies (necessity, license, maintenance, size, install scripts, lockfile)
10. Frontend (performance, states, accessibility, internationalization)
11. Maintainability (conventions, reuse, dead code)
12. Test quality (would the test fail if the code broke?)

Security: do a quick pass for authentication, authorization and ownership checks, tenant scoping, input validation, parameterized queries, and sensitive data in responses and logs. For anything beyond a quick pass, **REQUIRED SUB-SKILL:** use `security-review`.

## Severity rubric

Severity is about real impact and likelihood in production, not about how much the reviewer dislikes the code.

| Severity | Definition | Merge effect |
|---|---|---|
| **Critical** | Data loss or corruption, security vulnerability, outage or crash on a main path, money or permission errors, irreversible or unsafe migration, breaking change to a live contract with no migration plan | Blocks merge |
| **Medium** (also called Major) | Incorrect behavior in a realistic case, regression for existing callers, N+1 or unbounded query on a hot path, missing timeout or retry bound on a critical dependency, missing test for risky logic, no rollback path | Should be fixed before merge; may be accepted by the owner with a tracked follow-up |
| **Minor** | Edge-case bug with low likelihood, weak error message, missing log or metric, avoidable duplication, small maintainability problem, dead or redundant code | Fix or track; does not block |
| **Nit** | Naming, formatting, preference | Optional; skip formatting nits unless asked, and never mix into higher sections |

## How to word a finding

Every finding has four parts, in this order:

1. **Location:** `path/to/file:line`.
2. **Impact:** what goes wrong in production, for whom, under what condition. Not "this is bad".
3. **Evidence label:** `verified` (a command, test, query count, or `EXPLAIN` you ran showed it) or `inferred` (found by reading, however certain). If you assumed something you could not check, say `assumed` and state the assumption.
4. **Fix:** a concrete change, or the options with a recommendation. "Consider validating input" is not a finding.

Performance claims need a measurement or a stated reason (query count, row count, complexity), not adjectives. Do not report speculation as a confirmed defect.

## Report template

```
### Summary - what changed, overall verdict in one line
### Scope and PR hygiene - size, focus, split suggested?, description and linked issue present?
### Strengths - what is done well and should be kept
### Blast radius - callers and consumers checked (and ones that could not be checked)
### Critical issues - must fix before merge (file:line, why, fix, verified|inferred)
### Medium issues - same fields (also called Major)
### Minor / cleanup - incl. dead or redundant code (nits only if asked)
### Business-logic & regression risk - behavior that changes for existing callers, including API and contract compatibility
### Rollout and operations - config, flags, migration safety, rollback, observability, alerts
### Data access & scale
| Path | Queries/request (N=1 → N=1000) | Rows/fields fetched | Index used? | Paginated? | Verdict |
### Security - quick-pass result, or "see security-review report"
### Tests required before merge - named test cases per tier (unit, concurrency, query budget, security,
    load/stress if hot path); say which tiers from the testing skill this change needs, which exist, which are missing
### What I verified vs inferred - commands run and their output
### What I did not review - files, areas, or concerns skipped and why (for example generated code, infra, unfamiliar module)
### Merge recommendation - ✅ Ready | ⚠️ Minor changes | ❌ Major changes

## Plain summary
Verdict: ✅ / ⚠️ / ❌ - one sentence why
| # | Problem (plain words) | Why it happened | What could go wrong | How to fix | Severity |
|---|---|---|---|---|---|
```

Plain summary rows: most severe first, everyday words (explain any technical term in brackets), at most 10 rows (point to the details for the rest).

## Rules

- Never approve with an open Critical issue.
- Correctness, data integrity, and security outrank style. Skip formatting nits unless asked.
- A hot path (high traffic, money, authentication) with query or caching changes gets a load/stress test listed under "Tests required before merge" (see the testing skill's load-testing reference).
- `verified` means a command, test, query count, or `EXPLAIN` you ran showed it. Anything found by reading code, however certain, is `inferred`.
- Every issue gives location, why it matters in production, and a concrete fix.
- A test that cannot fail is not coverage: apply the "would it fail if the code broke?" check from the checklist.
- Do not modify code, run write-capable commands, touch shared or production environments, commit, or push as part of a review unless the user asked for that exact action.
- Do not echo secrets found during review; report their location and recommend rotation.

## Definition of Done

- [ ] Scope and PR hygiene assessed; a split proposed if the change is too large or mixed
- [ ] Blast radius listed, including external consumers where visible
- [ ] Every relevant checklist area reviewed, or listed under "What I did not review"
- [ ] Existing tests, lint, and type checks run for the touched area; results quoted
- [ ] Every finding has location, impact, evidence label, and fix
- [ ] Severity assigned with the rubric; no open Critical on an approval
- [ ] Data-access table filled for every query-touching path
- [ ] Rollout, rollback, and observability addressed
- [ ] Plain summary included
