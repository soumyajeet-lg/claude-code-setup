// Patterns shared by bash-guard and write-guard (all repos, all stacks).

// Destructive SQL statements. ADD COLUMN / CREATE INDEX are intentionally absent.
const DESTRUCTIVE_SQL =
  /\b(?:drop\s+(?:table|database|schema|view|materialized\s+view|index|column|constraint|type|function|trigger|sequence|extension|role|user|owned|collection)\b|truncate(?:\s+table)?\s+["'`\w]|delete\s+from\b|alter\s+(?:table|database|schema|type|column|role|user|sequence|view|index)\b)/i;

// SQL inside a migration that loses data or breaks running code.
const RISKY_MIGRATION_SQL =
  /\b(drop\s+(table|column|index|constraint|type|schema|view|sequence)|truncate|delete\s+from|alter\s+column\s+[^;]*\b(type|set\s+not\s+null)\b|rename\s+(column|to)|alter\s+type\s+[^;]*\brename\b)/i;

// Redis / Mongo wipes.
const DATASTORE_WIPE = /\bflush(all|db)\b|\.dropDatabase\s*\(|\bdb\.\w+\.drop\s*\(/i;

// ORM calls that remove rows (Prisma, TypeORM, Sequelize, Mongoose, Knex, Django, ActiveRecord).
// Generic verbs (.delete/.remove/.destroy/.del) count only on a DB-looking receiver,
// so Map.delete, classList.remove or socket.destroy do not trigger.
const ORM_DELETE =
  /\.(deleteMany|deleteOne|findOneAndDelete|findByIdAndDelete|findOneAndRemove|destroy_all|delete_all)\b|\b\w*(db|database|prisma|repo|repository|model|knex|collection|manager|tx|trx|queryrunner|client)\w*(\.\w+)*\.(delete|remove|destroy|del)\s*\(|\.objects\.[^\n]*\.delete\s*\(/i;
// Whole-table deletes / updates: no filter at all.
const ORM_DELETE_ALL =
  /\.deleteMany\s*\(\s*(\)|\{\s*\}\s*\)|\{\s*where\s*:\s*\{\s*\}\s*\}\s*\))|\.destroy\s*\(\s*\{\s*(where\s*:\s*\{\s*\}\s*,?\s*)?truncate\s*:\s*true|\.objects\.all\(\)\.delete\(\)|\.(destroy_all|delete_all)\s*(\(\s*\))?\s*$|\b\w*repo(sitory)?\w*\.clear\s*\(\s*\)/im;
const ORM_UPDATE_ALL = /\.updateMany\s*\(\s*(\)|\{\s*\}\s*\)|\{\s*data\s*:|\{\s*where\s*:\s*\{\s*\}\s*,)|\.objects\.all\(\)\.update\(|\.update_all\s*\(/;

const RAW_UNSAFE = /\$(executeRawUnsafe|queryRawUnsafe)\s*\(|\bknex\.raw\s*\(/;
// Raw SQL assembled from strings: injection risk.
const RAW_INTERPOLATED =
  /\$(executeRawUnsafe|queryRawUnsafe)\s*\(\s*(`[^`]*\$\{|['"][^'"]*['"]\s*\+|[A-Za-z_][\w.]*\s*\+)|\b(query|execute|raw)\s*\(\s*`[^`]*\b(select|insert|update|delete)\b[^`]*\$\{|\bexecute\s*\(\s*f["'][^"']*\b(select|insert|update|delete)\b|\bexecute\s*\(\s*["'][^"']*\b(select|insert|update|delete)\b[^"']*["']\s*(%|\.format|\+)/i;
// DELETE FROM <table> immediately ending the statement, i.e. no WHERE.
const SQL_DELETE_NO_WHERE = /delete\s+from\s+(?:"[\w.]+"|'[\w.]+'|`[\w.]+`|[\w.]+)\s*(?:;|`|'|"|\)|$)/im;
const SQL_DROP_OR_TRUNCATE = /\b(drop\s+(table|database|schema|collection)|truncate(\s+table)?\s+["'`\w])/i;

const SECRETS = [
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /\bAKIA[0-9A-Z]{16}\b/,
  /\bAIza[0-9A-Za-z_-]{35}\b/,
  /\brzp_(live|test)_[A-Za-z0-9]{8,}/,
  /\bsk_(live|test)_[A-Za-z0-9]{16,}/,
  /\bxkeysib-[a-f0-9]{20,}/,
  /\bsk-(ant-)?[A-Za-z0-9_-]{20,}/,
  /\bgh[pousr]_[A-Za-z0-9]{30,}/,
  /\bxox[abpr]-[A-Za-z0-9-]{10,}/,
  /\b\w*(api[_-]?key|secret|password|passwd|token|private[_-]?key|auth[_-]?key|access[_-]?key)\w*["']?\s*[:=]\s*["'][A-Za-z0-9_\-\/+=.]{16,}["']/i,
  /\b(postgres(ql)?|mysql|mariadb|redis|rediss|amqp|mongodb(\+srv)?):\/\/[^\s:@/'"]+:[^\s@/'"]+@/i,
];

module.exports = {
  DESTRUCTIVE_SQL,
  RISKY_MIGRATION_SQL,
  DATASTORE_WIPE,
  ORM_DELETE,
  ORM_DELETE_ALL,
  ORM_UPDATE_ALL,
  RAW_UNSAFE,
  RAW_INTERPOLATED,
  SQL_DELETE_NO_WHERE,
  SQL_DROP_OR_TRUNCATE,
  SECRETS,
};
