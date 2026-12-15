---
name: debug
description: 'Use when a failure must be reproduced and its cause pinned down by experiment: failing tests, flaky or intermittent behavior, races, regressions between versions, production incidents, or when reading code alone has not found the cause.'
---

# Debug

Hypothesis-driven debugging: reproduce, minimize, hypothesize, test, confirm. The goal is the **exact, confirmed root cause and a proposed fix**, not a patch. Do not guess. Do not implement fixes until the root cause is confirmed, and never modify production code without explicit user approval.

Related skills: `investigate` (read-only analysis, use first when reading may be enough), `bug-fix` (implements the approved fix), `testing` (regression and load tests), `security-review` (when the cause is exploitable).

Full tactics live in [references/debugging-method.md](references/debugging-method.md): production-incident mode, flaky and race conditions, performance regressions, and evidence checklists per layer. Read it when the case is not a plain deterministic bug.

## Core principles

- Evidence before assumptions.
- Reproduce before fixing.
- Understand before changing.
- Think step by step and debug systematically.
- Verify every assumption.
- Prefer minimal changes.
- Respect the existing architecture.
- Preserve existing functionality.

## Evidence labels

Tag claims **verified** (you ran or observed it), **inferred** (read only) or **assumed** (unchecked). A cause is confirmed only when verified.

## Safety first

- Is this a live incident (users affected now)? If yes, follow "Production incident mode" in the reference: mitigate first (rollback, flag off, scale), capture evidence before restarting anything, then find the cause.
- Reproduce on a local or disposable environment. Never run write-capable experiments against shared, staging or production systems without explicit approval.
- Check the working tree (`git status`) and do not overwrite uncommitted work. Do experiments on a scratch branch or with changes you can fully revert.
- Do not print or store secrets and personal data while collecting evidence.

## Workflow

### 1. Understand the issue

Begin by reading the provided issue. It may be a GitHub issue, Jira ticket, Azure DevOps work item, issue URL, bug description, user report, stack trace, error message or console output.

Write down: expected behavior, actual behavior, acceptance criteria, reproduction steps (if provided), exact error text, versions, environment, frequency (always, sometimes, once), first-seen time, and the last known good state. If information is missing, identify what is missing before continuing, and ask for what changes the approach.

Do not write code.

### 2. Analyze before debugging

Think through possible causes. Identify the impact on: frontend, backend, API, database, authentication, authorization, state management, infrastructure and third-party integrations. List the most likely causes and rank them by probability.

### 3. Create a debug plan

Before touching any code, provide:

```
### Debug Strategy
### Possible Root Causes
### Files to Inspect
### Components/Services Involved
### APIs to Trace
### Database Tables (if applicable)
### Logs to Inspect
### Validation Plan
```

Do not modify code yet. For a trivial, obvious failure the plan can be a few lines, but every heading is answered or marked not applicable.

### 4. Search the codebase

Search for related components, services, controllers, hooks, utilities, middleware, existing implementations, similar issues, recent commits, feature flags and configuration. Reuse existing project knowledge; do not duplicate functionality.

### 5. Reproduce the issue

- Reproduce locally and verify the issue exists. Get a reliable reproduction: a command, test, request or UI sequence that fails on demand. Document the exact steps and confirm expected vs actual behavior.
- If it is intermittent, measure the failure rate (run N times) and use the tactics in the reference. A fix without a reproduction is a guess.
- If you cannot reproduce, explain the possible reasons: list what differs between the failing and working environment (data, config, versions, load, timing) and test those differences one at a time. Do not guess.

### 6. Minimize

Shrink the reproduction until removing anything makes it pass: fewer inputs, smaller dataset, fewer services, fewer lines. The minimal case usually points at the cause and becomes the regression test.

### 7. Collect evidence

Inspect all relevant evidence (detailed checklists in the reference):

- **Frontend:** browser console, framework DevTools (React, Vue, Angular), network requests, component state, rendering behavior, event handlers.
- **Backend:** logs, exceptions, controllers, services, middleware, validation, authentication, authorization.
- **API:** request payload, response payload, headers, status codes, timing.
- **Database:** queries, transactions, constraints, indexes.
- **Infrastructure:** environment variables, queue jobs, cron jobs, cache, storage, external services.

### 8. Trace the execution flow and localize

Follow the execution step by step. Determine where execution starts, where the incorrect behavior begins, which function first returns incorrect data, and which dependency introduces the failure. Never skip steps; never assume. Narrow where the bug lives before theorizing:

- **Regression across versions:** `git bisect run <repro-command>` over the commit range.
- **Input or config:** binary-search the input, flag set or config diff.
- **Code path:** follow the data from the entry point and find the first place where actual state diverges from expected.
- **Time:** correlate first failure with deploys, config changes, traffic shifts, certificate or token expiry, cron schedules.

### 9. Narrow down the root cause

Eliminate possibilities one by one. Consider: race conditions, async issues, timing issues, state synchronization, missing validation, incorrect API responses, database inconsistencies, dependency updates, environment differences, configuration mistakes.

List 2-5 competing hypotheses. For each, write a **falsifiable prediction**: "if X is the cause, then Y will happen when I do Z". Test the cheapest, most likely first. Change one variable at a time. Record what each experiment ruled out. Discard hypotheses the evidence kills; do not bend evidence to fit one. Only identify a root cause when supported by evidence.

### 10. Instrument temporarily

Add the minimum logging, assertions, breakpoints or tracing needed. Mark every temporary line with a unique tag, for example `DEBUG-TMP-<id>`, so removal can be verified. Prefer a debugger, structured logs with correlation ids, or tracing over `print` scatter. Never log secrets or personal data.

### 11. Confirm the cause

The cause is confirmed when you can (a) explain the full causal chain from trigger to symptom, (b) toggle the symptom on and off by changing only that cause, and (c) explain why it did not fail before or elsewhere.

### 12. Clean up (required)

Remove all temporary instrumentation (no leftover `console.log`, debug prints or temporary debugging comments), then verify:

```bash
git diff | grep -n "DEBUG-TMP"      # must print nothing
git status --short                   # only intended files remain
```

Keep the minimal reproduction as the seed of the regression test (see `bug-fix`).

### 13. Root cause summary and approval

Present:

```
### Confirmed Root Cause     with the causal chain
### Evidence                 each item verified | inferred | assumed
### Files Likely Involved
### Estimated Complexity
### Regression Risk
### Performance Impact
### Recommended Minimal Fix  strategy, compatibility, rollout and rollback
```

Also include the reproduction (command or steps, failure rate), the hypotheses eliminated and how, impact (scope, severity, data damage, sibling code with the same pattern), and open questions.

Before making any code changes, always ask:

"I've identified the root cause and prepared a minimal implementation plan.

Would you like me to proceed with the fix?"

Wait for explicit approval. Never modify production code before approval. (If the user approves, `bug-fix` is the recommended way to implement it.)

### 14. If approved

Implement only the agreed solution:

- Minimal changes only.
- Preserve architecture.
- Preserve coding style.
- Preserve API contracts.
- Preserve UI behavior unless required.
- Preserve backward compatibility.
- Avoid unnecessary refactoring.
- Reuse existing utilities and components.

### 15. Validation

After implementation:

- Verify the issue is resolved and the acceptance criteria are met.
- Verify related functionality and check edge cases.
- Run lint if available and run tests if available.
- Ensure no regressions.

## Final report

Always provide:

```
## Investigation Summary
## Root Cause
## Evidence
## Reproduction Steps
## Debugging Process        experiments run, what each ruled out
## Files Inspected
## Recommended Fix
## Risks
## Validation Results
## Cleanup                  instrumentation removed (grep result), working tree state
```

## Negative rules

Never:

- Guess the root cause.
- Skip reproduction when it is possible.
- Modify production code without approval.
- Change unrelated files.
- Leave debugging code in production, including `console.log` statements and temporary debugging comments.
- Ignore logs, stack traces or browser network requests.
- Ignore performance, security or scalability implications.
- Ignore project conventions.
- Add sleeps, retries or skips to "fix" a flaky test; find the cause.
- Silence an error to make a symptom disappear.
- Let temporary instrumentation reach a commit.

## Engineering standards

Always:

- Think systematically and follow the evidence.
- Verify every assumption and explain your reasoning.
- Change one variable per experiment and keep a log of experiments and results.
- Keep debugging minimally invasive.
- Respect the existing architecture.
- Prefer the smallest safe solution.
- Deliver production-ready recommendations.

## Definition of Done

- [ ] Reliable reproduction recorded (or the inability to reproduce, with what was tried).
- [ ] Reproduction minimized.
- [ ] Competing hypotheses tested; the rest eliminated with evidence.
- [ ] Root cause confirmed by toggling it, with the full causal chain.
- [ ] Temporary instrumentation removed and verified by grep and `git status`.
- [ ] Report delivered with impact, fix proposal, rollout and rollback.
- [ ] The exact approval question asked; no production code changed before approval.
- [ ] If approved and implemented: validation run and reported.
