# Issue Body Templates

Pick the template for the issue type. Delete sections with nothing meaningful to say, except "Related issues", which stays as "None found" when the search came back empty. Use placeholders for hosts, tokens, and data; never paste secrets or real customer data. Label root-cause and impact statements `verified`, `inferred`, or `assumed`.

- [Bug](#bug)
- [Enhancement](#enhancement)
- [Feature](#feature)
- [Architecture](#architecture)

---

## Bug

````markdown
## Summary
<2-3 plain-language sentences: what breaks, who is affected, how badly.>

**Status:** Fixed on branch `<branch>` / Fix proposed / Needs investigation
**Environment:** <local / dev / staging / prod> - Branch or commit: `<ref>` - Version: <x.y.z>
**Severity:** <Critical / High / Medium / Low> - <reason: who is affected, workaround or not>
**Suggested priority:** <P0-P3 or team scale> (team to confirm)

## Steps to reproduce

### Preconditions
- User role or permission: <e.g. admin>
- Data required: <e.g. an order with at least one item>

### User interface (if applicable)
1. Log in as <role> at `<BASE_URL>`
2. Navigate: Sidebar → **<Menu>** → **<Submenu>**
3. Click **<button or tab>**
4. <action that triggers the bug>

### Service / API (if applicable)
Triggered from: <direct call / UI action "<X>" / scheduled job `<name>` / queue consumer / webhook>

```bash
curl -X <METHOD> "<BASE_URL>/<path>" \
  -H "Authorization: Bearer <ACCESS_TOKEN>" \
  -H "Content-Type: application/json" \
  -d '<minimal body>'
```

### Command line / library (if applicable)
```bash
<exact command and input>
```

Reproducibility: <always / intermittent (~N of M runs) / once>

## Expected behavior
<What should happen.>

## Actual behavior
<What happens instead. Include the error message, status code, or a sanitized log excerpt.>

```
<sanitized error or response>
```

## Impact
<Who and how many are affected, data at risk, workaround if any.>

## Root cause
<Why it happens, with references such as `path/to/file.ext:142`, and an evidence label.>
<If unknown: "Not yet identified. Suspected area: <module>.">

## Fix
- `<file>` - <change>
- Data or migration change: <yes - name / no>
- Rollout or rollback notes: <if relevant>

## Acceptance criteria
- [ ] <the repro steps now give the expected result>
- [ ] <edge case 1 behaves correctly>
- [ ] A regression test covers this bug

## How to test
1. <repro steps give the expected result>
2. <edge case>
3. Regression: <related flows that must still work>
- Tests: <added or updated files, or "to be added">

## References
- Branch / commit / PR: <links>
- Logs or traces (sanitized): <links>

## Affected repositories
- `<owner>/<repo>` - <why> (only if more than one)

## Related issues
- #<n> - <how it relates: same module / partial fix / caused by / blocks>
<or "None found">
````

---

## Enhancement

````markdown
## Summary
<What is being improved and why it matters to users or the team.>

**Status:** Implemented on branch `<branch>` / Proposed

## Current behavior
<How it works today and the limitation. Include a measurement if the goal is performance.>

## Proposed change
<What will be different.>

## Where
- User interface: <navigation path to the screen>
- Service / API: `<METHOD> <path>` or module `<name>`

## Implementation notes
- `<file>` - <change>
- Compatibility: <existing callers or data stay valid how>

## Acceptance criteria
- [ ] <observable, yes/no outcome 1>
- [ ] <observable, yes/no outcome 2>
- [ ] <measurable target, e.g. "p95 latency under X ms on dataset Y">

## How to test
1. <steps>

## References
- Branch / commit / PR: <links>

## Related issues
- #<n> - <how it relates>
<or "None found">
````

---

## Feature

````markdown
## Summary
<What the feature is, who it is for, and the problem it solves, in plain language.>

**Status:** Implemented on branch `<branch>` / Proposed

## User stories
- As a <role>, I want to <action> so that <benefit>.

## Scope
**In scope**
- <item>

**Out of scope**
- <item>

## High-level design (HLD)
<Components involved and how data flows between them.>

```mermaid
flowchart LR
  Client[Client] --> API[API endpoint]
  API --> SVC[Service]
  SVC --> DB[(Database)]
```

## Low-level design (LLD)

### Data model
<Entities, fields, constraints, indexes. Say whether the change is backward compatible.>
Migration: `<name>`

Example (Prisma), delete if not applicable:
```prisma
model <Name> {
  id        String   @id @default(uuid())
  // fields
  createdAt DateTime @default(now())
}
```

### Interfaces
| Method | Path or event | Auth / role | Request | Response |
|---|---|---|---|---|
| <METHOD> | `<path>` | <role> | `<shape>` | `<shape>` |
| POST | `/api/v1/<path>` | <role> | `<DTO>` | `<shape>` |  <!-- example row; delete if not applicable -->

Example flow for a NestJS + PostgreSQL service (delete if not applicable):
```mermaid
flowchart LR
  UI[Frontend screen] --> API[NestJS endpoint]
  API --> SVC[Service]
  SVC --> DB[(PostgreSQL)]
```

### User interface
- New or changed screens and navigation path: <Menu -> Submenu>
- Components: <list>

### Edge cases and validation
- <case>

## Non-functional requirements
- Performance and scale: <expected volume, latency target>
- Security: <authorization, tenant or ownership scoping, sensitive data>
- Observability: <logs, metrics, alerts>
- Failure modes: <dependency down, retries, duplicates>

## Acceptance criteria
- [ ] <testable criterion>

## How to test
1. <steps>

## Rollout
- Feature flag, staged rollout, migration order, backfill, rollback: <details, or remove section>

## Related issues
- #<n> - <how it relates>
<or "None found">
````

---

## Architecture

````markdown
## Summary
<What is changing structurally, why now, and the expected impact.>

**Status:** Proposed / In progress on branch `<branch>`

## Problem with the current architecture
<Concrete pain: performance, coupling, reliability, cost, scaling. Include numbers if known and label them.>

## Current architecture
```mermaid
flowchart LR
  A --> B
```

## Proposed architecture
```mermaid
flowchart LR
  A --> Q[Queue] --> W[Worker]
```

## High-level design (HLD)
<Components, responsibilities, data flow, external dependencies, failure behavior.>

## Low-level design (LLD)
- Modules or services to add or change: <list with paths>
- Schema changes: <entities, migrations, expand/contract steps>
- Interface contract changes: <breaking? versioning? deprecation window?>
- Config and infrastructure: <containers, environment variable names only, CI/CD>

## Alternatives considered
| Option | Pros | Cons | Decision |
|---|---|---|---|
| <A> | | | Chosen / Rejected |

## Migration plan
1. <step - reversible?>
2. <step>
- Rollout: <flag, staged ramp, who monitors what>
- Rollback: <how, and what happens to data written meanwhile>

## Risks
- <risk> - mitigation: <x>

## Affected repositories
- `<owner>/<repo>` - <change>

## Acceptance criteria
- [ ] <criterion>

## How to test / verify
1. <steps, including load or failure testing if relevant>

## Related issues
- #<n> - <how it relates>
<or "None found">
````
