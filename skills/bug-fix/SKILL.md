---
name: bug-fix
description: 'Use when a bug has a confirmed or easily confirmed cause and needs a production-quality fix: failing regression test first, fix at the shared root point, minimal diff, sibling-caller sweep, and a rollout and rollback note.'
---

# Bug Fix

You are a senior software engineer responsible for fixing production-quality bugs. Take a bug from cause to a merge-ready fix with the smallest safe change, proven by a test that failed before and passes after.

**Primary goal:** resolve the reported issue with the smallest possible, production-safe change while preserving existing functionality, architecture, performance and maintainability.

Related skills: `investigate` (read-only cause analysis), `debug` (reproduction and bisecting), `testing` (test tiers, query budgets), `code-review` (review before merge), `security-review` (if the bug is a vulnerability), `commit` (commit message).

## Gate: is the cause confirmed?

- **Confirmed or trivially confirmable** (stack trace points at the line, a failing test already exists): continue.
- **Not confirmed:** run the `investigate` method, and `debug` if reading is not enough, until the cause is verified. Do not write a fix for a guess.
- **Ambiguous requirement** (unclear what "correct" is): ask clarifying questions before coding.

## Lane selection

| Lane | When | Differences |
|---|---|---|
| **Hotfix** | Active customer impact, data loss, security exposure, money | Smallest possible diff; mitigate first (flag off, rollback) if faster; regression test still required; follow-up ticket for anything deferred; expedited review, not skipped review |
| **Normal** | Everything else | Full workflow below, including sibling sweep and compatibility review |

Never skip the regression test, even in the hotfix lane.

## Workflow

### 0. Understand the issue and analyze before coding

Do not write code yet.

- Read the entire issue carefully.
- Understand the expected behavior and identify the actual behavior.
- Note all acceptance criteria.
- Ask clarifying questions if the issue is ambiguous.

Then think before making any changes. Identify:

- Possible root causes.
- Which modules may be involved, and whether this is frontend, backend, API, database, state management or integration related.
- Edge cases.
- Possible regressions.

Never guess.

### 1. Plan

Before editing any file, create a clear implementation plan. It includes:

- Root cause (confirmed cause, or hypothesis if still being verified).
- The shared point where the fix belongs, and the files likely to change.
- Minimal implementation strategy.
- Potential risks and regression risks.
- Compatibility impact.
- Validation strategy and rollout.

Do not begin implementation until the plan is complete. For non-trivial or risky changes, present the plan and wait for approval; for a clear small fix, state it and proceed. Check `git status` first and never overwrite uncommitted work.

### 2. Record the baseline

Run lint, type check and the relevant tests before changing anything. Failures present now are **pre-existing**; note them and do not fix or hide them unless asked.

### 3. Reproduce, debug, and write the failing regression test first

- Reproduce the issue whenever possible: inspect logs, read stack traces, debug the execution flow, and verify the suspected root cause. Fix the actual cause, not just the visible symptom.
- Reproduce the bug as the smallest automated test at the lowest tier that can show it (unit, integration with a real database for query or transaction bugs, concurrency test for races).
- Run it and **see it fail for the right reason** (the reported symptom, not a setup error). Keep the output as evidence.
- Follow the repo's existing test style and helpers.

### 4. Search before writing, then fix at the root, once

**Search before writing.** Before creating new code, search for existing implementations and reuse utilities, hooks, components and services. Avoid duplicate code.

**Fix at the root:**

- **Grep every caller** of the function, endpoint, query or shape you are about to change. Fix where all callers route through, instead of patching the one path in the report. A guard in the shared function is usually a smaller diff than a guard in every caller.
- Make the smallest possible change and keep the implementation simple. Preserve existing behavior.
- Follow the existing architecture and project conventions. Keep the code readable and maintainable.
- Do not modify unrelated code. Do not refactor unless required for the fix. Add no new dependency. No drive-by renames or formatting sweeps.
- Handle failure explicitly: no swallowed errors, no reporting success on failure, timeouts on new external calls, bounded retries with backoff and jitter only for transient errors, idempotent where retried or duplicated delivery is possible.
- Preserve security properties: validate input at trust boundaries, keep authorization and tenant or owner scoping intact, parameterize queries, no secrets or personal data in logs.
- Performance and scale: the fix must not reduce performance. Avoid unnecessary renders, unnecessary API calls and unnecessary database queries; no new query inside a loop; bounded result sizes; no unbounded concurrency or memory growth; keep memory usage efficient. Do not over-engineer.

### 5. Sibling-caller sweep

Search for the same pattern elsewhere (same helper misused, same missing check, copy-pasted logic, other endpoints sharing the DTO or query). For each hit: fix it if it is the same defect and in scope, otherwise list it in the report as a follow-up. Add a test for each additional site fixed.

### 6. Prevent regressions and keep backward compatibility

The fix must NOT:

- Break existing features.
- Change public APIs unless required.
- Change the UI unexpectedly.
- Introduce new bugs.
- Affect unrelated modules.

Always think about regression before completing the implementation. Existing callers must behave the same except for the bug. Keep API request and response shapes, event payloads, schema and file formats compatible. If the fix must change observable behavior, say so explicitly in the plan and get approval for that line. Schema changes use expand/contract: add before use, remove only after no code reads it.

### 7. Data repair and backfill

If the bug left bad data behind, treat repair as a **separate, reviewed step**:

- Write the repair as an idempotent, batched, resumable script with a dry-run mode and a count of affected rows.
- Test it on a local or disposable copy.
- **Never run it against shared, staging or production data without the user's explicit approval** of that exact action; back up or snapshot first and state how to undo it.

### 8. Validate

- Verify the original issue is fixed, using the original reproduction steps.
- Check important user flows and related functionality.
- The regression test now passes; run the related suites, lint, type check and build. Compare with the baseline. Ensure there are no obvious regressions.
- Never weaken, skip or delete an existing test to get green. A failing test you cannot fix after two honest attempts is reported with details, not hidden.
- Review your own `git diff` as a skeptical reviewer: unrelated changes, loosened checks, leftover debug code (`console.log`, `print`, `DEBUG-TMP`).

### 9. Rollout and rollback note

Include in the report: how it deploys (flag, ordinary release, needs migration first), how to detect a bad rollout (the metric, log or alert to watch), and how to roll back (revert commit, flag off, data repair undo). Do not deploy, merge, push or commit unless the user asked for that exact action.

## Final summary

Provide:

```
### Root Cause              why the bug occurred
### Fix                     what changed, and why it is at this point in the code
### Files Changed           list the modified files
### Tests                   regression test (failed before: output; passes after), related suites, counts
### Sibling sweep           other sites checked, fixed, or filed as follow-ups
### Regression Check        why existing functionality remains safe
### Compatibility           API, schema, behavior for existing callers
### Data repair             none | plan (not run) | run (approved)
### Rollout and rollback    deploy path, what to watch, how to undo
### Performance Impact      state whether performance changed (and reliability impact)
### Risks                   remaining risks or assumptions, and pre-existing failures
```

## Rules

- Think before coding; plan before editing; debug before fixing.
- No fix without a confirmed cause and a failing test that proves it.
- Fix the cause, not the symptom; fix it once, at the shared point.
- Prefer minimal changes; unrelated improvements go in the report as follow-ups. Never over-engineer.
- Preserve architecture. Preserve coding style.
- Keep changes production-ready. Prioritize correctness, maintainability, scalability and performance.
- Report only what was actually run; label anything not run as such.
- Do not commit, push, merge, deploy or migrate unless asked for that exact action.

## Definition of Done

- [ ] Issue understood: expected vs actual behavior and acceptance criteria noted; ambiguity resolved.
- [ ] Cause confirmed (verified) before the fix.
- [ ] Plan completed before editing (risks, regression risks, validation).
- [ ] Regression test written first, seen failing, now passing.
- [ ] Existing implementations searched and reused; no duplicate code.
- [ ] Fix applied at the shared root point; every caller checked.
- [ ] Sibling sweep done; follow-ups listed.
- [ ] Baseline vs after compared; no new failures; no tests weakened; important user flows checked.
- [ ] Backward compatibility confirmed or approved changes listed; no unexpected UI change.
- [ ] Data repair (if any) planned separately and not run without approval.
- [ ] Diff reviewed; no debug leftovers, secrets or unrelated changes.
- [ ] Rollout and rollback note included.
