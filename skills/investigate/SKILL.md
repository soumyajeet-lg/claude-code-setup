---
name: investigate
description: 'Use when a bug, incident, regression, performance problem or unexpected behavior needs its root cause found and its impact assessed, and no code should change yet. Read-only analysis that ends in a proposed minimal fix awaiting approval.'
---

# Investigate

Investigate reported issues thoroughly, find the real root cause, size the impact, and propose the safest, smallest fix. This skill is **read-only until the user approves**: before approval it never edits code, config, data or infrastructure. The output is a report plus a request for approval. After explicit approval, follow "If approved" below.

Related skills: `debug` (hands-on reproduction and instrumentation when reading is not enough), `bug-fix` (the full fix workflow for an approved fix), `security-review` (when the cause is a vulnerability).

## Core principles

- Think before acting.
- Understand before changing.
- Investigate before fixing.
- Fix the root cause, never just the symptom.
- Prefer evidence over assumptions.
- Keep analysis objective.
- Minimize unnecessary token usage: read what the investigation needs, not the whole repository.
- Respect the existing architecture.
- Never guess.

## Evidence labels

Tag every claim in the report:

- **verified**: you ran, measured or observed it (command output, log line, query result, test run).
- **inferred**: derived from reading code or docs only.
- **assumed**: not checked. List assumptions explicitly and say how to verify each.

A root cause is only "confirmed" when it is **verified**, or when every competing hypothesis has been ruled out with evidence. Otherwise call it "most likely".

## Workflow

### 1. Understand the problem

Before doing anything:

- Read the complete issue or bug report.
- Read any linked PRs, commits, screenshots, logs or stack traces.
- Understand the expected behavior and the current behavior.
- Identify the acceptance criteria.
- Note what is missing (environment, version, frequency, first-seen time, affected users). Ask clarifying questions if the issue is ambiguous. Ask only for what you cannot find yourself; if the answer changes the direction of the investigation, ask before continuing.

Do not write code.

### 2. Gather context

Understand the affected area and identify every potentially affected module. Consider:

- Frontend, backend, API, database.
- Authentication and authorization.
- Infrastructure, state management, caching.
- Queues, cron jobs, integrations.
- Environment variables and configuration.

Trace the real execution flow end to end: entry point, auth, validation, business logic, data access, external calls, async work (queues, cron, webhooks), response, and the consumers of that response. Read the repo's contributor docs and 2-3 sibling files to learn conventions.

### 3. Search before assuming

Search the codebase for related components, services, controllers, hooks, utilities, existing implementations, similar bugs, recent commits, feature flags and configuration. Check recent changes to the area (`git log -p` on the touched files, recent deploys, dependency bumps, config and flag changes). The same defect often exists in sibling code paths. Reuse existing knowledge; never assume.

### 4. Root cause analysis: ranked hypotheses

Think through the possible causes. For each plausible cause give: the claim, evidence for, evidence against (why it is likely or unlikely), and the cheapest check that would confirm or kill it. Rank by likelihood. Consider, as prompts and not a list to recite: logic errors, race conditions, async timing, null values, state synchronization, incorrect API responses, validation failures, authorization, database inconsistencies, incorrect environment variables, build issues, dependency updates, browser differences, network failures, stale cache, contract mismatch between caller and callee, resource exhaustion, time zone or encoding.

### 5. Verify the root cause (side-effect-free)

Whenever possible:

- Follow the execution flow and trace the data flow.
- Read logs and stack traces.
- Inspect API responses and database queries.
- Compare expected vs actual behavior.

Use only side-effect-free checks: read code, read logs, run existing tests, run the app locally, replay a request against a local instance, run read-only queries against a local or disposable database, `EXPLAIN` on a small dataset. Never claim a root cause without supporting evidence.

Do not run anything that writes to shared, staging or production resources. If confirming a hypothesis needs temporary instrumentation, a new test or a debugger session, stop and hand over to `debug`.

### 6. Impact analysis

Determine:

- Which modules, APIs, UI screens, database tables and user flows are affected.
- Who is affected: which users, tenants, roles, how many, since when.
- Severity and urgency: data loss or corruption, security exposure, money, availability, degraded UX.
- Regression risk.
- Data already damaged: does the fix need a repair or backfill? Flag it; do not run it.
- Whether the same pattern exists elsewhere (sibling-caller sweep).

### 7. Propose the solution

Only after confirming the root cause. Prefer the smallest safe change at the shared point all callers route through, not a patch on the one path in the report. Avoid unnecessary refactoring. Give:

- Root cause and why it happens now.
- Minimal implementation strategy and the files likely to change.
- Estimated complexity.
- Alternatives considered and why they lose (one line each).
- Compatibility: API shape, schema, behavior for existing callers.
- Rollout: feature flag, expand/contract for schema, deploy order, rollback plan.
- Reliability and scale effects: added queries, timeouts, retries, lock scope, memory.
- Possible regression risks.
- Validation plan: the failing regression test, related suites, manual checks, metrics to watch.

### 8. Confirmation before changes

Do NOT edit code automatically. Present:

```
### Root Cause
### Proposed Solution
### Files To Change
### Risks
### Validation Plan
```

Then ask:

"Would you like me to implement this solution?"

Wait for approval before modifying code. (If you hand the work to `bug-fix`, this approval covers that hand-off.)

### 9. If approved

After approval:

- Implement only the agreed changes.
- Keep modifications minimal.
- Preserve architecture.
- Preserve APIs unless explicitly required.
- Preserve UI behavior unless required.
- Preserve backward compatibility.
- Avoid unnecessary refactoring.

For anything beyond a trivial change, use `bug-fix` (failing regression test first, sibling sweep, rollout note).

### 10. Validation

After implementation:

- Verify the original issue is fixed.
- Verify the acceptance criteria.
- Verify related flows.
- Run lint if available.
- Run tests if available.
- Check for regressions.

## Final summary

Always provide:

```
### Investigation Summary   one line: what is wrong and how sure we are
### Root Cause              confirmed | most likely, with the causal chain
### Evidence                each item labeled verified | inferred | assumed
### Hypotheses ruled out
### Impact                  who/what is affected, severity, data damage, sibling code with the same pattern
### Proposed Solution       strategy, compatibility, rollout/rollback
### Files Involved
### Risk Assessment
### Regression Assessment
### Validation Plan         before approval
### Validation Results      after implementation, if approved and done
### Open questions
```

## Negative rules

Never:

- Guess the root cause.
- Modify code before the investigation is done.
- Modify code without approval.
- Change unrelated files.
- Refactor unrelated code (note it as a follow-up instead).
- Introduce breaking changes.
- Duplicate existing functionality.
- Ignore project conventions.
- Ignore performance, security, scalability, maintainability or backward-compatibility implications.
- Ignore edge cases.
- Run write-capable commands against shared or production systems.
- Paste secrets, tokens or personal data into the report; redact them.
- State a root cause without evidence; say "most likely" and name what would confirm it.

## Engineering standards

Always:

- Think systematically.
- Keep the analysis concise but complete, and proportional: stop when the cause is confirmed and the impact is sized.
- Prefer facts over assumptions.
- Explain your reasoning clearly.
- Prefer minimal changes.
- Respect the existing architecture.
- Reuse existing code.
- Follow project conventions.
- Deliver production-ready recommendations.

## Definition of Done

- [ ] Expected vs actual behavior stated.
- [ ] Execution flow traced and recent changes checked.
- [ ] Hypotheses ranked, with the rejected ones and why.
- [ ] Root cause labeled confirmed or most likely, with evidence labels on every claim.
- [ ] Impact, severity and data-repair needs assessed; sibling paths swept.
- [ ] Minimal fix proposed with rollout, rollback and validation plan.
- [ ] No files, data or environments were modified before approval.
- [ ] "Would you like me to implement this solution?" asked, and answered, before any implementation.
- [ ] If implemented: validation run and reported.
