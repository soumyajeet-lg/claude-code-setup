# Customizing

Everything here is meant to be edited. Change the files in this repo, then run `./install.sh` again. Your previous files are backed up first.

## 1. The engineering rules (`claude/CLAUDE.md`)

Open the file and read the comment block at the top.

| Section | What to do |
|---|---|
| 1-4, 7, 9-13, 15-18 | Stack neutral. Keep, then trim anything you disagree with. |
| 5 Backend (Node, NestJS, TypeScript) | Replace with your language and framework, or delete. |
| 6 Database (PostgreSQL, Prisma) | Replace with your database and ORM, or delete. |
| 8 Distributed systems (Redis, RabbitMQ, BullMQ) | Replace with your queues and caches, or delete. |
| 14 Skill usage | Keep only skills you have installed. |
| The opening and "Never blindly agree" lines | They set a direct, challenging tone. Soften them if you prefer. |

Two ways to use the file:

- **Global:** `~/.claude/CLAUDE.md` applies to every project.
- **Per project:** a `CLAUDE.md` in the repo root holds that project's architecture, commands and conventions. Section 17 tells Claude to read it first, and it wins over the global file for project details.

Keep CLAUDE.md short and specific. A rule Claude cannot act on ("write good code") costs tokens and does nothing.

## 2. Permissions and hooks (`~/.claude/settings.json`)

After `./install.sh --settings`, this file is yours. Common edits:

**Allow bypass mode again.** Delete `disableBypassPermissionsMode` from `permissions`.

**Ask before more things.** Add entries to `permissions.ask`. Tool names use the form `Tool(pattern)`:

```json
"ask": ["Read(**/.env)", "Bash(terraform apply*)", "Bash(kubectl delete*)"]
```

**Deny more things.**

```json
"deny": ["Bash(git push --force*)", "Bash(git push -f*)", "Bash(rm -rf /*)"]
```

**Gate tools from connected services.** Connector and MCP tools appear as `mcp__<server>__<tool>`. To confirm every outgoing email, add the send tools of your mail connector to `ask`.

**Turn a guard off.** Remove its entry from `hooks`. For example, delete the `Stop` entry to skip the type check and tests at the end of every turn.

**Turn the commit review off.** Remove the hook with `"type": "agent"` from `PreToolUse`. It uses extra model calls, so some teams prefer to keep it only on important repos.

## 3. Auto mode (`autoMode`)

`soft_deny` and `hard_deny` hold plain-language rules. Keep `"$defaults"` as the first entry so you add to the built-in rules instead of replacing them.

You can also describe your environment so the classifier can tell trusted from untrusted:

```json
"autoMode": {
  "environment": [
    "**Source control**: our repos live under github.com/<your-org>",
    "**Trusted internal domains**: staging.example.com",
    "**Protected environments**: any host or namespace with 'prod' in its name",
    "**Secrets management**: values come from <your secrets manager>; never from files in the repo"
  ]
}
```

Fill this in with your own organization and domains. Do not commit your real values to a public repository.

## 4. The guards (`guards/`)

- To add a blocked pattern, add a regular expression to `patterns.js` and use it in `bash-guard.js` or `write-guard.js`.
- To turn a rule from block into ask, change `deny(...)` to `ask(...)` at that line.
- To protect more paths, extend the protected-path checks near the top of both scripts.
- After any change, add a case to `selftest.js` and run it: `node ~/.claude/guards/global/selftest.js`.
- Per-repo baselines are explained in [guards.md](guards.md#baselines).

The stack-specific checks in `write-guard.js` (Prisma, common ORMs) apply only when the repo uses them. Leave them if you never use those tools.

## 5. Skills (`skills/`)

- Change the commit format in `skills/commit/SKILL.md` ("Required format" and "Types").
- Remove a skill by deleting its folder from `~/.claude/skills/`.
- Adapt `feature`'s stack notes by editing `skills/feature/references/backend-web-api.md` and `frontend.md`. They are written as examples around stack-neutral principles.
- Add your own skills as new folders. See [skills.md](skills.md#using-and-writing-skills).

## 6. Keep a private overlay

Anything specific to you or your company (real domains, org names, trusted repos, secrets locations) belongs in your own `~/.claude/settings.json`, a project's `.claude/settings.local.json`, or a private repo. Keep it out of this one.
