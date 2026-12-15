// Generic k6 script for ONE endpoint. Every setting comes from environment variables.
//
// Required
//   BASE        Base URL of the system under test, e.g. http://127.0.0.1:3000
//   URL_PATH    Path (and query) to request, e.g. /api/items?limit=20
//
// Optional
//   METHOD      GET | POST | PUT | PATCH | DELETE            (default GET)
//   BODY        Request body as a string (JSON for JSON APIs)
//   HEADERS     JSON object of extra headers, e.g. {"Authorization":"Bearer <test-token>"}
//   PROFILE     smoke | load | stress | spike | soak | single  (default smoke)
//   RATE        Target requests/second (load = RATE, stress ramps to 3x, spike to 5x)
//   HOLD        Hold duration for PROFILE=load, e.g. 5m          (default 3m)
//   SOAK_FOR    Duration for PROFILE=soak, e.g. 2h               (default 1h)
//   ITERATIONS  Sequential requests for PROFILE=single           (default 1)
//   TIMEOUT     Per-request timeout, e.g. 60s                    (default 30s)
//   P95_MS      p95 latency threshold in ms                      (default 300)
//   P99_MS      p99 latency threshold in ms                      (default 1500)
//   ERR_RATE    Max failed-request ratio                         (default 0.001)
//   ALLOW_REMOTE=1  Permit a non-local BASE. Only for a dedicated performance
//                   environment that nobody else uses. Never production.
//
// Run (normally through loadtest.sh):
//   k6 run --summary-export out.json --out csv=out.csv k6-endpoint.js
//
// Notes
// - Arrival-rate executors keep sending at the target rate even when the server
//   slows down, which avoids "coordinated omission". If k6 cannot keep up it
//   reports `dropped_iterations`: the load generator is then the bottleneck and
//   the latency numbers understate reality. Treat that run as invalid.
// - The first minute of `load` is a warm-up ramp. Do not judge it.
import http from 'k6/http';
import { check } from 'k6';

const BASE = __ENV.BASE;
const URL_PATH = __ENV.URL_PATH;
const PROFILE = __ENV.PROFILE || 'smoke';
const RATE = Number(__ENV.RATE || 50);
const HOLD = __ENV.HOLD || '3m';

// ---- Safety and input validation (runs once, before any request) ----------
if (!BASE || !URL_PATH) {
  throw new Error('BASE and URL_PATH are required (see header of k6-endpoint.js)');
}
if (!Number.isFinite(RATE) || RATE < 1) {
  throw new Error(`RATE must be a number >= 1, got "${__ENV.RATE}"`);
}
// Host must be exactly localhost / 127.0.0.1 / [::1]; "@" is rejected so that
// http://localhost:80@evil.example cannot slip through.
const LOCAL = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?(\/|$)/;
if (!LOCAL.test(BASE) && __ENV.ALLOW_REMOTE !== '1') {
  throw new Error(`Refusing non-local BASE "${BASE}". Set ALLOW_REMOTE=1 only for a dedicated perf environment.`);
}
if (BASE.includes('@')) {
  throw new Error('BASE must not contain credentials (user@host).');
}

// k6 stage targets must be whole numbers, at least 1.
const r = (x) => Math.max(1, Math.round(x));

const arrival = (stages) => ({
  executor: 'ramping-arrival-rate',
  startRate: 1,
  timeUnit: '1s',
  preAllocatedVUs: Math.min(50 + RATE, 1000),
  maxVUs: Math.min(200 + RATE * 4, 4000),
  stages,
});

const PROFILES = {
  // Does the script work at all? Always run first.
  smoke: { executor: 'constant-arrival-rate', rate: 5, timeUnit: '1s', duration: '30s', preAllocatedVUs: 10 },
  // Expected peak: warm-up ramp, hold, ramp down.
  load: arrival([
    { target: RATE, duration: '1m' },
    { target: RATE, duration: HOLD },
    { target: 0, duration: '20s' },
  ]),
  // Step up past the target until the SLO breaks, then check recovery.
  stress: arrival([
    { target: r(RATE * 0.5), duration: '45s' },
    { target: RATE, duration: '45s' },
    { target: r(RATE * 1.5), duration: '45s' },
    { target: r(RATE * 2), duration: '45s' },
    { target: r(RATE * 2.5), duration: '45s' },
    { target: r(RATE * 3), duration: '45s' },
    { target: 0, duration: '30s' }, // recovery
  ]),
  // Sudden burst, then back to normal: does it survive and recover?
  spike: arrival([
    { target: RATE, duration: '30s' },
    { target: r(RATE * 5), duration: '10s' },
    { target: r(RATE * 5), duration: '1m' },
    { target: RATE, duration: '10s' },
    { target: RATE, duration: '30s' },
  ]),
  // Long run at a sustainable rate: memory leaks, pool exhaustion, slow drift.
  soak: arrival([
    { target: RATE, duration: '2m' },
    { target: RATE, duration: __ENV.SOAK_FOR || '1h' },
    { target: 0, duration: '30s' },
  ]),
  // Timed sequential requests, for slow one-off actions.
  single: { executor: 'shared-iterations', vus: 1, iterations: Number(__ENV.ITERATIONS || 1), maxDuration: '60m' },
};

if (!PROFILES[PROFILE]) {
  throw new Error(`Unknown PROFILE "${PROFILE}". Use: ${Object.keys(PROFILES).join(' | ')}`);
}

export const options = {
  scenarios: { [PROFILE]: PROFILES[PROFILE] },
  thresholds: {
    http_req_failed: [`rate<${Number(__ENV.ERR_RATE || 0.001)}`],
    'http_req_duration{expected_response:true}': [
      `p(95)<${Number(__ENV.P95_MS || 300)}`,
      `p(99)<${Number(__ENV.P99_MS || 1500)}`,
    ],
  },
  summaryTrendStats: ['avg', 'min', 'med', 'p(90)', 'p(95)', 'p(99)', 'max'],
  discardResponseBodies: true,
};

const headers = Object.assign({ 'Content-Type': 'application/json' }, JSON.parse(__ENV.HEADERS || '{}'));

export default function () {
  const res = http.request(__ENV.METHOD || 'GET', `${BASE}${URL_PATH}`, __ENV.BODY || null, {
    headers,
    timeout: __ENV.TIMEOUT || '30s',
  });
  check(res, { '2xx': (res) => res.status >= 200 && res.status < 300 });
}
