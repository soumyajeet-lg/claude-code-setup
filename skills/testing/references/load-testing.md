# Load, stress, spike and soak testing

Reference for the Load, Stress and Soak tiers of the testing skill. Read the "Safety" section before sending any traffic.

## 1. Safety (non-negotiable)

- Target `localhost` or a dedicated performance environment that nobody else uses. Never production. Never a shared staging system, database, cache or queue.
- Before the first request, read the app's environment config (`.env`, config files, container env) and confirm the database, cache, queue and any outbound integration hosts are local or disposable. If any is remote or shared, stop and ask.
- Block outbound side effects. Copied or seeded data must not trigger real email, SMS, push, payments or webhooks: use sandbox credentials, a stub server, or an egress block (for example a network namespace or a preloaded module that rejects non-local connections).
- Use test accounts and tokens created for the run. Never real user credentials or real customer data. Use a throwaway signing secret for locally minted tokens.
- Do not run build or start commands you have not read: some migrate the database named in the environment config.
- Installing a load tool or starting infrastructure needs explicit approval.

## 2. Turn "many users" into a target

```
peak RPS  ≈ daily active users × requests per user per day × peak-hour share ÷ 3600
example   : 500,000 × 40 × 0.15 ÷ 3600 ≈ 833 RPS overall
per endpoint = overall × that endpoint's share of traffic (from logs or APM)
test target  = 1.5 to 2 × measured or estimated peak (headroom)
```

State each number and its source. With no traffic data, label the estimate `assumed`.

## 3. Test types

| Type | Shape | Answers |
|---|---|---|
| Smoke | 1-5 VUs, ~30 s | Does the script and the target work? Always first |
| Load | warm-up, then hold target for 10-15 min | Does it meet the SLO at expected peak? |
| Stress | step up past target until the SLO breaks, then drop | Max RPS, which resource saturates first, does it recover |
| Spike | jump to 5-10× target in seconds | Survives sudden bursts (campaigns, cron fan-out, retries) |
| Soak | 60-70% of target for 1-4 h | Memory leaks, pool exhaustion, slow-query drift, disk growth |
| Breakpoint | ramp until errors exceed 5% | Capacity ceiling for planning |

## 4. Pass/fail thresholds (percentiles, never averages)

Use the project's SLO if one exists. Otherwise start from these and state that they are defaults:

| Metric | Default threshold |
|---|---|
| p95 latency, reads | < 300 ms |
| p95 latency, writes | < 800 ms |
| p99 latency | < 1.5 s |
| Error rate (5xx and timeouts) | < 0.1 % |
| App CPU at target | < 70 % |
| DB connection-pool wait | ~0, no "too many connections" |
| Runtime scheduler lag (event loop, GC pause, thread queue) p99 | < 100 ms |
| Memory during soak | flat after warm-up |

For a **regression budget**, compare against a baseline run of the same script and data: fail if p95 or p99 worsens by more than an agreed margin (for example 10%) or if error rate rises. A single run is noisy: repeat at least 3 times and compare medians, or require the change to exceed the observed run-to-run spread.

## 5. Make the measurement trustworthy

- **Warm-up.** Discard the first minute (cold caches, connection pools, JIT). The scripts ramp in for this reason.
- **Coordinated omission.** A closed-loop generator (N virtual users each waiting for a reply) slows down when the server slows down and hides the worst latencies. Drive a fixed arrival rate (`ramping-arrival-rate`, `constant-arrival-rate`) so slow replies do not reduce offered load.
- **Generator must not be the bottleneck.** If the tool reports dropped iterations, or its own CPU is above ~70%, the run is invalid. Lower the rate, give the generator more CPU, or run it on a separate machine. Never let the generator share a saturated core with the app.
- **Environment parity.** Results transfer only as far as the environment matches production: instance size, CPU count, DB version and settings, pool sizes, network latency, TLS, caches. Record the differences. Treat absolute numbers from a laptop as relative comparisons (before vs after), not capacity promises.
- **Data realism.** Seed production-like volume and skew: row counts per tenant, at least one very large tenant, realistic cardinalities. Empty tables hide missing indexes and bad plans.
- **Same script, same data, both runs.** Run baseline (current main) and the change back to back and compare. Reset caches and statistics between runs, or document that you did not.
- **Hold long enough.** A 60-second run cannot show pool exhaustion, GC pressure or leaks.

## 6. What to watch while it runs

- App: CPU, memory (RSS/heap), GC pauses, scheduler or event-loop lag, thread/worker pool saturation, open file descriptors.
- Database: active connections vs pool size, slow-query log, top queries by total time (for example `pg_stat_statements`), locks and deadlocks, sequential scans, replication lag.
- Cache and queue: memory, ops/s, hit rate, queue depth and consumer lag.
- Errors: 5xx, timeouts, 429s (decide beforehand whether rate limiting is expected), connection resets.
- After the load stops: does latency return to baseline and do connections and memory drain? Recovery is part of the result.

## 7. Harness

Scripts in `scripts/` (next to `SKILL.md`). Requires `k6` and `node`.

```
export BASE=http://127.0.0.1:3000 URL_PATH='/api/items?limit=20' METHOD=GET PROFILE=load RATE=500 \
       HEADERS='{"Authorization":"Bearer <test-token>"}'
bash scripts/loadtest.sh "<label>" <app-pid> <out-dir> [db-container]
```

The optional fourth argument is the name of a local Postgres container; when given, DB connection counts are sampled from it with `psql` (set `CONTAINER_RUNTIME=podman` if you use podman instead of docker). `DB_SAMPLE_CMD` (below) works for any other database.

- `PROFILE`: `smoke | load | stress | spike | soak | single` (`single` = timed sequential requests for slow one-off actions). Other variables are documented in the header of `scripts/k6-endpoint.js`.
- `loadtest.sh` refuses any non-local `BASE` unless `ALLOW_REMOTE=1` (dedicated performance environment only).
- It prints one table row: requests, RPS, p50/p95/p99/max, error rate, peak CPU and RAM, RAM drift, peak DB connections, breaking point. Exit code 0 = thresholds passed, 99 = thresholds failed (valid result), anything else = unusable run.
- Resource sampling covers the one process you pass. Worker processes need their own run or a container-level metric.
- Find a PID from a port: `ss -ltnpH 'sport = :3000'`. Optional DB connection counts: set `DB_SAMPLE_CMD` to a command that prints one integer.
- Quick check without k6: `npx autocannon -c 100 -d 60 -H "Authorization=Bearer $TOKEN" 'http://localhost:3000/api/items?limit=20'` (latency percentiles and RPS; needs approval to fetch).
- Installing k6 or running `npx` tools needs approval.

### Custom k6 script (one tool, all test types via stages)

Use this if the harness does not fit (multi-step flows, per-user data):

```js
// load/items-list.js  ->  k6 run -e BASE=http://localhost:3000 -e TOKEN=<test-token> load/items-list.js
import http from 'k6/http';
import { check } from 'k6';

export const options = {
  scenarios: {
    load: {
      executor: 'ramping-arrival-rate', // drives RPS, not just VUs
      startRate: 50, timeUnit: '1s', preAllocatedVUs: 200, maxVUs: 2000,
      stages: [
        { target: 1700, duration: '3m' },  // ramp to 2x peak
        { target: 1700, duration: '10m' }, // hold (load)
        { target: 4000, duration: '5m' },  // push past (stress)
        { target: 0, duration: '2m' },     // recovery
      ],
    },
  },
  thresholds: {
    http_req_failed: ['rate<0.001'],
    'http_req_duration{expected_response:true}': ['p(95)<300', 'p(99)<1500'],
  },
};

export default function () {
  const res = http.get(`${__ENV.BASE}/api/items?limit=20`, {
    headers: { Authorization: `Bearer ${__ENV.TOKEN}`, origin: __ENV.ORIGIN || 'http://localhost' },
  });
  check(res, { 'status 200': (r) => r.status === 200 });
}
```

Replace the example rates with your own target (section 2). Other shapes only change the stages:

- **Spike:** `[{target: 5*peak, duration: '10s'}, {target: 5*peak, duration: '1m'}, {target: 0, duration: '30s'}]`
- **Soak:** `constant-arrival-rate` at 0.6-0.7 × target for 1-4 h.

## 8. Local environment pattern (generic)

Keep this in a per-project folder outside the repository (for example `~/loadtest/<project>/`), not in the skill:

1. Start disposable infrastructure in containers on non-default ports (database with query statistics enabled, cache, broker).
2. Restore a sanitized dump or generate synthetic data, then scale it to production-like volume with a script.
3. Start the app against those containers with a throwaway secret, error reporting off, and outbound traffic blocked (so no real email, SMS, push or payment can be sent from copied data).
4. Mint test tokens locally with the throwaway signing secret (local-only tokens, never real credentials).
5. For before/after comparisons, build the base branch in a separate `git worktree` so the working tree is untouched. Symlink the dependency folder and the environment file into the worktree, and copy generated code (for example an ORM client output folder) that is not in version control. Check the build command first: some apply migrations to the configured database, so build with the underlying compiler directly instead.
6. Reset database statistics (for example `pg_stat_statements`) before each run so per-run query counts and DB time are attributable.

## 9. Report

```
Target: <RPS> (derivation, assumed|verified) | Env: <host, CPU/RAM, data volume, differences from prod> | Tool/script: <path>
| Run             | RPS achieved | p95 | p99 | errors | CPU | DB conns | RAM drift (heap trend) |
| baseline (main) | ... |
| this change     | ... |
Max RPS before SLO breach: <n>   First saturated resource: <DB pool | CPU | scheduler lag | ...>
Recovered after load: yes/no   Generator saturated: yes/no   Runs repeated: <n>
Verdict: pass/fail against <thresholds and their source>
```
