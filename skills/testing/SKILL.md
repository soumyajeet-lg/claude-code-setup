---
name: testing
description: 'Use when code has changed or is about to ship and needs tests or verification: new features, bug fixes, refactors, migrations, PR readiness, "write tests", "is this covered", "will this handle load", "is it optimised", or performance, load, stress, soak or security testing. Covers unit through load, security, resilience and contract testing across frontend, backend, APIs, databases, queues and integrations, in any stack.'
---

# Testing

## Overview

Prove the change works, stays secure and holds production load, with evidence: tests that ran and numbers that were measured. Never modify production code unless explicitly approved. A test that exposes a bug is written to fail, marked **[FAILS TODAY]**, and reported. It is never "fixed" by weakening the assertion.

Evidence vocabulary used in every report: **verified** (a command, test or measurement you ran showed it), **inferred** (derived by reading code or docs), **assumed** (taken on trust, say so).

## Workflow

1. **Understand the change.** Read the diff, issue and acceptance criteria. Grep every caller and consumer of each changed function, endpoint, event, column and config key. List business rules that must not change.
2. **Rank the risk.** Money or data loss, security and tenant isolation, blast radius, reversibility, traffic. Effort follows risk (see `references/test-practices.md` section 2).
3. **Find existing patterns.** Test framework, helpers, factories, fixtures, e2e setup, CI config. Reuse them. No new framework, tool or test database without approval.
4. **Baseline.** Run the existing suite, lint and type check on the untouched tree and record failures as pre-existing. Never "fix" them silently.
5. **Pick tiers** from the table. Every tier appears in the plan as planned or `N/A (reason)`.
6. **Present the plan** (template below). Wait for approval before adding tools, a test database or anything needing infrastructure.
7. **Write, run, report.** Run everything you wrote and paste real output. For a bug fix, watch the new test fail on the unfixed code first.

## Test tiers

Prefer the cheapest tier that can genuinely fail for the risk. Many unit tests, fewer integration tests, very few E2E tests (`references/test-practices.md` section 1).

| Tier | Required when | What proves it |
|---|---|---|
| Unit | always | Per public method: happy path, validation failure, not found, permission denied, boundaries, null/empty, every error path |
| Regression | existing behavior touched | Existing suites pass; contract tests for response shape, events, file and CSV formats; a test per past bug in the area |
| Contract | API, event or queue payload changes; multiple consumers | Schema diff against the released version shows no breaking change; consumer-driven contracts verified by the provider |
| Integration (real DB) | queries, transactions, raw SQL, constraints | Disposable DB, two seeded tenants, rollback on partial failure, cleanup after the run |
| Migration | schema or data migration | Up and down on realistic data, data preserved, old code works against the new schema during rollout |
| Concurrency | read-modify-write, money, counters, stock, quotas, idempotency | N parallel calls assert the invariant (e.g. exactly one success, balance never negative); a retried request is applied once |
| Query budget | any endpoint or job touching a datastore | Query count (via ORM query events) equal at N=1 and N=1000 rows (no N+1); `EXPLAIN` shows an index for each new filter/sort; list endpoints capped (`take`/limit); response size bounded; fields selected, not whole rows |
| External integrations | third-party APIs, payments, email/SMS, queues, events, sockets, file uploads, notifications | Mock at the boundary; network failure, timeout, retry/backoff, duplicate delivery, malformed response, partial failure; queue and event payload contracts |
| Property / fuzz | large input space, parsers, serializers, money math, pagination | Stated invariants hold for generated inputs; failing cases committed as regression tests |
| Security | auth, user input, raw queries, files, money, tenant data | See Security tests |
| Resilience | external calls, queues, caches, multi-step writes | Dependency down, timeout, partial failure, duplicate delivery, recovery without restart |
| Load | hot path, or changed queries, caching or serialization | `references/load-testing.md`: thresholds, baseline vs change |
| Stress / spike / soak | high-traffic paths, releases, pool or infra changes, memory-heavy jobs | `references/load-testing.md`: breaking point, recovery, memory trend |
| Frontend | components, hooks, state, forms, routing | Rendering, user interactions, form validation, routing/guards, loading, error and empty states, API failure and slow responses, accessibility basics and checks, visual regression for stable components |
| E2E | critical user journeys | Existing E2E tool; login, core flow, result, on the paths users actually take |

## Security tests

Write these as automated tests, not review notes.

- **Authorization matrix:** each endpoint × {no token, expired or malformed token, wrong token type, other user, other tenant, role without permission, allowed role} → expected status. Other users' and tenants' ids return 404/403 and leak nothing.
- **Injection:** for every user string reaching SQL/NoSQL/shell/path/HTML/template: `' OR '1'='1`, `'; DROP TABLE x; --`, `UNION SELECT`, `{"$ne": null}`, `../../etc/passwd`, `<script>alert(1)</script>`. Assert tenant isolation and no side effects.
- **Input abuse:** negative, zero, NaN, huge and fractional numbers; oversized strings, arrays and files; unknown fields (mass assignment); wrong types; unicode and null bytes.
- **Business-logic abuse:** replay, races, skipped workflow states (refunding an unpaid order), rate limits on login, OTP, money and search endpoints.
- **Data exposure:** responses carry no password hashes, tokens or internal fields; errors carry no stack traces, SQL or file paths; logs carry no secrets or PII.
- **Tooling:** dependency audit (`npm audit --omit=dev --audit-level=high`, `pip-audit`, `cargo audit`, or the stack's equivalent), secrets scan of the diff, security lint rules if configured. Paste the results.

For a deeper review, use the security-review skill if it is available.

## Test quality

- **Ask of every test: would it fail if the code broke?** Mentally break the code (flip a condition, drop a filter, remove an auth check). If the test still passes it proves nothing. Never assert only that a mock was called.
- Deterministic and independent: control clock, randomness and network; no order dependence; no `sleep`, wait on conditions with a bounded timeout.
- One behavior per test; the name states the expected behavior.
- Isolated data: each test builds its own data with factories and unique ids; no shared mutable fixtures; per-test transaction or cleanup.
- Reuse existing tests: extend before adding; never duplicate, rewrite or delete an existing test without a stated reason. Never delete, skip or loosen one to get green.
- Flaky test: never retry until green. Reproduce, fix the root cause, or quarantine with an owner and deadline.
- Coverage is a signal. Check coverage of the changed lines, not the global number, and never add assertion-free tests to raise it.
- Fast suite: no unnecessary DB or network in unit tests; clean up resources.
- Edge cases: empty, null, undefined, invalid, large, boundary, concurrent, duplicate, network failure, timeout, unauthorized, forbidden, missing resource, time zone and DST.

Details, tools and CI stage placement (what runs on PR vs nightly): `references/test-practices.md`.

## Production-readiness lens

For every change, ask which of these could break and whether a test or check covers it: **reliability** (failure and recovery paths), **observability** (errors visible, logs without secrets, a metric or alert for the new path), **rollout safety** (old and new code coexist, feature flag, rollback path), **scalability** (query budget, pagination, bounded memory), **security** (matrix above), **data integrity** (transactions, constraints, idempotency), **API compatibility** (no breaking contract change).

## Plan template: fill every heading

```
### Change summary and risk (rank: high | medium | low, and why)
### Tiers - one line each: planned | N/A (reason)
### Test cases - per method/endpoint, [FAILS TODAY] where current code fails
### Query budget and indexes - expected queries per request, EXPLAIN checks
### Load / stress plan - target env, tool, scenario, stages, thresholds, baseline, pass/fail (or N/A reason)
### Security cases - authorization matrix + payloads + tooling
### Resilience and migration cases
### Regression coverage - existing suites, contract tests (response shape, events, file formats)
### Files to create/modify
### Needs approval - tools, test DB, infrastructure
### Risks and unknowns
```

## Final report

Tests added. Tests updated (and why). Commands run with real results: pass/fail counts, diff coverage, lint, type check, build, query counts, p95/p99, error rate, max RPS before the SLO broke, memory trend. Failures and their cause. Pre-existing failures (unchanged). Manual verification steps for affected flows. What was NOT run and why. Remaining risks. A tier without output is reported as **not done**.

End every report with this, written so a non-expert understands it:

```
## Plain summary
Verdict: ✅ Ready | ⚠️ Ready after fixes | ❌ Not ready - one sentence why

| Check | Result | Numbers |
|---|---|---|
| Unit / integration / e2e | pass / fail / not run | e.g. 142 passed, 3 failed |
| Contract / migration | ... | ... |
| Query budget | ... | e.g. 2 queries at 1 and 1000 rows |
| Security tests | ... | e.g. 18 cases, 2 failing |
| Resilience | ... | ... |
| Load test | ... | e.g. 1,700 RPS held, p95 210 ms, errors 0.02% |
| Stress / soak | ... | e.g. broke at 3,900 RPS, DB pool saturated first, recovered in 40 s |
| Lint / types / build | ... | ... |

| # | Problem (plain words) | Why it happened | What could go wrong | How to fix | Severity |
|---|---|---|---|---|---|
```

Problems: most severe first, one row each, everyday words (explain any technical term in brackets), at most 10 rows (point to the details for the rest). Rows for checks that did not run say "not run - <reason>". Never leave numbers blank or invented.

## Safety rules

- Load, stress and soak tests target only localhost or a dedicated performance environment. Before starting, check the app's `.env` or other environment config for its database, Redis/cache and queue hosts; if they are remote or shared (for example a staging system other people use), stop and ask. The bundled scripts refuse non-local targets.
- Integration and migration tests use a disposable database and clean up their data. Never run migrations, seeds or destructive statements against a shared or production database.
- Never test with real credentials, real customer data, or integrations that send real messages or payments.
- Never remove, skip or loosen existing tests to make a run pass.
- Do not commit, push, deploy, or install tools unless asked.

## Common mistakes

| Mistake | Fix |
|---|---|
| "Load test before release" with no numbers | Tool, stages, thresholds, target env, pass/fail: see `references/load-testing.md` |
| Mock-only tests for SQL, races or transactions | Integration tier on a real database |
| Asserting a query was called, not how many times | Query budget at N=1 vs N=1000 |
| Security finding with no test | Every finding gets a failing test first |
| Retrying or sleeping a flaky test until it passes | Find the race or shared state; quarantine with an owner |
| Chasing a coverage percentage | Diff coverage and assertion strength |
| "Covered" without running anything | Run it and paste the counts |
| Closed-loop load generator, no warm-up, generator saturated | Fixed arrival rate, discard warm-up, check dropped iterations |

## Files

- `references/test-practices.md`: tier choice, property/fuzz, contract, data isolation, flaky policy, migration, resilience, UI, CI stages.
- `references/load-testing.md`: targets, thresholds, trustworthy measurement, harness usage, report format.
- `scripts/`: `loadtest.sh <label> <app-pid> <out-dir> [postgres-container]` (run + sample + summarize), `k6-endpoint.js`, `sample.sh`, `summarize.js`. Local-only by default; need `k6` and `node`.

## Definition of Done

- [ ] Risk ranked and every tier planned or marked N/A with a reason
- [ ] Baseline recorded; pre-existing failures kept separate
- [ ] New tests fail when the code is broken (bug-fix tests seen failing first)
- [ ] Security, concurrency, resilience and migration cases covered where relevant
- [ ] Commands actually run, real counts and measurements in the report
- [ ] Diff coverage checked; no existing test weakened, skipped or deleted unexplained
- [ ] Load and stress run only on a local or dedicated environment, with thresholds and a baseline
- [ ] Not-run items and remaining risks stated; plain summary included
