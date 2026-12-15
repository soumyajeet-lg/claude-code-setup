#!/usr/bin/env node
// Merge claude/settings.example.json into a settings.json without losing anything already there.
//   node scripts/merge-settings.js <example.json> <target.json> [--dry-run]
// Adds missing hooks, permission rules and autoMode rules. Never removes or overwrites existing
// entries. Exits non-zero (and writes nothing) if the target is not valid JSON.
const fs = require('fs');

const [, , examplePath, targetPath, flag] = process.argv;
if (!examplePath || !targetPath) {
  console.error('usage: node merge-settings.js <example.json> <target.json> [--dry-run]');
  process.exit(2);
}
const dry = flag === '--dry-run';

const read = (file, fallback) => {
  if (!fs.existsSync(file)) return fallback;
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (e) {
    console.error(`${file} is not valid JSON (${e.message}). Fix it first; nothing was changed.`);
    process.exit(1);
  }
};

let example = read(examplePath, null);
if (!example) {
  console.error(`cannot read ${examplePath}`);
  process.exit(2);
}
// The example points at $HOME/.claude. If the config lives elsewhere (CLAUDE_CONFIG_DIR), point at that.
if (process.env.CLAUDE_CONFIG_DIR) {
  const dir = JSON.stringify(process.env.CLAUDE_CONFIG_DIR).slice(1, -1);
  example = JSON.parse(JSON.stringify(example).split('$HOME/.claude').join(dir));
}
const target = read(targetPath, {});
const changes = [];

const union = (obj, key, extra, label) => {
  obj[key] = Array.isArray(obj[key]) ? obj[key] : [];
  for (const item of extra || []) {
    if (!obj[key].includes(item)) {
      obj[key].push(item);
      changes.push(`${label}: ${String(item).slice(0, 80)}`);
    }
  }
};

// permissions
target.permissions = target.permissions || {};
for (const k of ['deny', 'ask']) union(target.permissions, k, (example.permissions || {})[k], `permissions.${k}`);
const bypass = (example.permissions || {}).disableBypassPermissionsMode;
if (bypass && target.permissions.disableBypassPermissionsMode === undefined) {
  target.permissions.disableBypassPermissionsMode = bypass;
  changes.push('permissions.disableBypassPermissionsMode');
}

// autoMode
if (example.autoMode) {
  target.autoMode = target.autoMode || {};
  for (const k of ['soft_deny', 'hard_deny']) union(target.autoMode, k, example.autoMode[k], `autoMode.${k}`);
}

// hooks: add a hook only if no existing hook has the same command (or, for non-command hooks, the same type + condition)
const hookKey = (h) => h.command || `${h.type}|${h.if || ''}|${(h.prompt || '').slice(0, 60)}`;
target.hooks = target.hooks || {};
for (const [event, groups] of Object.entries(example.hooks || {})) {
  target.hooks[event] = target.hooks[event] || [];
  for (const group of groups) {
    let existing = target.hooks[event].find((g) => (g.matcher || '') === (group.matcher || ''));
    if (!existing) {
      existing = { ...(group.matcher ? { matcher: group.matcher } : {}), hooks: [] };
      target.hooks[event].push(existing);
    }
    existing.hooks = existing.hooks || [];
    const have = new Set(existing.hooks.map(hookKey));
    for (const h of group.hooks) {
      if (!have.has(hookKey(h))) {
        existing.hooks.push(h);
        changes.push(`hooks.${event}${group.matcher ? `[${group.matcher}]` : ''}: ${hookKey(h).slice(0, 70)}`);
      }
    }
  }
}

if (!changes.length) {
  console.log('settings already contain everything; nothing to add.');
  process.exit(0);
}
console.log(`${dry ? 'Would add' : 'Adding'} ${changes.length} item(s) to ${targetPath}:`);
for (const c of changes) console.log(`  + ${c}`);
if (!dry) fs.writeFileSync(targetPath, JSON.stringify(target, null, 2) + '\n');
