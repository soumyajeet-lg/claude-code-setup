# graphify (optional)

graphify is a separate tool, not part of this repo. It is useful enough on larger codebases that this setup mentions it. You can skip it and everything else still works.

## What it is

graphify turns a folder of code, docs, papers or images into a **knowledge graph**: files, functions, concepts and how they connect, grouped into communities. Claude can then answer questions such as "what calls this?", "how does X reach Y?" or "what breaks if I change Z?" by asking the graph, instead of grepping and reading dozens of files.

It writes its results to a `graphify-out/` folder in the project:

| File | What it is |
|---|---|
| `graph.json` | The graph itself, which Claude queries. |
| `GRAPH_REPORT.md` | A plain-language summary: the most connected nodes ("god nodes"), the communities, and what is inferred versus extracted. |
| `graph.html` | An interactive view you open in a browser. |
| `manifest.json`, `cache/`, `cost.json` | Bookkeeping, so later runs only redo changed files. |

Every edge is labelled `EXTRACTED` (read directly from the code), `INFERRED` or `AMBIGUOUS`, so you can see what is certain.

## Why this setup mentions it

On a big repo, the slowest and most expensive part of a session is Claude finding its way around. A graph gives it the architecture up front and lets it follow connections with a few small queries. That means fewer files read, fewer tokens spent, and better answers about structure and blast radius. It pairs well with the `investigate`, `code-review` and `code-optimizer` skills, which all start by tracing callers and dependencies.

**When it is not worth it:** for a small project, or a single "where is X defined" lookup, plain `grep` is faster and free. graphify pays off on medium and large codebases you will work in repeatedly.

## What it costs

- **Code files:** extraction is structural (AST based), fast, deterministic and free.
- **Docs, papers, images, video:** extraction is semantic and uses an LLM, which costs tokens. Point graphify at the code folders only if you want to avoid that. `--no-viz` skips the HTML view, which helps on very large graphs but does not change the cost.

## Install

graphify is published on PyPI as **`graphifyy`** (two y's). The command it installs is `graphify`. Python 3.10 or newer is required.

```bash
uv tool install graphifyy      # or: pipx install graphifyy
graphify install               # copies the /graphify skill into Claude Code's config
graphify --help                # every command and the platforms it supports
```

Project page and source: https://graphify.com and https://github.com/Graphify-Labs/graphify (Apache-2.0). Read it before you install it, as you would any tool that runs on your machine.

## How to use it

Inside Claude Code, from your project folder:

```
/graphify                          build the graph for the current folder
/graphify . --update               re-extract only new or changed files
/graphify query "how does login reach the database?"
/graphify path "AuthModule" "Database"      shortest path between two concepts
/graphify explain "PaymentService"          plain-language explanation of a node
```

Or from a terminal, with no LLM needed for code-only graphs:

```bash
graphify update .                  rebuild from code changes
graphify query "where is the retry logic?" --budget 1500
graphify god-nodes --top 10        the most connected parts of the codebase
graphify affected "UserService"    what is impacted if this changes
```

Useful options: `--mode deep` (richer inferred edges), `--watch` (rebuild as files change), `--obsidian` (write a vault), `--mcp` (serve the graph to agents), `--wiki` (an agent-readable wiki).

## Make it automatic (per project)

Run these once inside a project:

```bash
graphify claude install     # adds a "graphify" section to the project's CLAUDE.md telling Claude to check the graph first
graphify hook install       # git post-commit hook that rebuilds the graph after each commit
graphify hook status        # check it
```

`graphify claude install` and `graphify hook install` each have an `uninstall` form.

graphify can also register hooks of its own in a project's `.claude/settings.json` (they appear as `graphify hook-guard ...`). They steer Claude toward the graph before it searches or reads raw source, and they treat a source file newer than `graph.json` as possibly stale. Those are per-project settings. They are not part of this repo's global `settings.example.json`.

## Keep it out of git (usually)

`graphify-out/` is generated. Add it to the project's `.gitignore` unless your team wants to share the graph. The post-commit hook rebuilds it locally anyway.

## Troubleshooting

| Problem | Fix |
|---|---|
| `graphify: command not found` | Make sure the tool's bin folder (for `uv tool`, usually `~/.local/bin`) is on your `PATH`. |
| `/graphify` does nothing in Claude Code | Run `graphify install`, then restart Claude Code. |
| Answers feel out of date | Run `/graphify . --update`, or install the post-commit hook. |
| The graph shrank after a refactor and the rebuild is refused | Use `--force` once you know files were really deleted. |
| Build is costly | Point it at the code folders only. Docs and images use an LLM. |
| Build is slow on a very large graph | Add `--no-viz` to skip generating the HTML view. |
