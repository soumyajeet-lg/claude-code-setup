#!/usr/bin/env node
// Record the tests and type errors that ALREADY fail in this repo, so the Stop gate
// blocks only on new ones. Run from inside the repo, ideally on a clean tree:
//   node ~/.claude/guards/global/baseline.js
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { git, repoRoot, repoStateDir } = require('./lib');

const root = repoRoot(process.cwd());
const dir = repoStateDir(root);
if (git(['status', '--porcelain'], root)) console.warn('Warning: uncommitted changes present; failures they cause will be treated as pre-existing.');
const bin = (n) => (fs.existsSync(path.join(root, 'node_modules/.bin', n)) ? path.join(root, 'node_modules/.bin', n) : null);
const run = (c, a) => spawnSync(c, a, { cwd: root, encoding: 'utf8', maxBuffer: 256 << 20, env: { ...process.env, CI: 'true' }, stdio: ['ignore', 'pipe', 'pipe'] });

if (bin('tsc') && fs.existsSync(path.join(root, 'tsconfig.json'))) {
  const errs = (run(bin('tsc'), ['--noEmit', '-p', 'tsconfig.json']).stdout || '').split('\n').filter((l) => /error TS\d+/.test(l)).map((l) => l.replace(/\(\d+,\d+\)/, ''));
  fs.writeFileSync(path.join(dir, 'known-tsc-errors.json'), JSON.stringify(errs, null, 1));
  console.log(`tsc: ${errs.length} existing error(s) recorded`);
}
const out = path.join(dir, 'baseline-report.json');
let failures = null;
if (bin('jest')) {
  run(bin('jest'), ['--json', `--outputFile=${out}`, '--silent']);
} else if (bin('vitest')) {
  run(bin('vitest'), ['run', '--reporter=json', `--outputFile=${out}`]);
}
try {
  const rep = JSON.parse(fs.readFileSync(out, 'utf8'));
  fs.unlinkSync(out);
  failures = [];
  for (const s of rep.testResults || []) {
    const f = path.relative(root, s.name);
    const failed = (s.assertionResults || []).filter((a) => a.status === 'failed');
    if (!failed.length && s.status === 'failed') failures.push(`${f} :: (suite failed to run) ${(s.message || '').split('\n').find((l) => l.trim()) || ''}`);
    for (const a of failed) failures.push(`${f} :: ${a.fullName}`);
  }
} catch {}
if (failures) {
  fs.writeFileSync(path.join(dir, 'known-test-failures.json'), JSON.stringify(failures, null, 1));
  console.log(`tests: ${failures.length} existing failure(s) recorded`);
} else {
  console.log('tests: no jest/vitest report (no JS test runner, or it crashed); test baseline not recorded');
}
console.log(`baseline stored in ${dir}`);
