# Investigation checklists

Apply only the sections that match the target's stack. Report only issues supported by the actual code or evidence. Each item is a prompt to check, not a presumed defect.

## Contents

1. Measuring first (all stacks)
2. Algorithms and data structures (all stacks)
3. Backend: data access and ORM
4. Backend: logic, concurrency, backpressure
5. APIs, integrations, caching
6. Memory, leaks, startup and cold paths
7. Security (outranks performance)
8. Readability and reliability
9. Observability
10. Frontend web
11. Mobile
12. Data pipelines and batch jobs
13. UI/UX
14. Rollout safety for risky optimizations

## 1. Measuring first (all stacks)

Choose the metric before the fix: latency percentiles (p50/p95/p99), throughput, CPU, memory, query count, round trips and time, cache hit rate, render count, bundle size, load time, startup time.

| Question | Tools (examples) |
|---|---|
| Where does CPU time go? | Sampling profiler, flame graph (language-native profilers, `perf`, browser profiler) |
| Which queries are slow or repeated? | ORM query log, slow-query log, `EXPLAIN` / `EXPLAIN ANALYZE` (only on safe, non-production data, because it executes the query) |
| Where is memory held? | Heap snapshot or allocation profiler, compared across repeated runs |
| Why is the bundle big? | Bundle analyzer, source-map explorer |
| Why does the UI re-render or jank? | Framework render profiler, browser performance panel |
| Why is startup slow? | Startup trace, import-time or module-load timing |
| Does it hold under load? | Load-test tool against local or dedicated perf environment only |

Rules: same inputs and environment before and after, realistic data volume, several runs, report spread. Do not load-test shared or production systems without explicit approval. If no measurement is possible, write "expected improvement, not measured" with the reasoning. Never invent numbers.

**Worth-it gate:** rank candidates by measured share of total cost. Drop items whose gain is within noise or sits on a cold path, unless they also fix correctness or security.

## 2. Algorithms and data structures (all stacks)

- Nested loops over collections (O(n^2) or worse) where a map, set or sort-then-merge gives O(n) or O(n log n).
- Repeated linear search in a list that should be a hash lookup; repeated sort or filter of the same data.
- Work repeated per iteration that can be hoisted out; repeated parse, serialize, regex compile or formatter construction.
- Large objects or arrays copied needlessly; string concatenation in loops; loading a full collection to take the first item or a count.
- Wrong data structure for access pattern (queue vs array shift, ordered map vs sorting each time).
- Check input size assumptions: what happens at 10x and 100x current data? Name the complexity in the finding.

## 3. Backend: data access and ORM

- N+1: queries inside loops or per-item ORM calls. Batch with `IN`, joins, includes or a dataloader.
- Repeated identical queries in one request; fetching more rows or columns than used (select only needed fields); deeply nested includes.
- Missing or ineffective indexes for filters, joins and sorts (check the real query plan when safe); composite index column order matches filter then sort; leading-wildcard `LIKE` needs a different index type.
- Unbounded queries without limit and pagination; offset pagination on large tables (consider keyset or cursor).
- Many single writes where one bulk write works; long transactions; transaction boundaries that split steps which must be atomic; locks or transactions held across network calls.
- Connection creation per request; pool size versus database connection limits and number of app instances.
- Read the SQL the ORM generates before claiming a win. Prefer database-side filtering and aggregation over loading rows into application memory.

## 4. Backend: logic, concurrency, backpressure

- Independent awaits or calls run sequentially: parallelize **with a concurrency cap** (pool size, downstream rate limits) and only if order and side effects do not matter. Avoid unbounded `Promise.all`-style fan-out over large inputs.
- Blocking or CPU-heavy synchronous work on a hot path or event loop (file I/O, crypto, parsing, large loops). Move off the hot path or into a worker.
- Race conditions: check-then-act without a lock, unique constraint or atomic update; non-atomic counters; lost updates.
- Duplicate processing from retries or double submits: idempotency keys, deduplication.
- Unbounded queues, buffers or in-memory collections; no backpressure when a producer outpaces a consumer; retry storms; missing jitter and backoff; retries on non-idempotent calls; retrying permanent failures forever.
- Timeouts and cancellation: every outbound call has a deadline; abandoned work is cancelled.
- Graceful shutdown: in-flight work drains, consumers acknowledge only after success.

## 5. APIs, integrations, caching

- Redundant external calls (same data fetched repeatedly); missing timeouts; oversized payloads; N calls where a batch endpoint exists; no compression or field selection where payloads are large.
- Unneeded middleware on hot routes; redundant auth or database lookups per request.
- **Caching checklist:**
  - Key includes everything the value depends on: tenant, user, locale, permissions, query params.
  - Invalidation: what changes the value, and what evicts it? Is stale data acceptable, and for how long (justify the TTL)?
  - Stampede protection for expensive keys: request coalescing, per-key lock, or jittered and early refresh.
  - Memory bound and eviction policy; never cache user-specific or permission-dependent data under a shared key.
  - Failure mode: behavior when the cache is down (fall back to source with load protection, do not take the system down).
  - Reuse the project's existing cache layer; distinguish cache data from durable state.
- Add a cache or lazy-load only when the hit pattern justifies it and the trade-off (staleness versus latency) is stated.
- API compatibility: response shapes, status codes, pagination and ordering must not change unless approved.

## 6. Memory, leaks, startup and cold paths

- Unclosed streams, connections, timers, listeners, subscriptions; temp files not removed.
- Unbounded caches, maps, arrays or logs in long-lived processes; closures retaining large objects; global registries that only grow.
- Verify with repeated runs: memory should plateau. Compare heap snapshots to find what grows.
- Loading whole files or result sets instead of streaming or batching.
- Startup and cold-path cost: heavy work at import or boot, eager initialization of rarely used modules, synchronous warm-up, large dependency graphs, cold-start penalties in serverless or containers. Defer or lazy-load only when the startup trace shows a real cost.

## 7. Security (outranks performance)

- Authn/authz: every route guarded; ownership and tenant checks on object access (IDOR); permissions enforced server-side, not only in the UI.
- Input: validation at trust boundaries; mass assignment (request fields written straight to models, including role, tenant and identity fields); type confusion; path traversal; upload size and type limits.
- Injection: raw SQL, NoSQL, shell, template or LDAP built from input; unsafe `eval` or deserialization; SSRF on user-supplied URLs; open redirects.
- XSS, CSRF, CORS: unescaped HTML sinks (`dangerouslySetInnerHTML`, `v-html`, `innerHTML`), cookie flags, wildcard origins with credentials.
- Secrets and crypto: hardcoded keys or tokens, secrets in logs or client bundles, weak hashing, predictable tokens, non-constant-time comparisons.
- Data exposure: over-broad responses (hashes, internal fields), verbose errors or stack traces to clients, PII in logs.
- Dependency risk: known-vulnerable or abandoned packages (report; do not upgrade without approval).
- Any optimization that skips a check, widens a query's scope, or caches across users is a security regression and must be rejected.

## 8. Readability and reliability

- Deep nesting (use guard clauses); long functions with separable steps; duplicated blocks that can diverge; magic numbers and strings (use existing constants); misleading names; commented-out code; stale TODOs on dead paths.
- Error handling: swallowed exceptions, empty catch, lost original error, errors returned as success, no handling for partial failure in multi-step writes, error types that map to the wrong status.
- Type and null safety at boundaries; consistent response shapes; consistent async patterns.
- Logging follows the repo convention: no secrets or PII, useful context, no noisy loops.
- Keep readability edits limited to code touched by approved items.

## 9. Observability

- Optimized or risky paths keep or gain: structured logs with correlation context (no secrets or PII), latency and error metrics, and traces where the project uses them.
- Do not remove existing logs, metrics or alerts as "cleanup" without approval.
- Avoid noisy logging in hot loops; log at boundaries and on failure.
- Define what signal would show a regression after rollout (error rate, p95, queue depth, cache hit rate).

## 10. Frontend web

- Rerenders: unstable props or inline objects, wrong effect and memo dependencies, state held too high or duplicated, derived state stored instead of computed, context value churn.
- Effects: missing cleanup (listeners, timers, subscriptions, aborted fetches), fetch-in-effect loops, duplicate requests on mount, no request dedupe or caching where a data layer exists.
- Lists: missing or unstable keys, no virtualization for long lists, expensive work during render.
- Bundle and assets: whole-library imports, unused dependencies, no code-splitting for heavy routes, unoptimized or unsized images (layout shift), render-blocking scripts or CSS, missing caching headers on static assets.
- Memoize only where measurement or clearly repeated cost justifies it.
- Core web vitals as the measurable targets: largest contentful paint, interaction latency, layout shift.

## 11. Mobile

- Heavy work on the UI thread; oversized images; list recycling; leaked subscriptions or observers; excessive wake-ups, polling, battery and network chatter.
- Startup time, memory pressure and background-task limits; offline and flaky-network behavior (timeouts, retry with backoff, request deduplication).
- App size and lazy loading of features; main-thread blocking detected with the platform profiler.

## 12. Data pipelines and batch jobs

- Idempotency: reruns and replays must not duplicate or corrupt output; use deterministic keys or upserts.
- Batch size and memory: stream or chunk; avoid loading entire datasets; checkpoint progress so failures resume rather than restart.
- Ordering and late data assumptions; exactly-once is not assumed, handle duplicates.
- Backpressure between stages; bounded queues; dead-letter handling for poison records; retries with backoff and a limit.
- Partitioning, pruning and predicate pushdown instead of full scans; avoid shuffles and skew where the engine exposes them.
- Observability: records in, out, rejected; lag; per-stage duration.

## 13. UI/UX (frontend and mobile only)

Check against the **existing** design system and flow:

- Layout: broken, overlapping, clipped or overflowing elements; inconsistent spacing; responsive breakpoints.
- Interaction: dead buttons, wrong handlers, double submit, wrong disabled or loading states, forms without validation feedback, modals that do not trap focus or close.
- States: missing loading, empty, error and success feedback; unhelpful messages.
- Accessibility: labels, alt text and accessible names, keyboard navigation and focus order, contrast, semantic elements, ARIA misuse, touch-target size.
- Perceived performance: layout shift, flash of wrong state, skeletons versus blank screens.

Preserve navigation, journeys, page structure, validation behavior, shared components, visual identity and API integration. Do not add UI libraries. Changes to flow, navigation or major design go in a separate "needs explicit approval" list.

## 14. Rollout safety for risky optimizations

- Provide a switch (feature flag, config value, or routing split) for MEDIUM and HIGH changes when practical, so the old path can be restored without a deploy.
- Release incrementally: canary, percentage rollout, or one caller at a time; compare old and new outputs in shadow mode when feasible.
- Database changes follow expand, migrate, contract: add before remove, keep old and new code compatible during rollout, no rename or drop in the same release that stops using the old shape.
- Name the rollback trigger (metric and threshold) and the rollback step before implementing.
- Large refactors: incremental (strangler) approach with the old path retained until the new one is proven, then removed in a separately approved step.
