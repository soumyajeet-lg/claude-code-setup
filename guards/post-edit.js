#!/usr/bin/env node
// PostToolUse(Edit|Write|MultiEdit) check for every repo: linter on the lines that changed
// (pre-existing lint debt is ignored) plus convention hints. Never modifies files.
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { readInput, git, repoRoot, readJson } = require('./lib');

const input = readInput();
if (!input) process.exit(0);
const file = path.resolve(input.cwd || process.cwd(), (input.tool_input || {}).file_path || '');
if (!fs.existsSync(file)) process.exit(0);
const root = repoRoot(path.dirname(file));
if (!fs.existsSync(path.join(root, '.git')) || !file.startsWith(root + '/')) process.exit(0);
const rel = path.relative(root, file);
if (/(^|\/)(node_modules|dist|build|generated|vendor|\.next)\//.test(rel)) process.exit(0);
const isJs = /\.(ts|tsx|js|jsx|mjs|cjs)$/.test(rel);
const isPy = /\.py$/.test(rel);
if (!isJs && !isPy) process.exit(0);

// Changed line numbers vs HEAD (every line for an untracked file).
const changed = new Set();
const tracked = git(['ls-files', '--error-unmatch', rel], root) !== '';
if (!tracked) {
  const n = fs.readFileSync(file, 'utf8').split('\n').length;
  for (let i = 1; i <= n; i++) changed.add(i);
} else {
  for (const m of git(['diff', '-U0', 'HEAD', '--', rel], root).matchAll(/^@@ -\S+ \+(\d+)(?:,(\d+))? @@/gm)) {
    const start = +m[1];
    const len = m[2] === undefined ? 1 : +m[2];
    for (let i = start; i < start + len; i++) changed.add(i);
  }
}
if (!changed.size) process.exit(0);

function runJson(bin, args, env) {
  try {
    return JSON.parse(execFileSync(bin, args, { cwd: root, encoding: 'utf8', env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 32 << 20, timeout: 80000 }));
  } catch (e) {
    try {
      return JSON.parse(e.stdout);
    } catch {
      return null; // linter missing or crashed: never block on tool breakage
    }
  }
}

let errors = [];
let formatting = 0;
if (isJs) {
  const eslint = path.join(root, 'node_modules/.bin/eslint');
  const legacy = ['.eslintrc', '.eslintrc.js', '.eslintrc.cjs', '.eslintrc.json', '.eslintrc.yml', '.eslintrc.yaml'].some((f) => fs.existsSync(path.join(root, f)));
  const flat = ['eslint.config.js', 'eslint.config.mjs', 'eslint.config.cjs', 'eslint.config.ts'].some((f) => fs.existsSync(path.join(root, f)));
  if (fs.existsSync(eslint) && (legacy || flat)) {
    const res = runJson(eslint, ['--no-fix', '-f', 'json', rel], legacy && !flat ? { ESLINT_USE_FLAT_CONFIG: 'false' } : {});
    const msgs = ((res && res[0] && res[0].messages) || []).filter((m) => changed.has(m.line));
    errors = msgs.filter((m) => m.severity === 2 && m.ruleId !== 'prettier/prettier').map((m) => `${rel}:${m.line}:${m.column} ${m.ruleId || ''} ${m.message}`);
    formatting = msgs.filter((m) => m.ruleId === 'prettier/prettier').length;
  }
} else {
  let ruff = '';
  try {
    ruff = execFileSync('sh', ['-c', 'command -v ruff'], { encoding: 'utf8' }).trim();
  } catch {}
  if (ruff) {
    const res = runJson(ruff, ['check', '--output-format', 'json', rel]);
    errors = (res || []).filter((m) => changed.has(m.location.row)).map((m) => `${rel}:${m.location.row}:${m.location.column} ${m.code} ${m.message}`);
  }
}

const hints = [];
const src = fs.readFileSync(file, 'utf8');
const deps = Object.assign({}, readJson(path.join(root, 'package.json'), {}).dependencies);
const isTest = /\.(spec|test|e2e-spec)\.\w+$|(^|\/)(__tests__|tests?)\//.test(rel);
if (deps['@nestjs/core'] && !tracked) {
  if (/\.controller\.ts$/.test(rel) && !/@UseGuards\(/.test(src)) hints.push('New controller has no @UseGuards(...): every route is public. Add the auth guard unless that is intended.');
  if (/\.module\.ts$/.test(rel) && /controllers\s*:\s*\[\s*\w/.test(src) && git(['grep', '-l', 'MiddlewareConsumer', '--', 'src'], root) && !/configure\s*\(/.test(src)) {
    hints.push('Other modules in this repo apply middleware in configure(); this new module does not. Check whether it needs the same tenant/auth middleware.');
  }
}
if (!isTest && /^(src|app|lib)\//.test(rel) && /\.(service|controller|resolver|handler|repository|util|utils)\.(ts|js)$/.test(rel)) {
  const ext = path.extname(rel);
  const style = git(['ls-files', '*.spec' + ext], root) ? '.spec' : git(['ls-files', '*.test' + ext], root) ? '.test' : '';
  if (style && !fs.existsSync(file.replace(new RegExp(`\\${ext}$`), style + ext))) hints.push(`No ${path.basename(rel).replace(ext, style + ext)} next to this file. Add unit tests (happy path, validation, permission, not-found, edge cases).`);
}
if (/for\s*\([^)]*\)\s*\{[^}]*await\s+[\w.]*(db|database|prisma|repo|repository|model|knex|client)\w*\./is.test(added(src)) || /\.forEach\(\s*async/.test(added(src))) {
  hints.push('Possible N+1: a DB call inside a loop or forEach(async). Prefer one query with `in`, a scoped bulk write, or a transaction.');
}
if (/\.findMany\s*\(\s*\)|\.find\s*\(\s*\{\s*\}\s*\)|\.objects\.all\(\)(?!\[)/.test(added(src))) hints.push('Unbounded list query (no filter/pagination). Add take/limit + pagination for anything user-facing.');
if (formatting) hints.push(`${formatting} formatting issue(s) on changed lines: run the project formatter on ${rel}.`);

function added(text) {
  // Only consider lines that changed, so old code does not repeat the hint.
  return text.split('\n').filter((_, i) => changed.has(i + 1)).join('\n');
}

if (errors.length) {
  process.stdout.write(JSON.stringify({ decision: 'block', reason: `Lint errors on lines you just changed. Fix them before continuing:\n  ${errors.slice(0, 25).join('\n  ')}${hints.length ? '\n\nAlso:\n- ' + hints.join('\n- ') : ''}` }));
} else if (hints.length) {
  process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PostToolUse', additionalContext: 'Guard review notes:\n- ' + hints.join('\n- ') } }));
}
process.exit(0);
