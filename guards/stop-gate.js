#!/usr/bin/env node
// Stop gate for every repo. When code changed, Claude may not finish its turn until:
//   1. tsc --noEmit has no NEW errors (TypeScript repos),
//   2. related tests (jest --findRelatedTests / vitest related / changed pytest files) have no NEW failures,
//   3. new src services/controllers have a test file (when the repo uses that convention),
//   4. npm audit shows no high/critical issue when package files changed.
// "New" = not in this repo's baseline (record it with baseline.js). Without a baseline, only
// failures in changed test files and type errors in changed files block.
// Results are cached per diff, so an unchanged tree is not re-checked.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawnSync } = require('child_process');
const { readInput, git, repoRoot, repoStateDir, readJson } = require('./lib');

const MAX_BLOCKS = 3;
const input = readInput() || {};
const cwd = input.cwd || process.cwd();
const root = repoRoot(cwd);
if (!fs.existsSync(path.join(root, '.git'))) process.exit(0);
const dir = repoStateDir(root);
const stateFile = path.join(dir, `state-${input.session_id || 'default'}.json`);
let state = readJson(stateFile, {});
const save = () => fs.writeFileSync(stateFile, JSON.stringify(state));

const tracked = git(['diff', '--name-only', 'HEAD'], root).split('\n');
const untracked = git(['ls-files', '--others', '--exclude-standard'], root).split('\n').filter(Boolean);
const all = [...new Set([...tracked, ...untracked])].filter((f) => f && fs.existsSync(path.join(root, f)));
const IGNORE = /(^|\/)(node_modules|dist|build|generated|vendor|\.next|coverage)\//;
const code = all.filter((f) => /\.(ts|tsx|js|jsx|mjs|cjs|py)$/.test(f) && !IGNORE.test(f));
const pkgChanged = all.some((f) => /(^|\/)package(-lock)?\.json$/.test(f));
if (!code.length && !pkgChanged) process.exit(0);

const hash = crypto.createHash('sha1').update(git(['diff', 'HEAD'], root));
for (const f of untracked) {
  try {
    hash.update(f + fs.readFileSync(path.join(root, f)));
  } catch {}
}
const digest = hash.digest('hex');
if (state.passed === digest) process.exit(0);

const run = (cmd, args, timeout) => spawnSync(cmd, args, { cwd: root, encoding: 'utf8', timeout, maxBuffer: 64 << 20, env: { ...process.env, CI: 'true' } });
const bin = (name) => {
  const p = path.join(root, 'node_modules/.bin', name);
  return fs.existsSync(p) ? p : null;
};
const knownTests = readJson(path.join(dir, 'known-test-failures.json'), null);
const knownTsc = readJson(path.join(dir, 'known-tsc-errors.json'), null);
const isTestFile = (f) => /\.(spec|test|e2e-spec)\.\w+$|(^|\/)(__tests__|tests?)\/|(^|\/)test_[^/]*\.py$|_test\.py$/.test(f);
const changedSet = new Set(code);
const problems = [];
const notes = [];

// 1. TypeScript.
const tsChanged = code.filter((f) => /\.tsx?$/.test(f));
if (tsChanged.length && bin('tsc') && fs.existsSync(path.join(root, 'tsconfig.json'))) {
  const r = run(bin('tsc'), ['--noEmit', '-p', 'tsconfig.json'], 240000);
  if (r.error) notes.push('tsc timed out; type check skipped.');
  else {
    const errs = (r.stdout || '').split('\n').filter((l) => /error TS\d+/.test(l));
    const fresh = knownTsc
      ? errs.filter((l) => !knownTsc.includes(l.replace(/\(\d+,\d+\)/, '')))
      : errs.filter((l) => changedSet.has(l.split('(')[0]));
    if (fresh.length) problems.push(`TypeScript errors (new):\n  ${fresh.slice(0, 20).join('\n  ')}`);
  }
}

// 2. Related tests.
const failures = []; // "file :: test name"
let ran = 0;
const jsSrc = code.filter((f) => /\.(ts|tsx|js|jsx|mjs|cjs)$/.test(f));
const out = path.join(dir, `tests-${process.pid}.json`);
const readReport = () => {
  const rep = readJson(out, null);
  try {
    fs.unlinkSync(out);
  } catch {}
  return rep;
};
if (jsSrc.length && bin('jest')) {
  run(bin('jest'), ['--findRelatedTests', ...jsSrc, '--passWithNoTests', '--json', `--outputFile=${out}`, '--silent'], 480000);
  const rep = readReport();
  if (!rep) problems.push('Jest produced no report (crash or timeout). Run the related tests and fix them.');
  else {
    ran += rep.numTotalTests;
    for (const s of rep.testResults) {
      const f = path.relative(root, s.name);
      const failed = s.assertionResults.filter((a) => a.status === 'failed');
      if (!failed.length && s.status === 'failed') failures.push(`${f} :: (suite failed to run) ${(s.message || '').split('\n').find((l) => l.trim()) || ''}`);
      for (const a of failed) failures.push(`${f} :: ${a.fullName}`);
    }
  }
} else if (jsSrc.length && bin('vitest')) {
  run(bin('vitest'), ['related', ...jsSrc, '--run', '--passWithNoTests', '--reporter=json', `--outputFile=${out}`], 480000);
  const rep = readReport();
  if (!rep) problems.push('Vitest produced no report (crash or timeout). Run the related tests and fix them.');
  else {
    ran += rep.numTotalTests || 0;
    for (const s of rep.testResults || []) {
      const f = path.relative(root, s.name);
      for (const a of s.assertionResults || []) if (a.status === 'failed') failures.push(`${f} :: ${a.fullName}`);
    }
  }
}
const pyTests = code.filter((f) => f.endsWith('.py')).flatMap((f) => {
  if (isTestFile(f)) return [f];
  const b = path.basename(f, '.py');
  return git(['ls-files', `*test_${b}.py`, `*${b}_test.py`], root).split('\n').filter(Boolean);
});
if (pyTests.length) {
  const r = run('python3', ['-m', 'pytest', '-q', '-rf', '--no-header', ...new Set(pyTests)], 480000);
  if (r.status === 0 || r.status === 5) ran += 1;
  else if (/No module named pytest/.test(r.stderr || '')) notes.push('pytest not installed; Python tests skipped.');
  else for (const l of (r.stdout || '').split('\n')) if (/^FAILED /.test(l)) failures.push(l.replace(/^FAILED /, '').replace('::', ' :: '));
}
const freshFailures = knownTests ? failures.filter((f) => !knownTests.includes(f)) : failures.filter((f) => changedSet.has(f.split(' :: ')[0]));
if (freshFailures.length) problems.push(`Failing tests (new):\n  ${freshFailures.slice(0, 25).join('\n  ')}`);
if (!knownTests && failures.length > freshFailures.length) {
  notes.push(`${failures.length - freshFailures.length} failing test(s) in unchanged files were not blocked because this repo has no baseline. Record one on a clean tree: node ~/.claude/guards/global/baseline.js`);
}

// 3. New source files need tests (only where the repo already uses sibling test files).
for (const f of untracked.filter((u) => /^(src|app|lib)\/.*\.(service|controller|resolver|handler|repository)\.(ts|js)$/.test(u))) {
  const ext = path.extname(f);
  const style = git(['ls-files', '*.spec' + ext], root) ? '.spec' : git(['ls-files', '*.test' + ext], root) ? '.test' : '';
  if (style && !fs.existsSync(path.join(root, f.replace(new RegExp(`\\${ext}$`), style + ext)))) problems.push(`New file without unit tests: ${f}`);
}

// 4. Dependency audit.
if (pkgChanged && fs.existsSync(path.join(root, 'package-lock.json'))) {
  const r = run('npm', ['audit', '--omit=dev', '--audit-level=high', '--json'], 120000);
  try {
    const v = JSON.parse(r.stdout).metadata.vulnerabilities;
    if (v.high + v.critical > 0) problems.push(`npm audit: ${v.critical} critical, ${v.high} high vulnerabilities in production dependencies.`);
  } catch {}
}

if (!problems.length) {
  state = { passed: digest };
  save();
  process.stdout.write(JSON.stringify({ systemMessage: `Guard gate passed${ran ? ` (${ran} related tests)` : ''}.${notes.length ? ' ' + notes.join(' ') : ''}` }));
  process.exit(0);
}
state.blocks = input.stop_hook_active ? (state.blocks || 0) + 1 : 1;
save();
if (state.blocks > MAX_BLOCKS) {
  process.stdout.write(JSON.stringify({ systemMessage: `GUARD GATE STILL FAILING after ${MAX_BLOCKS} attempts. Do not ship this change:\n${problems.join('\n')}` }));
  process.exit(0);
}
process.stdout.write(
  JSON.stringify({
    decision: 'block',
    reason: `Guard gate: the change is not done yet. Fix these, or explain to the user why they cannot be fixed:\n${problems.join('\n\n')}${notes.length ? '\n\nNotes: ' + notes.join(' ') : ''}`,
  }),
);
process.exit(0);
