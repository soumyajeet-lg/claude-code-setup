#!/usr/bin/env node
// PreToolUse(Bash) guard for every repo: blocks destructive commands, asks before risky ones.
const path = require('path');
const { readInput, deny, ask, git, repoRoot, envDataHosts, describeHosts, readJson, workflowsForBranch } = require('./lib');
const P = require('./patterns');

const input = readInput();
if (!input) ask('Guard could not parse the hook input, so this command needs a manual check.');
const cmd = (input.tool_input && input.tool_input.command) || '';
const cwd = input.cwd || process.cwd();
if (!cmd.trim()) process.exit(0);
const root = repoRoot(cwd);

const asks = [];
const has = (re) => re.test(cmd);
// Same command without harmless stderr/stdout plumbing, so "2>/dev/null" is not a write.
const cmdW = cmd.replace(/\d?>&\d|&?\d?>\s*\/dev\/null/g, ' ');
const isLocal = (s) => /^(https?:\/\/)?(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])([:/]|$)/i.test(s);
const urls = cmd.match(/https?:\/\/[^\s'"]+/gi) || [];
const remoteUrls = urls.filter((u) => !isLocal(u));
const segments = cmd.split(/&&|\|\||;|\||\n/).map((s) => s.trim()).filter(Boolean);
const firstWords = segments.map((s) => s.replace(/^(sudo\s+|time\s+|env\s+(\w+=\S+\s+)*|\w+=\S+\s+)*/, '').split(/\s+/)[0]);
const runs = (name) => firstWords.some((w) => w === name || w.endsWith('/' + name));
const hosts = envDataHosts(root);
const remoteHosts = hosts.filter((h) => !h.local);
const hostNote = `Data stores in .env: ${describeHosts(hosts)}.`;

// ---------- self-protection ----------
const GUARD_PATHS = /(\.claude\/settings(\.local)?\.json|\.claude\/guards|disableAllHooks|disableBypassPermissionsMode|allowManagedHooksOnly)/;
const WRITE_OPS = /(>|\btee\b|\bsed\s+(-\w*\s+)*-i|\bperl\s+-\w*i|\bmv\b|\bcp\b|\brm\b|\bln\b|\bchmod\b|\btruncate\b|\bpython3?\b|\bnode\s+-e|\bdd\b|\binstall\b)/;
if (GUARD_PATHS.test(cmdW) && WRITE_OPS.test(cmdW)) {
  deny('Changing the guard hooks or Claude settings from a shell command is blocked. Edit them yourself if they need to change.');
}

// ---------- databases ----------
const DB_RUNNER =
  /\b(psql|pgcli|pg_dump|pg_restore|mysql|mariadb|sqlite3|mongo|mongosh|redis-cli|sqlcmd|cqlsh|prisma\s+(db|migrate)|node|ts-node|tsx|bun|deno|python3?|ruby|rails|bash|sh|zsh|docker\s+(compose\s+)?exec|kubectl\s+exec|ssh)\b|\$executeRaw|\$queryRaw|<<|\.sql\b/i;
if (P.DESTRUCTIVE_SQL.test(cmd) && (DB_RUNNER.test(cmd) || />|\btee\b/.test(cmdW))) {
  deny('Destructive SQL (row deletes, dropping, truncating or altering tables) is never run from Claude. Write a reviewed migration or run it yourself.');
}
if (P.DATASTORE_WIPE.test(cmd)) deny('Wiping a Redis/Mongo data store is blocked.');
if (has(/\bdropdb\b|pg_restore\b[^|;&]*(--clean|\s-c\b)/)) deny('Dropping or overwriting a database is blocked.');
if (has(/prisma\s+migrate\s+reset|prisma\s+db\s+push|--accept-data-loss|--force-reset/)) {
  deny('prisma migrate reset / db push / data-loss flags can remove tables or columns. Use `prisma migrate dev --create-only` and review the SQL.');
}
if (has(/manage\.py\s+(flush|reset_db|sqlflush)|\brails\s+db:(drop|reset|purge|schema:load|setup)|\brake\s+db:(drop|reset|purge)|sequelize(-cli)?\s+db:drop|typeorm\S*\s+schema:drop|knex\s+migrate:rollback\s+--all|drizzle-kit\s+drop|\bflyway\s+clean|\bliquibase\s+drop-all/)) {
  deny('This command wipes or resets a database. Blocked.');
}
const MIGRATE =
  /prisma\s+migrate\s+(deploy|dev|resolve)|manage\.py\s+migrate|\b(rails|rake)\s+db:(migrate|rollback)|alembic\s+(upgrade|downgrade)|knex\s+migrate:|sequelize(-cli)?\s+db:migrate|typeorm\S*\s+migration:(run|revert)|drizzle-kit\s+(push|migrate)|\bflyway\s+migrate|\bliquibase\s+update|\bgoose\s+(up|down)|\bmigrate\s+-path/;
if (has(MIGRATE)) asks.push(`Applies database migrations. ${hostNote} Schema changes cannot be undone by reverting code.`);

// npm scripts that run migrations or touch the DB.
const scripts = readJson(path.join(root, 'package.json'), {}).scripts || {};
for (const m of cmd.matchAll(/\b(?:npm|pnpm|yarn|bun)\s+(?:run\s+)?([\w:.-]+)/g)) {
  const body = scripts[m[1]];
  if (body && /migrate|db\s+push|db:push|seed|prisma\s+db|knex|sequelize/.test(body)) {
    asks.push(`"${m[1]}" runs \`${body.slice(0, 120)}\`, which changes the database. ${hostNote}`);
  }
}
if (has(/prisma\s+(generate|db\s+(seed|execute|pull)|studio)/)) asks.push('Prisma generate/seed/execute/pull/studio regenerates files or reads/edits the database.');

const STARTS_APP =
  /\b(npm|pnpm|yarn|bun)\s+(run\s+)?(start|dev|serve|start:\w+)\b|\bnode\s+(dist|build)\/|\bnest\s+start|manage\.py\s+runserver|\brails\s+(s|server)\b|\buvicorn\b|\bgunicorn\b|\bflask\s+run|\bdocker\s+(compose\s+)?up\b/;
if (has(STARTS_APP) && remoteHosts.length) {
  asks.push(`Starts the app against REMOTE data stores (${describeHosts(remoteHosts)}). Background workers, crons and queues will run for real.`);
}
for (const tool of ['psql', 'pgcli', 'mysql', 'mariadb', 'sqlite3', 'mongo', 'mongosh', 'redis-cli', 'sqlcmd', 'cqlsh']) {
  if (runs(tool)) asks.push(`${tool} opens a live data store session. ${hostNote}`);
}

// ---------- git ----------
if (has(/\bgit\s+push\b[^|;&]*(\s-f\b|--force|\s\+[\w/]+)/)) deny('Force push is blocked. It rewrites shared history.');
if (has(/\bgit\s+push\b[^|;&]*(--delete|\s:[\w/])/)) deny('Deleting remote branches is blocked.');
if (has(/\bgit\s+reset\b[^|;&]*--hard/)) deny('git reset --hard discards uncommitted work. Blocked.');
if (has(/\bgit\s+clean\b[^|;&]*-\w*f/)) deny('git clean -f deletes untracked files. Blocked.');
if (has(/\bgit\s+branch\b[^|;&]*\s-D\b/)) deny('git branch -D force-deletes unmerged work. Blocked.');
if (has(/\bgit\s+(checkout|restore)\s+(--\s+)?\.(\s|$)|\bgit\s+checkout\s+--\s/)) deny('Discarding working-tree changes is blocked.');
if (has(/\bgit\s+(filter-branch|filter-repo)\b/)) deny('History rewriting is blocked.');
if (has(/\bgit\s+stash\s+(drop|clear)\b/)) deny('Dropping stashes loses work. Blocked.');

const branch = git(['rev-parse', '--abbrev-ref', 'HEAD'], cwd) || 'unknown';
const PROTECTED = /^(main|master|prod|production|staging|stage|release|develop|development)$/;
function deployNote(b) {
  const wf = workflowsForBranch(root, b);
  const ci = wf.length ? `CI on push to "${b}": ${wf.join(', ')}.` : `No GitHub workflow found that runs on push to "${b}".`;
  return PROTECTED.test(b) ? `"${b}" is a shared/protected branch. ${ci}` : ci;
}
if (has(/\bgit\s+commit\b/)) {
  const staged = git(['diff', '--cached', '--name-only'], cwd).split('\n').filter(Boolean);
  const amend = has(/--amend/) ? ' --amend REWRITES the last commit; if it was pushed, publishing it needs a force push (blocked).' : '';
  const direct = PROTECTED.test(branch) ? ` Committing DIRECTLY on ${branch}; the usual flow is a feature branch + PR.` : '';
  asks.push(
    `git commit on "${branch}". Staged: ${staged.length} file(s)${staged.length ? ': ' + staged.slice(0, 15).join(', ') + (staged.length > 15 ? ' …' : '') : ''} (a "git add" in this same command is not counted yet).${direct}${amend} Creates a local commit only. Approve only if you asked for this commit.`,
  );
}
if (has(/\bgit\s+push\b/)) {
  const m = cmd.match(/\bgit\s+push\s+((?:-\S+\s+)*)(\S+)?\s*(\S+)?/);
  const remote = (m && m[2] && !m[2].startsWith('-') && m[2]) || 'origin';
  let target = (m && m[3]) || branch;
  if (target.includes(':')) target = target.split(':')[1];
  if (target === 'HEAD') target = branch;
  const ahead = git(['rev-list', '--count', `${remote}/${target}..HEAD`], cwd) || 'unknown (new remote branch?)';
  const log = git(['log', '--oneline', '-5', `${remote}/${target}..HEAD`], cwd);
  asks.push(
    `git push to ${remote}/${target}. Commits being published: ${ahead}.${log ? ' Latest: ' + log.split('\n').join(' | ') + '.' : ''} ${deployNote(target)} Pushed code is visible to the team and cannot be quietly withdrawn. Approve only if you asked for this push.`,
  );
}
if (has(/\bgit\s+(merge|rebase|cherry-pick|revert|tag|reset|rm|mv|update-ref|switch\s+-C|checkout\s+-B)\b/)) {
  asks.push('This git command rewrites branch state or removes/moves tracked files.');
}

// ---------- hosted services ----------
if (has(/\bgh\s+repo\s+(delete|archive|rename)\b/)) deny('Deleting, archiving or renaming a repository is blocked.');
if (has(/\bgh\s+(pr\s+(create|merge|close|edit|reopen|review|comment|ready)|release|workflow\s+(run|enable|disable)|run\s+(rerun|cancel|delete)|issue\s+(create|close|edit|delete|comment|transfer)|secret|variable|label|repo\s+edit)\b/)) {
  asks.push(`GitHub action visible to the team (PR / issue / release / workflow).${has(/\bgh\s+workflow\s+run\b/) ? ' "gh workflow run" can trigger a deploy.' : ''}`);
}
if (has(/\bgh\s+api\b/) && has(/(-X|--method)\s*(POST|PUT|PATCH|DELETE)|\s-(f|F)\s|--field|--raw-field|--input/i)) asks.push('gh api call that writes to GitHub.');
if (has(/\bglab\s+(mr|issue|release|ci)\s+(create|merge|close|delete|run)/)) asks.push('GitLab action visible to the team.');

// ---------- cloud / infra ----------
if (has(/\bterraform\s+destroy|\bpulumi\s+destroy|\baws\s+s3\s+(rm\b[^|;&]*--recursive|rb\b)|\bgsutil\s+(-m\s+)?rm\s+-r|\bgcloud\s+projects\s+delete|\bkubectl\s+delete\s+(ns|namespace|namespaces|pv|pvc|persistentvolume\w*)\b/)) {
  deny('Destroying cloud infrastructure, buckets or namespaces is blocked.');
}
if (
  has(
    /\bterraform\s+(apply|import|state\s+(rm|mv))|\bpulumi\s+up|\bkubectl\s+(apply|delete|scale|rollout|patch|replace|edit|drain|cordon)|\bhelm\s+(install|upgrade|uninstall|rollback)|\b(aws|gcloud|az|doctl)\s+[^|;&]*\b(delete|terminate|remove|put|update|create|deploy|run-instances)\b|\b(vercel|netlify)\b[^|;&]*--prod|\bfirebase\s+deploy|\bfly(ctl)?\s+deploy|\bheroku\s+\S+|\bserverless\s+deploy|\bsls\s+deploy|\beas\s+(submit|update)|\bdocker\s+push|\bfastlane\b/,
  )
) {
  asks.push('Changes cloud infrastructure or deploys/publishes something.');
}

// ---------- packages ----------
if (has(/\b(npm|pnpm|yarn|bun)\s+publish\b|\btwine\s+upload|\bcargo\s+publish|\bgem\s+push/)) deny('Publishing packages is blocked.');
if (
  has(/\b(npm|pnpm|yarn|bun)\s+(i|install|add)\s+[^-\s]/) ||
  has(/\b(npm|pnpm|yarn|bun)\s+(uninstall|remove|rm|un|update|up|upgrade|dedupe|prune)\b/) ||
  has(/\bnpm\s+audit\s+fix\b|\bpip3?\s+install\s+[^-\s]|\bpoetry\s+(add|remove|update)|\buv\s+(add|remove|pip\s+install)|\bcargo\s+(add|remove|update)|\bgo\s+get\b|\bgem\s+install|\bbundle\s+(add|update)|\bcomposer\s+(require|remove|update)/)
) {
  asks.push('Changes dependencies. New packages are a supply-chain risk; check the exact name, maintainer and download count.');
}

// ---------- network ----------
const mutatingHttp = /(-X\s*|--request\s+)(POST|PUT|PATCH|DELETE)|\s(-d|--data[\w-]*|-F|--form|--json|-T|--upload-file)\s/i;
if ((runs('curl') || runs('wget') || runs('http') || runs('xh')) && mutatingHttp.test(cmd) && remoteUrls.length) {
  asks.push(`Sends a write request to ${remoteUrls.join(', ')}.`);
}
if (has(/\b(curl|wget)\b[^|]*\|\s*(sudo\s+)?(ba|z)?sh\b/)) asks.push('Downloads and executes a remote script.');
const LOAD_TOOLS = ['k6', 'autocannon', 'artillery', 'ab', 'wrk', 'hey', 'vegeta', 'locust', 'loadtest', 'bombardier', 'jmeter', 'gatling'];
if (LOAD_TOOLS.some(runs)) {
  if (remoteUrls.length) deny(`Load/stress tests may only target localhost. Remote target: ${remoteUrls.join(', ')}.`);
  asks.push(`Starts a load/stress test (localhost).${remoteHosts.length ? ` The local app may be pointed at remote data stores (${describeHosts(remoteHosts)}).` : ''}`);
}
if (['ssh', 'scp', 'rsync', 'sftp'].some(runs)) asks.push('Connects to, or copies files to/from, a remote host.');

// ---------- filesystem ----------
if (has(/\b(shred|mkfs\w*|wipefs)\b|\bdd\b[^|;&]*\bof=\/dev\//)) deny('Disk-wiping commands are blocked.');
if (has(/\bdocker\s+(compose\s+)?down\b[^|;&]*(-v\b|--volumes)|\bdocker\s+(volume\s+(rm|prune)|system\s+prune)/)) deny('Removing Docker volumes deletes database data. Blocked.');
if (has(/\bdocker\s+(compose\s+)?(down|stop|kill|rm|restart)\b/)) asks.push('Stops or removes Docker containers.');

const topLevel = new Set(git(['ls-files'], root).split('\n').filter((f) => f.includes('/')).map((f) => f.split('/')[0]));
for (const seg of segments) {
  const s = seg.replace(/^sudo\s+/, '');
  const isRm = /^rm\s/.test(s);
  if (!isRm && !/\bfind\b[^|;&]*(-delete|-exec\s+rm)/.test(s) && !/^git\s+rm\s/.test(s)) continue;
  const targets = s.split(/\s+/).slice(1).filter((t) => !t.startsWith('-'));
  const inScratch = (t) => /^\/tmp\/claude-/.test(t);
  if (isRm && /\s-\w*[rR]|\s--recursive/.test(s)) {
    const danger = targets.find((t) => {
      if (/^(\/|~|\$HOME|\.|\.\.|\*|\.\/\*|\.git)\/?$/.test(t)) return true;
      const abs = path.resolve(cwd, t.replace(/^~/, process.env.HOME));
      if (abs === root || abs === process.env.HOME || (abs.split('/').length <= 3 && !inScratch(abs))) return true;
      return path.dirname(abs) === root && topLevel.has(path.basename(abs));
    });
    if (danger) deny(`Recursive delete of a protected path (${danger}) is blocked.`);
  }
  if (targets.length && targets.every(inScratch)) continue;
  asks.push(`Deletes files: ${seg.slice(0, 160)}. Untracked or uncommitted files cannot be recovered with git.`);
}
if (has(/\b(chmod|chown)\s+-\w*R|\bchmod\s+(-\w+\s+)*0?777\b/)) asks.push('Broad permission/ownership change.');
if (runs('sudo')) asks.push('Runs with root privileges.');

// ---------- secrets ----------
if (
  has(/\b(cat|less|more|head|tail|bat|nl|strings|grep|rg|sed|awk|cp|scp|base64|xxd|od|source)\b[^|;&]*(^|[\s/'"=])\.env(?!\.example|\.sample|\.template)(\.\w+)?\b/) ||
  has(/~\/\.(ssh|aws|gnupg|kube|docker)\/|\/\.npmrc\b|\/\.pypirc\b|id_(rsa|ed25519)\b(?!\.pub)/)
) {
  asks.push('Reads a secrets file (.env, SSH/cloud credentials), which puts secrets into the transcript.');
}

if (asks.length) ask(asks.join('\n• '));
process.exit(0);
