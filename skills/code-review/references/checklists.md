# Code Review Checklists

Apply only the sections that match the change. Each bullet is a question to answer from the code, not a rule to quote.

## 1. Correctness

- Logic and conditions: off-by-one, inverted conditions, wrong operator precedence, unreachable branches, edge cases.
- Correct error types: caller mistakes return 4xx, not 500; server faults return 5xx, not 200.
- Null, empty, missing, and default values at every boundary.
- Async misuse: missing `await`, unhandled rejections, fire-and-forget work that can fail silently, callbacks invoked twice.
- Time: time zones, DST, clock skew, mixing local and UTC, using wall-clock time for durations.
- Numbers: money in integer minor units or a decimal type (never binary floats), overflow, rounding mode, division by zero, locale parsing.
- Text: encoding, normalization, case sensitivity, length limits in bytes vs characters.

## 2. Error-handling taxonomy

Classify each failure path and check it is handled in the right class:

| Class | Examples | Expected handling |
|---|---|---|
| Caller error | invalid input, not found, not authorized | 4xx-style response, specific message, no stack trace, not retried |
| Transient | timeout, connection reset, 429/503, deadlock, lock timeout | bounded retry with exponential backoff and jitter, only if the operation is idempotent |
| Permanent dependency failure | upstream contract violation, bad credentials | fail fast, alert, do not retry indefinitely |
| Programmer error | invariant violated, impossible state | fail loudly, log with context, never swallow |
| Partial failure | step 3 of 5 fails | compensate or roll back; leave no half-written state |

Also check: errors are not swallowed (`catch {}`), not converted to success, not logged and rethrown repeatedly, and carry enough context to debug without leaking secrets.

## 3. Business logic and compatibility

- Does behavior match the stated requirement and acceptance criteria?
- Any unintended change to existing rules, defaults, ordering, response shapes, or side effects (emails, sockets, events, queues, webhooks, payments)?
- **API and contract compatibility:** removed or renamed fields, changed types, tightened validation, changed status codes, changed pagination or sort defaults, changed enum values, changed event or message schemas. Additive and optional is safe; anything else needs a versioning or deprecation plan.
- Consumers outside the repo (mobile apps in the wild, partner integrations, cached clients, stored data, scheduled jobs) are checked, not only in-repo callers.
- Public interfaces of libraries follow semantic versioning.

## 4. Concurrency, idempotency, integrity

- Read-check-write races: use a transaction, a conditional update, a unique constraint, or a lock.
- Multi-write operations are atomic, or compensated on failure.
- Retried or duplicated requests, messages, and webhooks are applied once (idempotency key, unique constraint, or natural idempotency).
- Lost updates: optimistic version column or `UPDATE ... WHERE state = expected`.
- Shared mutable state, module-level caches, and singletons are safe under concurrent requests.
- Lock ordering is consistent (deadlock risk); transactions are short and contain no network calls.
- Database constraints (NOT NULL, UNIQUE, FK, CHECK) back up application-level assumptions.

## 5. Data access and scale

For every query-touching path, record the query count at N=1 and N=1000, rows fetched, index used, and whether it is paginated.

- **N+1:** any database or HTTP call inside a loop, `map`, or `forEach(async)`.
- **Over-fetching:** whole rows or deep joins/includes where selecting the needed fields would do; join or include a relation only when the screen or response needs it.
- **Unbounded reads:** list queries with no limit or pagination; whole-table loads into memory (use cursors, batching, or streaming).
- **Indexes:** every new filter, sort, or join column is covered, composite indexes in filter-then-sort order; leading-wildcard `LIKE` needs a trigram or search index; index write cost is acceptable.
- **Round trips:** sequential independent awaits that could run in parallel (`Promise.all` or the equivalent, with bounded concurrency); many small writes that could be one batched write.
- **Backpressure:** queues, worker pools, and in-memory buffers have bounds; producers slow down or shed load when consumers lag.
- **Caching:** keys include every input that changes the value (tenant, user, locale); TTL and invalidation are defined; stampede protection for hot keys; cache is not the only copy of durable data.
- CPU-heavy or blocking work on a latency-sensitive path; payload sizes; serialization cost.

## 6. Reliability and resource management

- Every outbound call (HTTP, DB, queue, cache) has a timeout; there is an overall deadline for the request.
- Retries are bounded, use backoff with jitter, and apply only to idempotent operations. Retry layers do not multiply (client x gateway x service).
- Circuit breaking or graceful degradation when a non-critical dependency is down.
- Resources are released on every path: connections, file handles, locks, timers, listeners, subscriptions, temp files, spawned processes.
- Connection pool sizing accounts for concurrency and for the number of instances.
- Graceful shutdown: in-flight work finishes or is safely re-queued; consumers acknowledge only after success.
- Unbounded growth: in-memory maps, logs, queues, and temp directories have limits or cleanup.

## 7. Observability of the new path

- Failures are visible: structured log with correlation/request id at the failure point, at the right level.
- Key metrics exist or are planned: rate, errors, latency, queue depth, retry count.
- Alerts or dashboards cover the new failure modes, or the review says why not.
- No secrets, tokens, full card numbers, or personal data in logs, metrics labels, traces, or error messages.
- Logs on hot paths are not so verbose that they become the bottleneck or the cost.

## 8. Rollout safety

- **Config:** new environment variables, secrets, and flags exist in every environment, have safe defaults, and are validated at startup.
- **Feature flags:** risky behavior is behind a flag with a defined default and a removal plan.
- **Migrations (expand/contract):** add before remove; never rename or drop in the same release that stops using the column; the old code version still works against the new schema during rollout and rollback.
- **Lock risk on large tables:** adding a column with a volatile default, adding a non-concurrent index, changing a column type, validating a new constraint, or backfilling in one transaction can block writes. Prefer concurrent index builds, nullable-then-backfill-in-batches-then-constrain, and measured batch sizes.
- A rollback path exists and has been thought through; data migrations are reversible or have a stated recovery plan.
- Deploy ordering between services is stated when contracts change (consumers first or producers first).

## 9. Dependencies

For each added or upgraded dependency: is it necessary (could the standard library or an existing dependency do it), is the license compatible, is it maintained (recent releases, open security issues), what is the install and bundle size, does it run install scripts, and is the version pinned and the lockfile updated. Transitive growth is noted.

## 10. Frontend

- Performance: unnecessary re-renders, memoization only where it measurably helps (and missing where it does), duplicate or waterfall API calls, large bundles and imports, unvirtualized long lists, memory leaks (listeners, timers, subscriptions not cleaned up).
- States: loading, empty, error, partial, offline, and slow-network behavior are handled.
- Accessibility: semantic elements, labels for inputs, keyboard navigation and focus order, visible focus, color contrast, alt text, ARIA only where native elements cannot do the job, announcements for dynamic content.
- Internationalization: no hard-coded user-facing strings, locale-aware dates/numbers/currency, text expansion and right-to-left layouts do not break the UI, no string concatenation for sentences.
- Client-side validation is a convenience only; the server enforces the rule.

## 11. Maintainability

- Follows existing architecture, layering, and naming; reuses existing helpers instead of duplicating them.
- Separation of concerns holds (transport, business rules, data access are not mixed); the next developer can read it.
- Functions are small and focused; control flow is flat enough to read.
- No unjustified abstraction (none without a second use); no dead parameters, branches, flags, or commented-out code.
- Comments explain why, not what; public behavior is documented where the repo documents it.
- Dead and redundant code introduced or exposed by the change is removed or reported: unused functions, parameters, imports, and branches, and duplicate logic that already exists elsewhere in the repo.

## 12. Test quality

For each new or changed test, ask: would it fail if the code were broken?

- Assertions check behavior and outputs, not just that a mock was called.
- Mutation thought experiment: flip a condition, delete a line, or return a constant. If the test still passes, it proves nothing.
- Covers happy path, validation failure, not found, permission denied, boundaries, and each error path.
- Real integration (database, queue) is used where mocks would hide the risk: queries, transactions, constraints, concurrency.
- Deterministic: no real clock, randomness, network, shared state, or order dependence; no fixed `sleep`.
- A bug fix includes a regression test that fails without the fix.
- Existing tests are not weakened, skipped, or deleted to make the run pass.
