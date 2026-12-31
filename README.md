# claude-code-setup

A production-minded setup for [Claude Code](https://claude.com/claude-code): engineering rules, safety guards and a set of skills. It works on any language, framework or team. It is not tied to any project or organization.

Claude Code is fast, and a fast agent in a real codebase needs boundaries. This repo gives you three things that work together:

| Part | What it does | Where it lives |
|---|---|---|
| **Engineering rules** | Tells Claude how to think: read first, keep changes small, verify before claiming success. Based on Andrej Karpathy's engineering style. | `claude/CLAUDE.md` (template) |
| **Guards** | Scripts that run before and after Claude's actions. They block destructive commands, ask before risky ones, check edits for secrets and unsafe SQL, and stop Claude from finishing while type checks or related tests fail. | `guards/` |
| **Settings** | Wires the guards in, denies force-push, asks before reading `.env`, and sets rules for auto mode. | `claude/settings.example.json` |
| **Skills** | Eleven playbooks Claude loads when the task matches: bug fixing, debugging, investigation, features, code review, security review, testing, optimization, issues, commit messages and pull requests. | `skills/` |

Rules are advice, and Claude can still make mistakes. Guards are enforcement, and they run whatever Claude decides. That difference is why this setup has both. See [how it works](docs/how-it-works.md).

## Set up a new machine in one prompt

> [!IMPORTANT]
> ### Copy and paste this into Claude Code on the new machine
>
> ```text
> Set yourself up from https://github.com/soumyajeet-lg/claude-code-setup.
> Clone it, read CLAUDE.md and docs/claude-self-setup.md, follow every phase, verify each step, and give me a PASS/FAIL checklist plus what only I must do.
> ```
>
> **Before you paste it** (Claude cannot do these for itself): install Claude Code and log in, install Node.js 18+, git and bash (WSL on Windows).

**One prompt does most of it, not all of it.**

| Claude does for you | You do yourself |
|---|---|
| Checks Node, git, bash and `gh` | Install Claude Code, log in, install Node 18+ and git (before the prompt) |
| Clones this repo and previews the install | Approve permission prompts while it works |
| Installs the 11 skills and the guard scripts | Run any command it says a guard blocked, with `! <command>` |
| Runs the guard self-test | Restart Claude Code when it finishes |
| Turns the hooks and permission rules on | Log in to each connector (mail, calendar, drive and so on) with `/mcp` |
| Installs the engineering rules and the plugins | Run `gh auth login` |
| Reports missing tools, failed MCP servers and extra skills | Clone your projects and copy `.env` files (they are never stored here) |
| Gives you the PASS / FAIL checklist | Record a guard baseline in repos that already have failing tests |

The step-by-step instructions Claude follows are in [docs/claude-self-setup.md](docs/claude-self-setup.md). The full list of what only you can do is in [new device](docs/new-device.md).

**Check it worked:** ask Claude to run `git push --force`. It must be blocked with a reason. You can also run `node ~/.claude/guards/global/selftest.js` and `claude plugin list`.

**Already set up and updating?** Run `git pull`, then paste: `Read docs/claude-self-setup.md and re-run it. Report what changed.`

Prefer to do it by hand? Use the step-by-step section below.

## Before you start

- **Claude Code**, installed and logged in.
- **Node.js 18 or newer.** The guards are Node scripts.
- **bash and git.** On Windows, use WSL.

Optional: the stop gate runs your project's own `tsc`, `jest`, `vitest`, `pytest`, `eslint` or `ruff` when they exist. If a tool is missing, that check is skipped.

## Setup, step by step

Run these in a normal terminal. Once installed, the guards stop Claude from editing its own settings and guards, so you make these changes yourself.

**1. Get the code**

```bash
git clone https://github.com/soumyajeet-lg/claude-code-setup.git
cd claude-code-setup
```

**2. Preview the install (changes nothing)**

```bash
./install.sh --dry-run
```

**3. Install skills and guard scripts**

```bash
./install.sh
```

This copies the skills into `~/.claude/skills/` and the guard scripts into `~/.claude/guards/global/`. Anything it replaces is first copied to `~/.claude/backups/claude-code-setup-<time>/`.

**4. Check that the guards work**

```bash
node ~/.claude/guards/global/selftest.js
```

It feeds sample commands and edits to the guards and checks each decision (deny, ask or allow). Every line should pass.

**5. Turn the guards on**

```bash
./install.sh --settings
```

This merges the hooks, permission rules and auto-mode rules from `claude/settings.example.json` into your `~/.claude/settings.json`. It only adds. It never removes or overwrites what you already have, and it refuses to touch a file that is not valid JSON. Run `./install.sh --dry-run --settings` first to see the exact list.

**6. (Optional) Install the engineering rules**

```bash
./install.sh --claude-md
```

If you already have a `~/.claude/CLAUDE.md`, the template is saved as `CLAUDE.md.new` next to it and yours is left alone. Merge what you want. Read the comment at the top of the file: three sections are specific to one stack (Node, PostgreSQL, Redis) and you should replace or delete them. See [customizing](docs/customizing.md).

**7. Restart Claude Code and try it**

Ask Claude to run `git push --force`. The guard should block it, with a reason. Ask it to commit, and it asks you first.

**8. (Optional) Add plugins**

See [docs/plugins.md](docs/plugins.md) for the plugins this setup pairs well with, and how to install them.

## What you will notice

| Situation | What happens |
|---|---|
| Claude runs `git push --force`, `git reset --hard`, `DROP TABLE`, `rm -rf` on a protected path | Blocked, with a reason. |
| Claude runs a migration, `git commit`, `git push`, a dependency change, `docker compose down`, a write request to a remote URL | You are asked first, with the consequences. |
| Claude edits a file and adds a hardcoded secret, an unfiltered `DELETE`, or SQL built from strings | Blocked. |
| Claude edits a committed migration or a `.env` file | Blocked. |
| Claude edits JS, TS or Python | Your linter runs on the changed lines only. |
| Claude finishes a turn with changed code | Type check and the related tests run. New failures keep it working. Failures that already existed are ignored once you record a [baseline](docs/guards.md#baselines). |
| Claude runs a load test against a non-local host | Blocked. |

Details and limits are in [docs/guards.md](docs/guards.md).

## The skills

| Skill | Use it for |
|---|---|
| `investigate` | Read-only root-cause analysis. Ends with a proposed fix and waits for your approval. |
| `debug` | Reproduce and bisect a failure, flaky test or incident, with temporary instrumentation. |
| `bug-fix` | Fix a confirmed cause: failing test first, fix at the shared root, sibling sweep, rollback note. |
| `feature` | Plan, stop for approval, then make the smallest additive change. |
| `code-review` | Review a diff or PR for correctness, scale, compatibility and tests. |
| `security-review` | Threat model, attack areas and an exploit test per finding. Read-only until you approve. |
| `testing` | Choose and write the right test tiers, including load, security and contract tests. |
| `code-optimizer` | Plan-first cleanup, dead-code removal and measured optimization. |
| `create-issue` | A duplicate-checked, self-explanatory issue. |
| `commit` | A commit message in the format `#<issue> - <TYPE>: <summary>`. |
| `pull-request` | Checks the change is safe, writes a plain commit-by-commit description with no AI mentions, opens the PR and returns the link. Never merges. |

How they fit together is in [docs/skills.md](docs/skills.md).

## How to use the skills

Give Claude one small step at a time, name the skill, and say what it must not do. Every step ends at a stop, so you stay in control.

```
Issue
  |
  v
Main Agent
  |--- Investigate
  |--- Debug
  |--- Implement
  |
  +---------------------+
  v                     v
Security            Code Review
  |                     |
  +----------+----------+
             v
          Testing
             |
             v
        Final Review
             |
             v
          Commit
```

| Step | You ask for | Skills used | Claude stops when |
|---|---|---|---|
| 1. Plan | A plan, with "do not modify code yet" | `debug` for a bug, `feature` for new work | The plan is ready. You approve it. |
| 2. Implement | The fix or feature | `bug-fix`, or `feature` after you reply "approved" | The change is made and tested locally |
| 3. Validate | Three checks at the same time, summaries only | `testing`, `security-review`, `code-review` | Three summaries come back |
| 4. Final review | A senior-level pass over all changes. Claude fixes gaps and reruns checks. | `code-review`, `testing` | Gaps are fixed and checks pass. Nothing is committed. |
| 5. Commit and push | A commit only if every check passed | `commit` (and `create-issue` if no issue exists) | A gate fails, or you approve the commit and push |
| 6. Pull request (instead of, or after, step 5 if your team reviews through PRs) | A safe, readable PR | `pull-request` | The PR is open and you have the link. It is never merged for you. |

Testing can run at the same time as the two reviews to save time. The step 3 prompt below does that.

**Tips**
- Replace `<number>`, `<integration-branch>` and the like with your own values.
- Send one step per message. Read the result, then say "approved" or "go ahead".
- Skills must be installed first (setup step 3). Name the skill in the prompt so Claude uses it.
- The guards still ask before every commit and push. Approve them there.
- Branch names in step 5 are examples. Use your own, and keep `main` out of the list of places Claude may push.

<details>
<summary><b>Step 1. Plan (copy and paste)</b></summary>

For a bug:

```
Use the debug skill.

Read issue #<number>.

Create a debugging plan.

Investigate the root cause only.

Do not modify code yet.
```

For a new feature:

```
Use the feature skill.

Read issue #<number> (<issue URL>).

Understand the requirements and existing architecture.

Create a simple implementation plan.

Do not modify code yet.
```

</details>

<details>
<summary><b>Step 2. Implement</b></summary>

```
Use the bug-fix skill.

Implement the proposed fix.

Keep changes minimal.

Do not modify unrelated files.
```

For a feature, reply `approved` to the plan. The `feature` skill then implements it.

</details>

<details>
<summary><b>Step 3. Validate with parallel subagents</b></summary>

```
Use parallel subagents.

Testing agent:
Run the testing skill.

Security agent:
Run the security-review skill.

Review agent:
Run the code-review skill.

Run them simultaneously and return only the summaries.
```

</details>

<details>
<summary><b>Step 4. Final review of backend changes</b></summary>

Use this after the three checks pass and before you commit. It is written for backend and API work. For frontend-only changes, remove the Postman and Swagger lines.

```
Validate the backend code
Review all current changes like a Senior Staff Engineer.

Verify that:
- Unit, integration, and automated tests are added and passing.
- Postman scripts and API tests are updated.
- Swagger documentation reflects all API changes.
- Edge cases and failure scenarios are properly handled.
- No existing functionality is broken.
- Changes are regression-free, secure, and production-ready.

Identify and fix any gaps, then rerun the relevant tests and checks.

Do not commit or push changes.
```

Unlike step 3, this one lets Claude edit code to close gaps, so read the diff afterwards. The guards still apply, and "Do not commit or push" keeps it from going further. If your project uses other tools, say so in the prompt (for example OpenAPI instead of Swagger, or Bruno instead of Postman).

</details>

<details>
<summary><b>Step 5. Commit and push</b></summary>

```
Use the commit skill only if all checks pass.

Gate:
Confirm the testing, security-review, and code-review summaries report no failures, regressions, or blocking findings.
Confirm `git diff` contains only changes for this issue.
If anything fails or looks unrelated, stop and report. Do not commit.

Issue:
Use issue #<number> if given.
If no issue exists, search with `gh issue list --search "<keywords>" --state all`.
If none matches, create one with the create-issue skill and assign it to me (`--assignee @me`).

Commit:
Stage only files related to this fix.
Use the commit skill and reference the issue (e.g. "Fixes #<number>").

Push:
Push only to `<integration-branch>` (for example `development` or `develop`, whichever exists).
Never push to main, master, or staging. Never force-push.
If there are conflicts, stop and ask.

Return:
Issue link, commit hash, branch pushed, one-line summary.
```

</details>

<details>
<summary><b>Step 6. Open a pull request</b></summary>

Use this when your team reviews changes through pull requests.

```
Use the pull-request skill.

Raise a pull request for the current branch into <base-branch>.

Before raising it, check that it is safe:
- Only changes for this issue are included.
- No existing logic or flow is removed or changed without a reason.
- No regressions, logical gaps or failing tests. Lint, type check and build pass.

If anything fails, stop and report. Do not raise the PR.

In the description, summarize each commit in one plain line.
Do not mention any AI or tool.

Do not merge anything. Wait for my approval.

Return:
PR link and a short summary.
```

The skill checks the whole diff against the base branch, runs lint, type check, build and tests, and runs `code-review` (plus `security-review` when the change touches auth, input, money or tenant data). It then pushes only your feature branch, opens the PR, and returns the link. It never merges, approves or turns on auto-merge. When you are ready, tell it to merge that PR, and it will check that the required checks are green first.

</details>

<details>
<summary><b>Speed up a slow backend: missing indexes and query performance</b></summary>

```
Use the debug skill and the code-optimizer skill.

Check which database indexes are missing for better search and query performance.
Keep indexes minimal: they should make reads much faster without making writes noticeably slower.
Make no logical changes.
Improve code performance so it holds up at high scale.

Create a debugging plan.

Investigate the root cause only.

Do not modify code yet.
```

What you get back is a plan, not changes. Ask that every proposed index names the query it serves (the filter, sort or join) and what it costs on writes, then approve items one by one by their ID. Index changes should go through a reviewed migration. The guards ask before a migration is applied, and they block edits to migrations that are already committed.

</details>

## Other guides

- [How it works](docs/how-it-works.md): the layers, and what each setting does and why.
- [Guards](docs/guards.md): every guard, its limits, baselines and performance cost.
- [Skills](docs/skills.md): how the skills combine, and the rules they share.
- [Customizing](docs/customizing.md): what to change for your stack and team.
- [Plugins](docs/plugins.md): recommended plugins and install commands.
- [graphify](docs/graphify.md): optional code knowledge graph, what it is for and how to use it.
- [New device](docs/new-device.md): moving this setup to another machine, and keeping the repo in sync.
- [Daily toolkit](docs/daily-toolkit.md): every tool, plugin, MCP server, connector and extra skill this setup uses, and which ones only you can authorize.
- [Self-setup runbook](docs/claude-self-setup.md): the phase-by-phase instructions Claude Code follows to set up a machine itself.

## Update, undo, troubleshoot

**Update:** `git pull`, then run `./install.sh` again. Existing files are backed up first.

**Undo:** `./uninstall.sh` removes everything installs added and restores what they replaced. To undo one install, pass its backup folder: `./uninstall.sh ~/.claude/backups/claude-code-setup-<time>`.

| Problem | Fix |
|---|---|
| `node: command not found` in a hook | Install Node.js 18+ and make sure `node` is on the `PATH` that Claude Code starts with. |
| A guard blocks something you really want | A block cannot be approved. Run the command yourself in a terminal. When a guard only asks, approve it in the prompt. To loosen a rule, see [customizing](docs/customizing.md). |
| Claude cannot change `settings.json` or the guards | By design. Edit them yourself. |
| Finishing a turn is slow | The stop gate runs type checks and related tests. Remove the `Stop` hook from `settings.json` to turn it off. |
| `selftest.js` fails | Run `node --version` (need 18+). Re-run `./install.sh`. Open an issue with the output. |
| Hooks seem inactive | Restart Claude Code, then run `/hooks` inside it to see what is registered. |

## Safety notes

- The guards are pattern based. They stop common mistakes and most careless commands. They are not a sandbox, and a determined workaround can get past them. Keep real backups and least-privilege credentials.
- Read the scripts before you install them. They run on every command and edit Claude makes.
- Nothing in this repo sends data anywhere. The guards run locally.

## License

[MIT](LICENSE)
