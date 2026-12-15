# Test practices

Detail behind the tiers in `SKILL.md`. Stack-agnostic; examples are illustrative.

## 1. Pyramid and tier choice

Prefer the cheapest tier that can actually fail for the risk at hand.

| Risk | Cheapest tier that catches it | Do not rely on |
|---|---|---|
| Pure logic, branching, validation | Unit | E2E |
| SQL, transactions, constraints, migrations, ORM behavior | Integration on a real, disposable database | Mocked DB calls |
| Two services disagreeing on a payload | Contract test | Mocks written by the consumer alone |
| Races, double-submit, retries | Concurrency test on a real store | Sequential unit tests |
| Wiring, config, auth middleware order | A few integration/API tests through the real stack | Unit tests of each piece |
| A critical user journey | A small number of E2E tests | Many E2E tests (slow, flaky) |
| Slowdown, leaks, saturation | Load / soak with thresholds | "Looks fast locally" |

Shape: many fast unit tests, fewer integration tests, very few E2E tests. An inverted pyramid (mostly E2E, few unit) is a smell: slow feedback and flaky suites.

## 2. Strategy by risk

Spend effort where failure is expensive. Rank the change on: money or data loss, security or tenant isolation, blast radius (callers, consumers), reversibility, traffic level, and how little coverage the area has today. High-risk changes get every relevant tier plus a rollback test or plan. Low-risk, well-covered changes need a regression test and the existing suite, not a new tier for ceremony.

## 3. Would this test fail if the code broke?

Before trusting a test, mutate the code in your head (or with a mutation tool): flip a condition, drop a `where` clause, return early, swallow an error, remove an auth check. If the test still passes, it proves nothing. Signs of a weak test: asserts only that a function was called or returned something truthy, mocks the unit it is meant to test, no assertion on the outcome, assertion copied from the implementation. For a bug fix, watch the new test fail against the unfixed code first. Where available, run a mutation tool (for example Stryker, mutmut, PIT, cargo-mutants) on the changed files only; it is slow, so it is a periodic check, not a per-commit gate.

## 4. Property-based and fuzz testing

Use when the input space is large or the invariant is easy to state: parsers, serializers (round-trip: `decode(encode(x)) == x`), money and rounding, sorting and pagination (no duplicates or gaps across pages), idempotent operations (`f(f(x)) == f(x)`), validators (never throws on arbitrary input), state machines. Tools: Hypothesis, fast-check, jqwik, QuickCheck-family; native fuzzers (`go test -fuzz`, libFuzzer, cargo-fuzz) for parsers and untrusted input. Pin the seed in CI and commit minimized failing cases as ordinary regression tests.

## 5. Contract tests

- **Consumer-driven** (for example Pact): each consumer records what it needs; the provider verifies every consumer's contract in its own CI. Use between services owned by different teams or deployed independently.
- **Schema-based**: validate responses against an OpenAPI/JSON Schema/GraphQL schema in tests, and diff the schema against the last released one to catch breaking changes (removed fields, narrowed types, new required request fields, changed status codes).
- Cover events and queue messages the same way: payload schema, versioning, behavior on unknown fields and on duplicate delivery.
- Rule: additive changes are compatible; removals, renames and type changes need a deprecation path.

## 6. Test data and isolation

- Each test creates what it needs (factories or builders) with unique identifiers, and does not read data another test wrote. No shared mutable fixtures, no test order dependence.
- Isolation options, cheapest first: per-test transaction rolled back; per-test schema or database; per-worker database for parallel runs; disposable container for the suite.
- Multi-tenant systems: always seed at least two tenants and assert that tenant A cannot see or change tenant B.
- Use realistic but synthetic data. Never copy production PII into tests or fixtures.
- Clean up in `finally`/`afterAll`, and make cleanup idempotent so a crashed run does not poison the next.

## 7. Time, randomness and the outside world

- Inject a clock and a random source; freeze or fake them in tests. Test boundaries: midnight, month end, leap day, DST change, different time zones, clock moving backwards.
- Do not `sleep`. Wait for a condition with a bounded timeout.
- No real network in unit tests. Fake external systems at the boundary and keep the fake honest with a contract test or recorded real responses refreshed periodically.
- Seed any randomness used in tests and print the seed on failure.

## 8. Flaky tests

A flaky test is a bug in the test or in the code (often a race). Policy:

1. Never retry until green and never raise a timeout just to quiet it.
2. Reproduce: run it in a loop, in parallel, under CPU load, in random order. Find the shared state, time dependence or race.
3. If a fix is not immediate, quarantine it: move it out of the blocking suite, open a ticket with a named owner and a deadline, keep it running nightly so it stays visible.
4. Fix the root cause or delete the test with a stated reason. A permanently quarantined test is a deleted test that pretends otherwise.
5. Track flake rate per test; any test above ~1% is quarantined.

## 9. Coverage is a signal, not a goal

- Look at **diff coverage** (coverage of lines changed in this PR), not the global percentage. Uncovered changed lines need a test or a written reason.
- Branch coverage beats line coverage. 100% coverage with weak assertions is worse than 70% with strong ones.
- Never write a test only to move the number. Never exclude files to hit a threshold.

## 10. Migration tests

- Run the migration **up** on a copy of realistic data, then check: row counts, constraint validity, defaults on existing rows, no data loss, queries still use their indexes.
- Run **down** (or verify the rollback plan) and confirm data written after the migration survives or is handled.
- Check compatibility with the **old code still running** during rollout (expand/contract): old code must work against the new schema and new code against the old schema during the deploy window.
- On large tables, measure lock time and duration on production-sized data before approving. Backfills run in batches.
- Never apply a migration to a shared or production database as part of testing.

## 11. Resilience tests (chaos-lite)

For each dependency (database, cache, broker, third-party API, disk) test locally with a fake or a fault proxy:
- **Down / connection refused:** error is explicit, not swallowed; no partial success reported as success.
- **Slow / timeout:** a timeout exists, is bounded, and the caller does not hang or exhaust its pool.
- **Partial failure:** step 2 of 3 fails; state is consistent or compensated; retry is safe (idempotent).
- **Duplicate and out-of-order delivery:** consumers apply an event once.
- **Retry storms:** backoff with jitter, bounded attempts, circuit breaking or load shedding where relevant.
- **Graceful shutdown:** in-flight work finishes or is re-queued; nothing is lost on SIGTERM.
- **Dependency recovers:** the system resumes without a restart.

## 12. Frontend, accessibility and visual regression

- Test behavior the user sees (roles, labels, text), not implementation details. Cover loading, empty, error and slow-response states, form validation, keyboard operation, route guards.
- Accessibility: automated checks (axe or equivalent) on key screens catch roughly a third of issues; add keyboard-only and focus-order checks and a manual screen-reader pass for new patterns. Treat new violations as failures.
- Visual regression (screenshot diffs): use for stable, design-system level components and critical pages; fix the viewport, fonts, data and animations to avoid noise; review diffs by a human, never auto-accept.
- Responsive: test at least one narrow and one wide viewport.

## 13. CI integration

| Stage | Runs | Budget |
|---|---|---|
| Pre-commit / local | lint, type check, unit tests of changed code | seconds |
| Pull request (blocking) | lint, types, unit, integration, contract, security scan (dependency audit, secrets scan), build, diff coverage, a short E2E smoke | minutes |
| Merge to main | full suite, migration up/down on realistic data, E2E | ~15-30 min |
| Nightly | load and regression budget vs last release, soak (periodic), mutation on changed modules, flaky-test report, full dependency scan, visual regression, quarantined tests | hours |
| Pre-release | stress/spike for changed hot paths, rollback rehearsal, canary checks | as needed |

Rules: a red main build is fixed before anything else; failures show the command to reproduce locally; CI uses the same commands developers use; test artifacts (reports, traces, screenshots, load results) are kept for debugging.
