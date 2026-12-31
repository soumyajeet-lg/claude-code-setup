# Daily toolkit

Everything this setup uses, in one place: what is installed by the repo, what is installed separately, and what only you can authorize. [claude-self-setup.md](claude-self-setup.md) installs the first group, offers the second, and reports the third.

## 1. Installed by this repo (`./install.sh`)

| Part | What | Where it ends up |
|---|---|---|
| Hooks and guards | `bash-guard`, `write-guard`, `post-edit`, `stop-gate`, `rules.md` | `~/.claude/guards/global/`, registered in `~/.claude/settings.json` |
| Permission rules | Deny force-push, ask before reading `.env`, auto-mode rules | `~/.claude/settings.json` |
| Skills (11) | `investigate`, `debug`, `bug-fix`, `feature`, `code-review`, `security-review`, `testing`, `code-optimizer`, `create-issue`, `commit`, `pull-request` | `~/.claude/skills/` |
| Engineering rules | The global `CLAUDE.md` template | `~/.claude/CLAUDE.md` |

## 2. Command-line tools

| Tool | Needed for | Required |
|---|---|---|
| Node.js 18+ | Guards, settings merge | Yes |
| git, bash | Everything | Yes |
| `gh` (GitHub CLI), then `gh auth login` | `create-issue`, `pull-request`, checking CI | If you use GitHub |
| `uv` or `pipx` | Installing graphify | Only for graphify |
| Your project's own `tsc`, `jest`, `vitest`, `pytest`, `eslint`, `ruff` | The stop gate and post-edit lint run them when present | Per project |

## 3. Plugins

Install with `claude plugin marketplace add <owner>/<repo>` and `claude plugin install <plugin>@<marketplace>`. Details and reasons are in [plugins.md](plugins.md).

| Plugin | Marketplace | Brings | Use |
|---|---|---|---|
| `superpowers` | `claude-plugins-official` | Planning, TDD, debugging, verification skills | Daily |
| `context7` | `claude-plugins-official` | An MCP server with current library docs | Daily |
| `andrej-karpathy-skills` | `karpathy-skills` (`multica-ai/andrej-karpathy-skills`) | Karpathy-style coding guidelines | Daily |
| `github` | `claude-plugins-official` | A GitHub MCP server | If you work through issues and PRs |
| `postman` | `claude-plugins-official` | API design, mock and test skills, an MCP server | If you build HTTP APIs |
| `sentry` | `claude-plugins-official` | Production error debugging skills and an MCP server | If you use Sentry |
| `prisma` | `claude-plugins-official` | Prisma skills, a local migration MCP server | If you use Prisma |
| `caveman` | `caveman` (`JuliusBrussee/caveman`) | Shorter replies, fewer tokens | Preference |
| `ponytail` | `ponytail` (`DietrichGebert/ponytail`) | Bias toward the smallest change | Preference |
| `system-design-skills` | `system-design-skills` (`proyecto26/system-design-skills`) | System design skills | Design work |

Overlap: `superpowers`, `caveman` and `ponytail` all shape how Claude works. If replies feel over-managed, disable the ones you do not need with `claude plugin disable <plugin>`.

## 4. MCP servers and connectors

MCP servers give Claude tools outside the shell. There are two kinds.

**From plugins.** `context7`, `github`, `postman`, `sentry` and `prisma` each start their own MCP server once the plugin is installed. Some need a credential. Run `claude plugin configure <plugin>` to see which options are unset. If `/mcp` shows a server as failed, read the error before retrying. For example, a GitHub server that says its Authorization header is badly formatted has a missing or malformed token.

**From your claude.ai account.** Connectors you enable on claude.ai (mail, calendar, drive, docs, chat, issue trackers, design tools and so on) appear in Claude Code after you log in. They are tied to your account. Nothing in this repo can authorize them, and tokens are never stored here. On a new machine, open `/mcp` and authenticate each connector you use. Enable only what you use, because each connector adds tools to every session.

Writing actions are the risky part. This setup's `settings.json` asks before sending, forwarding or replying to mail, sharing or trashing Drive files, and running Prisma migrations. Add `ask` rules for the same kind of action on any connector you add. See [customizing](customizing.md).

## 5. Skills from other authors

These are not in this repo because they belong to their authors.

| Skill | What | Install |
|---|---|---|
| `graphify` | Code knowledge graph | `uv tool install graphifyy`, then `graphify install` ([graphify.md](graphify.md)) |
| Prisma skills | `prisma-client-api` and related | Come with the `prisma` plugin |
| `find-skills` | Discover and install skills | From its author's source |
| `vgx-pfix` | Prompt review | From its author's source |

The last two have no recorded install source in this repo. Ask the person where they got them, and do not guess one.

## 6. Per-project setup (not in this repo)

| Item | What to do on a new machine |
|---|---|
| Project `CLAUDE.md`, `.claude/settings.json`, project skills | Come with the clone if committed |
| `.claude/settings.local.json`, `.env` | Copy yourself. Never commit them. |
| Guard baselines for repos with existing failures | `node ~/.claude/guards/global/baseline.js` inside each repo |
| Project-specific guards | Keep them in that project's own repo or a private repo. This repo holds only the global guards. |
| Memory (`~/.claude/projects/*/memory`) | Machine-local. Copy by hand if you want it, after checking it holds nothing private. |

## What this gives you, and what it does not

The guards, skills and rules make a wrong change much less likely: failing test first, smallest change, caller sweep, type check and related tests before Claude finishes, a diff review before every commit, and blocks on destructive commands. They do not make code bug free. You still read the diff, run the app, and approve each commit and push.
