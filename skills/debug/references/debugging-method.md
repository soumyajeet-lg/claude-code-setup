# Debugging Method Reference

Detailed tactics for the `debug` skill. Pick the sections that match the case.

## 1. Production incident mode

Use when users are affected now. Order matters: **mitigate, preserve evidence, then diagnose.**

### Severity triage

| Level | Signal | Response |
|---|---|---|
| SEV1 | Outage, data loss or corruption, security breach, money wrongly moved | Stop the bleeding immediately; page owners; freeze deploys |
| SEV2 | Major feature broken or heavily degraded for many users | Mitigate within the hour; active owner |
| SEV3 | Partial or workaround-able issue, small user group | Normal priority, same method |

### Steps

1. **Declare and scope.** Who is affected, since when, which endpoints, tenants, regions, versions. Check dashboards and alerts first; do not guess from one report.
2. **Mitigate before understanding.** Prefer the least risky reversible action: roll back the last deploy, turn off the feature flag, shed load, scale out, fail over, disable a failing consumer, pause a queue. Each mitigation needs the owner's approval for the affected environment; do not take production actions on your own.
3. **Capture evidence before restarting or scaling anything.** Restarts erase state. Save, as applicable:
   - logs and error samples around the first failure (with correlation ids), redacted;
   - metrics snapshots: latency percentiles, error rate, saturation, queue depth, pool usage;
   - thread/heap dumps, goroutine or process stacks, `top`/memory state;
   - the exact failing request and response, config and flag values in effect, running version;
   - database state: slow queries, lock waits, long transactions, replication lag.
4. **Establish the timeline.** First bad request, deploys, config changes, flag flips, traffic spikes, dependency incidents, certificate or token expiries, scheduled jobs. The change nearest the first failure is the top suspect.
5. **Find the cause** with the main workflow, ideally on a copy of the failing environment or a local reproduction. Production is read-only for diagnosis unless the owner approves otherwise.
6. **Verify recovery** with the same metrics that showed the failure, not with the absence of complaints.
7. **Follow up.** Fix via `bug-fix`, add the missing alert or test, repair damaged data under a reviewed plan, write a blameless timeline.

## 2. Flaky, intermittent, race and heisenbug tactics

- **Measure first.** Run the failing case N times (for example 50-200) and record the failure rate. Without a rate you cannot tell whether a change helped.
- **Make it fail more often**: run under CPU or I/O stress, add jitter or artificial delay at suspected interleaving points, reduce thread/worker pool sizes or increase them, run tests in parallel or in random order, shrink timeouts.
- **Make it deterministic**: control clocks, random seeds, locale and time zone; fix ordering of maps/sets; stub the network. Use language tools: race detectors (`-race`, ThreadSanitizer), deadlock detection, `PYTHONHASHSEED`, test shuffling seeds. Record the seed of a failing run.
- **Look for the classic causes:** unsynchronized shared state; check-then-act without atomicity; missing `await` or unhandled promise; reliance on ordering that is not guaranteed; shared test state or leftover data; time-of-day or time-zone dependence; reused ports, files or temp paths; resource leaks that only surface after N iterations; retries that duplicate side effects; caches with stale reads.
- **Heisenbugs** (disappear under observation): prefer non-intrusive observation (tracing, ring-buffer logs, core dumps, event logs with monotonic timestamps) over breakpoints or heavy logging, which change timing.
- **Bisect over the schedule**: record the event order of a failing run and replay it, or insert controlled yields to force the bad interleaving and turn the flake into a deterministic test.
- Never "fix" with sleeps, blanket retries or skipped tests; those hide the cause.

## 3. Performance regression approach

1. **Baseline.** Record the old and new numbers on the same hardware, data size and load: latency percentiles (p50/p95/p99), throughput, error rate, CPU, memory, query count. If you cannot measure it, you cannot fix it.
2. **Bisect the change** (`git bisect` with a benchmark script and a threshold) or diff dependency, config and data-volume changes.
3. **Find the bottleneck, do not guess.** CPU-bound: sampling profiler or flame graph. I/O-bound: tracing and wait-time breakdown. Database: slow query log, query counts per request, `EXPLAIN (ANALYZE)` on a local or disposable copy, missing or unused indexes, lock waits. Memory: heap profiles over time, allocation hot spots, unbounded caches or collections. Concurrency: pool saturation, queueing, lock contention.
4. **Check scale behavior**: compare cost at N=1 vs N=1000 for the same request; per-request query count should not grow with N (no N+1).
5. **Fix the measured bottleneck**, re-measure with the same inputs, and check for regressions elsewhere. Report "expected, not measured" when you could not measure.
6. Run load tests only against local or dedicated performance environments.

## 4. Evidence checklists by layer

**Frontend**
- Browser console errors and warnings; source maps resolved to the real line.
- Framework DevTools (React, Vue, Angular) for component tree, props, state and render behavior.
- Network panel: request URL, method, headers, payload, status, timing, retries, cancelled requests, CORS preflights.
- Component state and props at the time of failure; effect dependencies and cleanup; event handler order.
- Render counts, duplicated fetches, stale closures, race between responses.
- Browser, device, locale, viewport, feature flags, cached assets or service worker versions.

**Backend**
- Logs with correlation id across services; stack traces with the first, not the last, error.
- Exceptions, controllers, services and middleware on the request path.
- Request validation, authentication and authorization outcomes; tenant or owner scoping.
- Error handling paths: swallowed exceptions, wrong status codes, missing timeouts.
- Concurrency: transactions, locks, idempotency keys, duplicate deliveries.
- Config and environment variables actually loaded by the running process.

**API**
- Request payload and response payload (compare to the contract).
- Headers (auth, content type, caching, correlation ids) and status codes.
- Timing: total latency, time to first byte, retries and timeouts.

**Data**
- The exact rows involved; constraints, nullability, defaults, triggers.
- Queries and transactions, constraints and indexes involved.
- Query text and parameters, row counts, plan, indexes, isolation level, transaction boundaries.
- Migrations applied vs expected schema; data written by older code versions.
- Read-only inspection only unless a repair is approved.

**Infrastructure and integrations**
- Environment variables actually loaded, queue jobs, cron jobs, cache and storage state, external services.
- Deploy history, container or process restarts, OOM kills, resource limits, autoscaling events.
- DNS, TLS and token or certificate expiry; network timeouts; rate limits; proxy and CDN caching.
- Queues: depth, age of oldest message, retry and dead-letter counts, consumer lag, poison messages.
- Scheduled jobs: schedule, last run, overlapping runs.
- Third-party status, API version changes, webhook signature or replay problems.

## 5. Bisecting quickly

```bash
git bisect start <bad> <good>
git bisect run ./repro.sh        # exit 0 = good, 1-127 (not 125) = bad, 125 = skip
git bisect reset
```

Keep the repro script outside the repo tree or untracked so checkouts do not remove it. For inputs, config or data, halve the set and re-test until one element flips the result.
