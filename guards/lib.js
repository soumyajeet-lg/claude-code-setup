// Shared helpers for the global Claude Code guard hooks.
// Hooks read one JSON object on stdin and answer with JSON on stdout.
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const GUARD_DIR = __dirname;
const HOME = process.env.HOME;

function readInput() {
  try {
    return JSON.parse(fs.readFileSync(0, 'utf8') || '{}');
  } catch {
    return null;
  }
}

function preToolDecision(decision, reason) {
  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: decision, permissionDecisionReason: reason },
    }),
  );
  process.exit(0);
}
const deny = (reason) => preToolDecision('deny', `[GUARD BLOCKED] ${reason}`);
const ask = (reason) => preToolDecision('ask', `[GUARD CONFIRM] ${reason}`);

function git(args, cwd) {
  try {
    return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return '';
  }
}

const repoRoot = (cwd) => git(['rev-parse', '--show-toplevel'], cwd) || cwd;

// Per-repo state (baselines, gate cache) lives outside the repo.
function repoStateDir(root) {
  const dir = path.join(GUARD_DIR, 'repos', root.replace(/[^\w.-]+/g, '_'));
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function readEnv(root) {
  for (const f of ['.env', '.env.local', '.env.development']) {
    try {
      return fs.readFileSync(path.join(root, f), 'utf8');
    } catch {}
  }
  return '';
}

// Hosts of database-like URLs in .env, credentials stripped. [{key, host, local}]
function envDataHosts(root) {
  const out = [];
  for (const m of readEnv(root).matchAll(/^\s*([\w.-]+)\s*=\s*["']?((?:postgres(?:ql)?|mysql|mariadb|mongodb(?:\+srv)?|redis|rediss|amqp|sqlserver):\/\/[^\s"']+)/gim)) {
    try {
      const u = new URL(m[2]);
      out.push({ key: m[1], host: `${u.hostname}${u.port ? ':' + u.port : ''}${u.pathname.length > 1 ? u.pathname : ''}`, local: /^(localhost|127\.0\.0\.1|0\.0\.0\.0|::1|db|postgres|redis|mysql|mongo)$/.test(u.hostname) });
    } catch {}
  }
  return out;
}
const describeHosts = (hosts) => (hosts.length ? hosts.map((h) => `${h.key} -> ${h.host}`).join(', ') : 'no database URL found in .env');

function readJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return fallback;
  }
}

const count = (text, re) => (text.match(new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags + 'g')) || []).length;

// Which CI workflow files run on a push to this branch (rough YAML scan).
function workflowsForBranch(root, branch) {
  const dir = path.join(root, '.github/workflows');
  let files = [];
  try {
    files = fs.readdirSync(dir).filter((f) => /\.ya?ml$/.test(f));
  } catch {
    return [];
  }
  const hits = [];
  for (const f of files) {
    const y = fs.readFileSync(path.join(dir, f), 'utf8');
    const push = y.match(/\bpush:\s*\n((?:[ \t]+.*\n?)*)/);
    if (!push) continue;
    const block = push[1];
    const listed = [...block.matchAll(/branches:\s*\[([^\]]*)\]|branches:\s*\n((?:\s*-\s*.+\n?)*)/g)]
      .map((m) => (m[1] || m[2] || '').split(/[,\n]/).map((s) => s.replace(/[-'"\s]/g, '')).filter(Boolean))
      .flat();
    if (!listed.length || listed.includes(branch) || listed.some((b) => b.includes('*') && new RegExp('^' + b.replace(/\*+/g, '.*') + '$').test(branch))) {
      hits.push(f + (/deploy|release|publish|prod/i.test(f + y.slice(0, 400)) ? ' (looks like a deploy)' : ''));
    }
  }
  return hits;
}

module.exports = { GUARD_DIR, HOME, readInput, deny, ask, git, repoRoot, repoStateDir, readEnv, envDataHosts, describeHosts, readJson, count, workflowsForBranch };
