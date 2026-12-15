# Skills

A skill is a folder with a `SKILL.md`. Claude Code reads only its name and one-line description at the start of a session. It loads the full instructions when your request matches the description. Long checklists live in each skill's `references/` folder and are read only when needed.

## How they fit together

```
 something is broken                       something new
 ------------------                        -------------
 investigate  (read-only: why?)            feature  (plan, stop, then build)
      |                                         |
 debug        (reproduce, bisect)               |
      |                                         |
 bug-fix      (failing test, fix, sweep)        |
      \________________  ______________________/
                       \/
                    testing           write and run the right test tiers
                       |
                  code-review         review the diff before merge
                       |
                 security-review      when auth, input, money or tenants are touched
                       |
                    commit            message for the finished work
                       |
                 create-issue         track anything left over

 code-optimizer: separate path. Plan first, measure first, remove dead code, optimize.
```

## The eleven skills

| Skill | Edits code? | Stops for approval? | Output |
|---|---|---|---|
| `investigate` | No | Yes, before any fix | Ranked causes, evidence, impact, proposed minimal fix |
| `debug` | Only temporary instrumentation (removed before it finishes) | Yes, before the real fix | Reproduction, confirmed cause, bisect result |
| `bug-fix` | Yes | For risky or non-trivial plans | Regression test, fix, sibling sweep, rollout and rollback note |
| `feature` | Phase 2 only | Yes, hard stop after the plan | Plan, then the smallest additive change and a summary |
| `code-review` | No | Not applicable | Findings by severity, a merge recommendation, and a plain-language summary |
| `security-review` | No, until approved | Yes | Threat model, findings with an exploit test each, and an authorization matrix |
| `testing` | Adds tests | Before adding tools or infrastructure | Test plan, tests run, real numbers and a plain summary |
| `code-optimizer` | Phase 6 only | Yes, by numbered change ID | Findings with risk levels, then only the approved changes |
| `create-issue` | No | Preview on request | Issue number and link |
| `commit` | No | Not applicable | One commit message |
| `pull-request` | No | Never merges; waits for you after raising | Safety check, a commit-by-commit PR description, the PR link |

## Rules every skill shares

- **Evidence labels.** A claim is `verified` (a command, test or measurement showed it), `inferred` (found by reading the code), or `assumed`. Reports never present an inference as a fact.
- **Read before changing.** Skills trace the real flow and read the repo's own conventions first.
- **Smallest safe change.** No drive-by refactors, renames or new dependencies.
- **Failing test first.** A bug fix starts with a test that fails for the right reason.
- **Never weaken a test to get green.** A failing test you cannot fix is reported, not hidden.
- **No outward actions on their own.** Skills do not commit, push, deploy, migrate, or touch shared or production systems unless you asked for that exact action.
- **Production lens.** Each skill considers rollout and rollback, failure modes, observability, scale and security where they apply.
- **Definition of Done.** Each skill ends with a checklist, and a box it cannot tick is reported as not done.

## The `commit` format

`commit` writes `#<ISSUE_NUMBER> - <TYPE>: <Short description>`, for example `#245 - FIX: Resolve dashboard loading issue`.

- Types: FIX, FEAT, REFACTOR, TEST, DOCS, CHORE, STYLE, PERF, BUILD, CI, CONFIG, SECURITY.
- It asks for the issue number if it does not know it, and never invents one.
- It adds no AI attribution lines. Edit the "No AI attribution" section of the skill if you want a different policy.
- To use another format (for example Conventional Commits), edit the "Required format" and "Types" sections.

## Using and writing skills

- Invoke one by name (`/bug-fix`) or just describe the task and let Claude choose.
- To see what is installed, ask Claude "which skills do you have?" or list the folders in `~/.claude/skills/`.
- To change a skill, edit its `SKILL.md` in `~/.claude/skills/<name>/`. Keep the `name` equal to the folder name, and keep the `description` about *when to use it*, not a summary of the steps. A description that summarizes the workflow makes Claude follow the summary and skip the body.
- To add a skill, make a folder with a `SKILL.md` that has `name` and `description` in its frontmatter.
