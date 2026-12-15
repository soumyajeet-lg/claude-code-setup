# Plugins

Plugins add skills, agents, hooks or connectors to Claude Code. This setup works without any of them. These are the ones it pairs well with.

Plugins are written by other people. Read what a plugin does before you install it, because it can add hooks and tools that run on your machine.

## How to install a plugin

Inside Claude Code:

```
/plugin marketplace add <owner>/<repo>
/plugin install <plugin>@<marketplace>
```

Official plugins come from the `claude-plugins-official` marketplace, which is normally available already. List and manage plugins with `/plugin`. Restart Claude Code after installing.

## Recommended

| Plugin | Marketplace | Why |
|---|---|---|
| `superpowers` | `claude-plugins-official` | Process skills for brainstorming, planning, test-driven development, debugging and verification. |
| `andrej-karpathy-skills` | `karpathy-skills` (`multica-ai/andrej-karpathy-skills`) | Karpathy-style coding guidelines as a skill. Pairs with the rules in `claude/CLAUDE.md`. |
| `context7` | `claude-plugins-official` | Fetches current library documentation so Claude does not rely on stale memory of an API. |

```
/plugin install superpowers@claude-plugins-official
/plugin marketplace add multica-ai/andrej-karpathy-skills
/plugin install andrej-karpathy-skills@karpathy-skills
/plugin install context7@claude-plugins-official
```

## Optional, by need

| Plugin | Marketplace | Use it when |
|---|---|---|
| `github` | `claude-plugins-official` | You want Claude to work with issues and pull requests through the GitHub connector. |
| `postman` | `claude-plugins-official` | You design, mock or test HTTP APIs. |
| `sentry` | `claude-plugins-official` | You debug production errors from Sentry. |
| `prisma` | `claude-plugins-official` | You use Prisma. It brings the Prisma skills and a local migration tool. |
| `caveman` | `caveman` (`JuliusBrussee/caveman`) | You want shorter replies to save tokens. |
| `ponytail` | `ponytail` (`DietrichGebert/ponytail`) | You want Claude biased toward the smallest possible change. |
| `system-design-skills` | `system-design-skills` (`proyecto26/system-design-skills`) | You do system design work or interview practice. |

Most connector plugins ask you to authenticate the first time you use them.

## Skills from other authors

Some popular skills are not part of this repo because they belong to their authors: `graphify` (code knowledge graph, see [graphify.md](graphify.md)), `find-skills`, `vgx-pfix` (prompt review) and the Prisma skills. Install them from their own sources or marketplaces if you want them.

## Overlap to watch for

Several plugins add similar workflows (debugging, planning, review). Claude may load more than one for the same request. If you see duplicated process, keep the plugin you prefer and disable the others with `/plugin`.
