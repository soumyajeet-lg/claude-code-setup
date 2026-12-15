---
name: feature
description: 'Use when asked to implement a new feature, "build issue #N", "work on this ticket", "add this functionality", or to plan a new capability, including when an issue link is pasted, in an existing codebase of any stack. Plans first (beginner-friendly), stops for approval, then makes the smallest additive change. Backend work also delivers migrations, API docs, API-collection updates, and unit/e2e tests.'
---

# Feature

Implement a feature in an existing codebase the way a careful senior engineer would: understand the requirement, plan, get approval, make the smallest additive change, prove nothing broke, and document it.

Two phases with a hard stop between them:

- **Phase 1 - Plan.** Read only. No file edits, migrations, installs, commits, or network writes.
- **Phase 2 - Implement.** Starts only after the user explicitly approves the plan ("approved", "go ahead", "proceed").

Stack-specific guidance lives in adapters. Load the ones that match the work:

- Server-side APIs, databases, queues, migrations, API docs, API collections: [references/backend-web-api.md](references/backend-web-api.md)
- UI, components, client state: [references/frontend.md](references/frontend.md)

## Core rules (every phase)

1. **Additive by default.** Add new code (new endpoints, services, DTO fields, components) instead of changing how existing code behaves.
2. **Do not change existing logic.** If the feature truly requires modifying existing behavior, list each such change in the plan under "Changes to existing behavior", with the reason and the impact. Do it only if the user approves that line.
3. **Minimal diff.** Touch only the files the feature needs. No unrelated refactors, renames, formatting sweeps, or dependency upgrades.
4. **Backward compatible.** Existing request/response shapes, events, file formats, and config keep working. New fields are optional or have defaults. New DB columns are nullable or have defaults.
5. **Reuse before creating.** Search for existing services, utilities, guards, DTOs, hooks, middleware, components, and patterns before writing new ones. Follow the repo's conventions over your preferences.
6. **Ask when ambiguous.** An unclear requirement, acceptance criterion, or design choice stops the work. Do not guess.
7. **Never touch shared environments.** No migrations, seeds, or writes against dev/staging/prod databases or other shared resources. Local only. Check which environment the config points at before running anything that writes.
8. **No secrets** in code, docs, fixtures, Postman/API-collection files, logs, or commit messages.
9. **Label evidence** in the plan and report: `verified` (a command or test showed it), `inferred` (read from code), `assumed` (unconfirmed, needs a check).

## Phase 1 - Plan (read only)

### 1.1 Read the issue

Accept an issue number, URL, or pasted description. Example (GitHub); use the equivalent for other trackers:

```bash
gh issue view <number-or-url> --json number,title,body,labels,comments,url
```

Extract:
- What the user should be able to do (the expected behavior).
- Acceptance criteria. If none are written, derive them from the issue and mark them **"(derived — please confirm)"**. Make each criterion testable.
- Linked or related issues. Read those too.

### 1.2 Analyze the codebase

```bash
git status --short                 # must be clean; if not, tell the user and stop
git rev-parse --abbrev-ref HEAD
```

If the tree is dirty, tell the user and stop; never mix their changes with yours.

Find and read:
- The repo's contributor docs (CLAUDE.md, README, CONTRIBUTING) and neighbouring files.
- The language, framework, package manager, and the commands for lint, typecheck, build, unit tests, and integration/e2e tests. Read them from the manifest (`package.json` scripts, `Makefile`, `pyproject.toml`, `go.mod`, `pom.xml`, `Cargo.toml`, CI config). Do not assume.
- The module(s) closest to this feature, plus their controllers/handlers, services, DTOs/schemas, and data models.
- Existing patterns to copy: how a similar endpoint, guard, validation, pagination, error handling, logging, or screen is done.
- For backend work: the schema/models, the API docs setup and decorators, API client collections, and the test setup and how it mocks the database. See the backend adapter for the discovery list and example commands.
- Blast radius: callers, consumers of changed shapes, events, jobs, config, and docs that mention the area.

### 1.3 Run a baseline

Record the current state so that any later failure can be classified as pre-existing or caused by this work. Example (npm repo); use the repo's own commands:

```bash
npm run lint
npm run build
npm run test
npm run test:e2e   # if it exists and runs locally
```

Note any failures as **pre-existing**. Do not fix them unless the user asks. If a command could write state (a build that migrates, a test that hits shared services), read it first and ask.

### 1.4 Present the plan

Write it so a beginner can follow it: short sentences, no jargon without a one-line explanation. Use this structure. Remove a section only when it truly does not apply, and say why in one line.

```markdown
# Plan: <issue title> (#<number>)

## What we're building
<2–3 plain sentences: what the user will be able to do after this.>

## How it matches the issue
| Acceptance criterion | How the plan covers it |
|---|---|
| <criterion> | <step/file that satisfies it> |

## Out of scope
- <things deliberately not done>

## Changes
### New files
- `<path>` — <what it does, one line>

### Modified files (additive only)
- `<path>` — <what is added, e.g. "add optional `priority` field to CreateOrderDto">

### Changes to existing behavior
- None.
  (or: `<path>` — <what changes>, **why** it's needed, **impact** on current users/APIs)

## Alternatives considered
<Only when more than one reasonable design exists: option, pros, cons, why chosen.>

## Database
- Migration needed: Yes / No
- Changes: <e.g. add nullable column `priority` (enum LOW/MEDIUM/HIGH) to `Order`>
- Safe for existing data: <why — nullable/default, no data loss>
- Backfill plan: <expand/contract steps, batch size, resumable, applied locally only; or "none">

## API (backend)
| Method | Path | Auth | New/Changed | Summary |
|---|---|---|---|---|

## UI (frontend, if any)
- Where: <Sidebar → X → Y>
- What changes on screen: <...>

## Interfaces and compatibility
- New or changed events, CLI flags, file formats, or API shapes: <list>
- Compatibility: <old clients/consumers keep working how; versioning if needed>

## Non-functional requirements
- Performance budget and scale assumptions: <expected volume, latency target, data growth>
- Security: <authn/authz, ownership/tenant scoping, input validation, sensitive data>
- Observability: <structured logs, metrics, alerts; no secrets or PII>
- Failure modes: <dependency down, timeouts, bounded retries, duplicates/idempotency, partial failure>

## Rollout and rollback
- Feature flag / staged rollout: <how it ships dark and ramps up>
- Rollback: <how to turn it off or revert, and what happens to data written meanwhile>

## Docs & tests
- API docs (Swagger/OpenAPI): <endpoints/DTOs to document>
- API collection (Postman): <collection file, requests to add/update>
- Unit tests: <spec files>
- E2E tests: <spec files>
- Regression tests: <for any existing file modified>

## Risks
- <risk> → <how we avoid it>

## Open questions
- <anything that needs a decision> (or "None")
```

Then **stop** and end with: `Reply "approved" to start implementation, or tell me what to change.`

Do not proceed to Phase 2 in the same turn.

## Phase 2 - Implement (after approval)

Follow the approved plan. If something comes up that the plan did not cover (an extra file, a change to existing logic, a new dependency, a schema change), stop and ask before doing it.

### 2.1 Branch

```bash
git checkout -b feature/<issue-number>-<short-slug>
```

Use the repo's own branch convention if it documents a different one. If a branch already exists for this issue, ask whether to use it.

### 2.2 Database migration (if planned)

1. Edit the schema exactly as planned.
2. Generate the migration without applying it, then read the SQL.
3. The SQL must contain no `DROP`, no column type change on an existing column, and no `NOT NULL` without a default on an existing table. If it does, stop and report.
4. Apply it locally only, then regenerate the client.

Concrete Prisma commands and the migration naming (`<issue-number>_<short_desc>`) are in the backend adapter.

### 2.3 Code

- Follow the existing patterns found in 1.2 (module structure, naming, error handling, validation with the repo's validator).
- Smallest correct change. Keep services focused and functions small. Comments only where the "why" is not obvious.
- Validate input at trust boundaries, enforce authorization on the server, bound every list and loop over external data, set timeouts on outbound calls, make retried operations idempotent, and log failures without secrets.
- Avoid N+1 queries: use `include`/`select` (or a batched query) and fetch only the fields needed.
- Frontend: reuse existing components, and avoid extra re-renders and duplicate API calls (see the frontend adapter).
- Wire the feature flag and the logs/metrics the plan promised.

### 2.4 API docs and API collection (backend)

- **API docs:** for every new or changed endpoint and DTO, update the repo's API docs in their existing format (Swagger/OpenAPI) and verify by loading the docs route.
- **API collection:** update the existing Postman (or equivalent) collection; if none exists, create `docs/postman/<repo>.postman_collection.json` and mention it in the summary. Use `{{baseUrl}}` and `{{accessToken}}`, an example body, test scripts, and at least one negative request per endpoint. Run `newman` if available.

Decorator lists, script snippets, and commands are in the backend adapter.

### 2.5 Tests

- **Unit tests** for new service methods: happy path, validation/edge cases, and error paths. Mock the database the same way existing specs do.
- **E2E/integration tests** for new endpoints: success, validation failure, auth failure.
- **Regression tests:** if any existing file was modified, add or extend tests proving the old behavior is unchanged.
- Never weaken, skip, or delete existing tests to get green.

### Backend deliverables (mandatory for backend work)

Before Phase 2 is declared done, each box is ticked or has a one-line reason it does not apply. Use the repo's own tool or format when it differs (OpenAPI generator, Bruno, Insomnia, `.http` files).

- [ ] **Migration** (if the schema changed): generated with a create-only style step, SQL reviewed (no DROP, no column type change, no NOT NULL without default), applied locally only, client regenerated.
- [ ] **API docs** updated for every new or changed endpoint and DTO, and verified at the docs path.
- [ ] **API collection** updated (or created at `docs/postman/<repo>.postman_collection.json`) with `{{baseUrl}}`/`{{accessToken}}` variables, example bodies, test scripts, and at least one negative request per endpoint; newman run if available.
- [ ] **Tests:** unit, e2e/integration, and regression tests added.

### 2.6 Validate

Run everything and compare against the baseline from 1.3 (example: `npm run lint`, `npm run build`, `npm run test`, `npm run test:e2e`).

- Any **new** failure caused by this work → fix it, then rerun.
- If the same failure persists after 2 fix attempts → stop and report it with details.
- Pre-existing failures stay as they were. Do not hide or skip them.
- Walk through every acceptance criterion and confirm each is met.
- Review your own diff for unrelated changes and revert anything not in the approved plan:
  ```bash
  git diff <base-branch> --stat
  git diff <base-branch>
  ```

### 2.7 Commit

Commit only when the user asks, or if the project convention says so. Stage specific files and follow the repo's commit format (if the `commit` skill is installed, use its format). Default, when the repo has no convention:

```bash
git add <specific files>
git commit -m "feat(<module>): <short description> (#<issue-number>)"
```

Do not push, open a PR, deploy, or migrate a shared environment unless asked for that exact action.

## Final summary (end of Phase 2)

Keep it short and beginner-readable:

```markdown
# Done: <issue title> (#<number>)

## What was built
<2–3 sentences>

## Acceptance criteria
| Criterion | Status | Evidence | Where |
|---|---|---|---|
| <criterion> | ✅ | verified / inferred | `<file>` |

## Files
- New: `<path>`, ...
- Modified: `<path>` — <what was added>
- Existing behavior changed: None (or approved items)

## Database
- Migration: `<migration folder name>` (or none) — applied locally only

## Rollout
- Flag: <name or none>. Rollback: <how>.

## Docs
- API docs: <endpoints documented> — verified at `<docs path>`
- API collection: `<collection path>` — <requests added>, newman: pass/not run

## Tests
- Unit: <n added>, E2E: <n added>, Regression: <n added or extended>
- lint / build / test / e2e: pass (pre-existing failures: <list or none>)

## Not verified
- <anything that could not be run, and why>

## Regression check
<Why existing features are safe: additive changes, tests passing, optional fields, etc.>

## How to test manually
1. <steps, API request name or UI path>

## Follow-ups (optional)
- <suggestions>
```

## Definition of Done

- [ ] Every acceptance criterion is met and has a test or a stated manual check.
- [ ] Diff contains only approved changes; no unrelated edits, no secrets, no debug code.
- [ ] Existing behavior and public contracts are unchanged, or the change was approved.
- [ ] Authorization, input validation, failure handling, and observability are in place.
- [ ] Data changes are backward compatible with a rollback path, and were applied locally only.
- [ ] For backend work: the Backend deliverables checklist is complete (migration, API docs, API collection, tests).
- [ ] Lint, typecheck, build, and tests were run and compared with the baseline; unrun checks are listed.
- [ ] Nothing was committed, pushed, or deployed unasked.
