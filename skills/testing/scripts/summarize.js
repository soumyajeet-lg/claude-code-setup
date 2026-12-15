#!/usr/bin/env node
// Turn one k6 run into plain numbers.
//
// Usage:
//   node summarize.js <label> <k6-summary.json> <k6-out.csv> [samples.csv] [p95-threshold-ms]
//
// Prints one markdown table row:
//   | run | requests | RPS avg | RPS held | p50 | p95 | p99 | max | errors | peak CPU | peak RAM | RAM drift | peak DB conns | breaking point |
//
// Definitions
//   "breaking point"  first 10 s window whose p95 > threshold or error rate > 1 %,
//                     confirmed by the next window also breaching. "held" is the
//                     highest RPS served inside the SLO before it.
//   Warm-up           the first WARMUP_WINDOWS windows (default 1 = 10 s) are ignored
//                     when looking for the breaking point (cold caches, JIT).
//   "RAM drift"       median RSS of the last quarter of samples vs the first quarter
//                     after warm-up. A steady upward drift in a soak run means a leak
//                     until proven otherwise.
//
// Exit codes: 0 = row printed, 2 = bad usage or unreadable input.
// Warnings go to stderr. A "load generator saturated" warning means the numbers are
// not trustworthy (see references/load-testing.md).
'use strict';
const fs = require('fs');
const readline = require('readline');

const args = process.argv.slice(2);
if (args.length < 3) {
  console.error('usage: node summarize.js <label> <k6-summary.json> <k6-out.csv> [samples.csv] [p95-threshold-ms]');
  process.exit(2);
}
const [label, summaryFile, csvFile, samplesFile, thrArg] = args;
const P95_LIMIT = Number(thrArg || 300);
const WARMUP_WINDOWS = Number(process.env.WARMUP_WINDOWS ?? 1);
if (!Number.isFinite(P95_LIMIT) || P95_LIMIT <= 0) {
  console.error(`invalid p95 threshold: ${thrArg}`);
  process.exit(2);
}

let sum;
try {
  sum = JSON.parse(fs.readFileSync(summaryFile, 'utf8'));
} catch (e) {
  console.error(`cannot read k6 summary ${summaryFile}: ${e.message}`);
  process.exit(2);
}
const m = sum.metrics || {};
const dur = m.http_req_duration || {};
// k6 summary-export is flat in new versions and nested under "values" in old ones.
const val = (o, k) => (o && (o[k] ?? (o.values && o.values[k]))) ?? null;
const ms = (x) => (x == null ? '-' : x >= 1000 ? `${(x / 1000).toFixed(2)} s` : `${Math.round(x)} ms`);

const pct = (arr, p) => {
  if (!arr.length) return null;
  const s = [...arr].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))];
};

// Stream the raw CSV (it can be gigabytes after a soak run) into 10-second windows.
async function readWindows() {
  const win = new Map(); // bucket -> { reqs, fails, durs[] }
  const rl = readline.createInterface({ input: fs.createReadStream(csvFile), crlfDelay: Infinity });
  let iName = -1, iTs = -1, iVal = -1;
  for await (const line of rl) {
    if (iName < 0) {
      const head = line.split(',');
      iName = head.indexOf('metric_name');
      iTs = head.indexOf('timestamp');
      iVal = head.indexOf('metric_value');
      if (iName < 0 || iTs < 0 || iVal < 0) throw new Error('unexpected k6 CSV header (need metric_name, timestamp, metric_value)');
      continue;
    }
    // Only the first columns are needed; they never contain commas.
    const c = line.split(',', iVal + 1);
    const name = c[iName];
    if (name !== 'http_reqs' && name !== 'http_req_duration' && name !== 'http_req_failed') continue;
    const b = Math.floor(Number(c[iTs]) / 10);
    let w = win.get(b);
    if (!w) win.set(b, (w = { reqs: 0, fails: 0, durs: [] }));
    const v = Number(c[iVal]);
    if (name === 'http_reqs') w.reqs += v;
    else if (name === 'http_req_failed') w.fails += v;
    else w.durs.push(v);
  }
  return [...win.entries()].sort((a, b) => a[0] - b[0]).map(([, w]) => ({
    rps: w.reqs / 10,
    p95: pct(w.durs, 95),
    err: w.reqs ? w.fails / w.reqs : 0,
  }));
}

function resourcePeaks() {
  const none = { cpu: '-', ram: '-', drift: '-', conns: '-' };
  if (!samplesFile || !fs.existsSync(samplesFile)) return none;
  const rows = fs.readFileSync(samplesFile, 'utf8').trim().split('\n').slice(1)
    .map((r) => r.split(',').map((x) => (x === '' ? null : Number(x))));
  if (!rows.length) return none;
  const out = { ...none };
  out.cpu = `${Math.max(...rows.map((r) => r[1] ?? 0)).toFixed(0)}%`;
  const rss = rows.map((r) => r[2]).filter((x) => x != null && !Number.isNaN(x));
  if (rss.length) {
    out.ram = `${Math.max(...rss)} MB`;
    const body = rss.slice(Math.min(30, Math.floor(rss.length / 4))); // skip warm-up samples
    if (body.length >= 8) {
      const q = Math.floor(body.length / 4);
      const first = pct(body.slice(0, q), 50);
      const last = pct(body.slice(-q), 50);
      if (first > 0) out.drift = `${last >= first ? '+' : ''}${(((last - first) / first) * 100).toFixed(1)}%`;
    }
  }
  const conns = rows.map((r) => r[3]).filter((x) => x != null && !Number.isNaN(x));
  if (conns.length) out.conns = String(Math.max(...conns));
  return out;
}

(async () => {
  let windows;
  try {
    windows = await readWindows();
  } catch (e) {
    console.error(`cannot read k6 CSV ${csvFile}: ${e.message}`);
    process.exit(2);
  }

  const bad = (w) => (w.p95 != null && w.p95 > P95_LIMIT) || w.err > 0.01;
  let held = 0;
  let brk = null;
  for (let i = WARMUP_WINDOWS; i < windows.length; i++) {
    if (bad(windows[i]) && windows[i + 1] && bad(windows[i + 1])) {
      brk = windows[i];
      break;
    }
    if (!bad(windows[i])) held = Math.max(held, windows[i].rps);
  }
  const last = windows[windows.length - 1];
  const recovered = brk && last && last.p95 != null && last.p95 <= P95_LIMIT && last.err <= 0.01;

  const dropped = val(m.dropped_iterations, 'count');
  if (dropped > 0) {
    console.error(`WARNING: load generator saturated: k6 dropped ${dropped} iterations. ` +
      'Latency is understated; lower RATE, add generator CPU, or run the generator on another machine.');
  }

  const res = resourcePeaks();
  const reqs = val(m.http_reqs, 'count');
  const rate = val(m.http_reqs, 'rate');
  const errRate = val(m.http_req_failed, 'value') ?? val(m.http_req_failed, 'rate');
  const breaking = process.env.PROFILE === 'single'
    ? 'n/a (timed single request)'
    : brk
      ? `broke at ~${Math.round(brk.rps)} RPS (p95 ${ms(brk.p95)}, errors ${(brk.err * 100).toFixed(1)}%), held ${Math.round(held)} RPS; ${recovered ? 'recovered' : 'did not recover'}`
      : `no break up to ${Math.round(held)} RPS`;

  console.log(
    `| ${label} | ${reqs ?? '-'} | ${rate != null ? rate.toFixed(1) : '-'} | ${Math.round(held)} | ${ms(val(dur, 'med'))} | ${ms(val(dur, 'p(95)'))} | ${ms(val(dur, 'p(99)'))} | ${ms(val(dur, 'max'))} | ${errRate != null ? (errRate * 100).toFixed(2) + '%' : '-'} | ${res.cpu} | ${res.ram} | ${res.drift} | ${res.conns} | ${breaking} |`,
  );
})();
