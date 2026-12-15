#!/usr/bin/env node
// PreToolUse(Edit|Write|MultiEdit|NotebookEdit) guard for every repo.
// Judges only what the edit ADDS, so existing code never triggers it.
const fs = require('fs');
const path = require('path');
const { readInput, deny, ask, git, repoRoot, count, HOME } = require('./lib');
const P = require('./patterns');

const input = readInput();
if (!input) ask('Guard could not parse the hook input, so this edit needs a manual check.');
const ti = input.tool_input || {};
const cwd = input.cwd || process.cwd();
const file = path.resolve(cwd, ti.file_path || ti.notebook_path || '');
const base = path.basename(file);
// Nearest existing ancestor, so a file in a not-yet-created folder still maps to its repo.
let probe = path.dirname(file);
while (!fs.existsSync(probe) && probe !== path.dirname(probe)) probe = path.dirname(probe);
const root = repoRoot(probe);
const inRepo = file.startsWith(root + '/') && fs.existsSync(path.join(root, '.git'));
const rel = inRepo ? path.relative(root, file) : file;

let current = '';
try {
  current = fs.readFileSync(file, 'utf8');
} catch {}
const exists = fs.existsSync(file);
const tracked = inRepo && exists && git(['ls-files', '--error-unmatch', rel], root) !== '';

let added = '';
let removed = '';
if (input.tool_name === 'Write') {
  added = ti.content || '';
  removed = current;
} else if (input.tool_name === 'Edit') {
  added = ti.new_string || '';
  removed = ti.old_string || '';
} else if (input.tool_name === 'MultiEdit') {
  for (const e of ti.edits || []) {
    added += '\n' + (e.new_string || '');
    removed += '\n' + (e.old_string || '');
  }
} else {
  added = ti.new_source || '';
}
const introduces = (re) => count(added, re) > count(removed, re);
const asks = [];
const isTest = /(^|\/)(__tests__|tests?|spec|e2e)\/|\.(spec|test|e2e-spec)\.\w+$|_test\.(go|py)$|^test_.*\.py$/.test(rel);
const isMigration = /(^|\/)(migrations?|db\/migrate|alembic\/versions|migrate)\//.test(rel);

// ---------- protected files ----------
if (file.startsWith(path.join(HOME, '.claude/guards')) || /\/\.claude\/settings(\.local)?\.json$/.test(file) || file === path.join(HOME, '.claude/settings.json')) {
  deny('Claude may not edit the guard hooks or Claude settings. Change them yourself.');
}
if (/^\.env(\..+)?$/.test(base) && !/\.(example|sample|template)$/.test(base)) deny(`${base} holds secrets and is edited only by you.`);
if (isMigration && tracked && !/\.(md|txt)$/.test(base)) {
  deny(`${rel} is a committed migration and may already be applied on shared databases. Create a new migration instead.`);
}
if (/(^|\/)migration_lock\.toml$/.test(rel)) deny('migration_lock.toml is managed by Prisma.');
if (/(^|\/)generated\/prisma\//.test(rel)) deny('Generated Prisma client: regenerate it with `npx prisma generate` (ask first) instead of editing.');

// ---------- secrets (any file) ----------
for (const re of P.SECRETS) {
  if (introduces(re)) {
    const msg = `Edit adds what looks like a hardcoded secret or credentialed URL (${re.source.slice(0, 40)}…). Read it from the environment instead.`;
    if (isTest || /\.(example|sample|template|md)$/.test(base)) asks.push(msg + ' (Test/doc file: approve only if the value is fake.)');
    else deny(msg);
  }
}

// ---------- migrations / schema ----------
if (isMigration) {
  const risky = added.split(/;\s*/).filter((s) => P.RISKY_MIGRATION_SQL.test(s)).map((s) => s.trim().replace(/\s+/g, ' ').slice(0, 140));
  const orm = added.match(/\b(RemoveField|DeleteModel|AlterField|RenameField|RenameModel|remove_column|drop_table|rename_column|change_column|dropColumn|dropTable|renameColumn|removeColumn|op\.drop_\w+|op\.alter_column)\b/g) || [];
  if (risky.length || orm.length) {
    asks.push(`New migration ${rel} loses data or breaks running code:\n  - ${[...risky, ...new Set(orm)].join('\n  - ')}\nIt runs on every environment that deploys it; running app instances keep the old schema until restarted.`);
  }
}
if (/(^|\/)schema\.prisma$/.test(rel)) {
  const norm = (t) => new Set(t.split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('//')));
  const after = norm(added);
  const gone = [...norm(removed)].filter((l) => !after.has(l) && /^(model|enum|view)\s+\w+|^\w+\s+[\w\[\]?]+/.test(l));
  if (gone.length) asks.push(`schema.prisma: model/field lines removed or changed:\n  - ${gone.slice(0, 20).join('\n  - ')}\nA removed or retyped field becomes a column removal/retype in the next migration (data loss).`);
}

// ---------- infrastructure / dependencies ----------
if (/(^|\/)(\.github\/workflows\/|\.gitlab-ci\.ya?ml$|Jenkinsfile$|\.circleci\/|bitbucket-pipelines\.yml$|azure-pipelines\.yml$)/.test(rel)) asks.push(`Edits CI/CD (${rel}). Pipelines can deploy and run with production credentials.`);
if (/(^|\/)(Dockerfile[\w.-]*|docker-compose[\w.-]*\.ya?ml|compose\.ya?ml)$|\.tf$|\.tfvars$|(^|\/)(k8s|kubernetes|helm|charts|deploy|infra)\//.test(rel)) asks.push(`Edits container/infrastructure config (${rel}).`);
if (/(^|\/)(package\.json|requirements[\w-]*\.txt|pyproject\.toml|go\.mod|Cargo\.toml|Gemfile|composer\.json)$/.test(rel)) asks.push(`Edits dependencies or project scripts (${rel}).`);
if (/(^|\/)(package-lock\.json|yarn\.lock|pnpm-lock\.yaml|poetry\.lock|Cargo\.lock|Gemfile\.lock|go\.sum)$/.test(rel)) asks.push('Hand-editing a lockfile. Let the package manager regenerate it instead.');

// ---------- code ----------
if (inRepo && /\.(ts|tsx|js|jsx|mjs|cjs|py|rb|go|java|kt|php|cs|sql|sh)$/.test(base)) {
  const strict = (msg) => (isTest ? asks.push(msg + ' (Test file: approve only for test-database cleanup.)') : deny(msg));
  if (introduces(P.ORM_DELETE_ALL)) strict('A delete with no filter removes every row in the table. Add an explicit where clause.');
  if (introduces(P.ORM_UPDATE_ALL)) strict('A bulk update with no filter rewrites every row in the table. Add an explicit where clause.');
  if (introduces(P.DATASTORE_WIPE)) strict('Code may not wipe a Redis/Mongo data store.');
  if (!isMigration) {
    if (introduces(P.SQL_DROP_OR_TRUNCATE)) strict('Application code may not remove or empty tables. Schema changes go through a migration.');
    if (introduces(P.SQL_DELETE_NO_WHERE)) strict('A raw SQL row delete without WHERE removes every row. Blocked.');
  }
  if (introduces(P.RAW_INTERPOLATED)) deny('Raw SQL built with string interpolation or concatenation is a SQL injection risk. Use parameters/placeholders (tagged $queryRaw, ?, %s with params).');
  if (introduces(P.ORM_DELETE)) {
    const lines = added.split('\n').filter((l) => P.ORM_DELETE.test(l)).map((l) => l.trim().slice(0, 140));
    asks.push(`Edit adds delete call(s) in ${rel}:\n  - ${lines.slice(0, 10).join('\n  - ')}\nCheck: filter is scoped (id + tenant/owner), soft-delete is not expected, related rows/cascades are handled.`);
  }
  if (introduces(/delete\s+from\b/i) && !isMigration) asks.push(`Edit adds a raw SQL row delete in ${rel}. Check the WHERE clause and tenant scoping.`);
  if (introduces(/\balter\s+(table|column)\b|\bdrop\s+(column|index|constraint)\b/i) && !isMigration) asks.push(`Edit adds raw DDL in application code (${rel}). Schema changes belong in a migration.`);
  if (introduces(P.RAW_UNSAFE)) asks.push('Edit adds an unsafe raw query API. Confirm every value is passed as a parameter.');

  // Repo conventions that can be detected from the repo itself.
  if (!isTest && /\.ts$/.test(base)) {
    const dbService = ['src/database/database.service.ts', 'src/prisma/prisma.service.ts'].find((f) => fs.existsSync(path.join(root, f)));
    if (dbService && introduces(/new\s+PrismaClient\s*\(/) && !rel.endsWith(path.basename(dbService))) {
      deny(`This repo injects ${path.basename(dbService, '.ts')} for DB access; do not instantiate PrismaClient.`);
    }
    let schema = '';
    try {
      schema = fs.readFileSync(path.join(root, 'prisma/schema.prisma'), 'utf8');
    } catch {}
    if (/generator\s+client\s*\{[^}]*\boutput\s*=/.test(schema) && introduces(/from\s+['"]@prisma\/client['"]/)) {
      deny('This repo generates the Prisma client to a custom output path; import from there, not from the default client package.');
    }
  }
}

if (asks.length) ask(asks.join('\n• '));
process.exit(0);
