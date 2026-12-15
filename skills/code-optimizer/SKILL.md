---
name: code-optimizer
description: 'Use when asked to optimize, clean up, speed up, simplify, tidy or remove unused/dead code from existing code at any scope (function, endpoint, component, screen, module, repo), in any language or stack, or to fix a slow endpoint, query or page, N+1 queries or rerenders, or make code more efficient, readable or reliable (also "/code-optimizer"). Plan-first and measurement-driven; no edits until the user approves numbered changes.'
---

# Code Optimizer

Make existing code cleaner, faster, safer, simpler and easier to maintain and operate **without changing what it does**. This is not a rewrite, not a redesign and not new architecture.

Order of work: understand, trace real dependencies, find confirmed dead code, find bugs, regressions and security holes, find UI/UX issues (frontend and mobile), measure, plan, **wait for approval**, then remove dead code, optimize, fix UI/UX, prove behavior is preserved, report.

Correctness and behavior preservation outrank every optimization. A speed-up that is unmeasured, or that risks behavior, is a loss.

## Evidence vocabulary

Every finding and every claim carries one label:

| Label | Meaning | Maps to |
|---|---|---|
| CONFIRMED | Shown by code you read, a command you ran, or a measurement | verified |
| SUSPECTED | Plausible from reading, not proven | inferred |
| OPTIONAL | Nice to have, no evidence of harm today | assumed |

Never mix the labels: a SUSPECTED or OPTIONAL item is never presented as CONFIRMED. Never invent numbers. If unmeasured, write "expected, not measured" and give the reasoning (for example "1+N queries become 2").

## Hard rules

1. **No edits before approval.** Phases 1-5 are read-only: no edits, deletions, migrations, schema changes, dependency changes, installs, or commands that write state (`generate`, `migrate`, `build` steps that apply migrations). If the user asked only for investigation, stop after the plan.
2. **Understand before judging.** Decide from code, callers and callees, never from names or file names. Read the code, its callers, and what it calls.
3. **Measure first.** No performance change is proposed as a priority without a baseline or a stated reason it cannot be measured (Phase 3).
4. **Worth it?** Skip micro-optimizations with no measurable effect on a path that matters. State the benefit against the added complexity and risk; if the benefit is not clear, drop the item.
5. **Smallest change that works.** Preserve signatures, API contracts, business rules, response shapes, events and UI flow. Anything that needs a behavior change is listed separately and needs its own approval.
6. **Match the repo.** Reuse existing utilities, layering, naming, error, logging and validation patterns, and test style. Add a helper or dependency only when nothing existing fits. Report architecture inconsistencies; do not silently refactor them.
7. **Protect shared state.** No load tests, `EXPLAIN ANALYZE` on large data, or write-capable commands against shared or production systems without asking. Read the project's CLAUDE.md, README and contributor docs first for commands with side effects (for example a build that applies migrations). Never delete or overwrite user files you did not create; ask first.
8. **Respect the working tree.** Record uncommitted changes up front and never overwrite them. Never commit, push, deploy or open PRs unless asked.

## Phase 1 - Understand the target

The target may be a function, endpoint, module, component, screen, file, line range, query, feature, several files or (only if explicitly asked) the whole repo. Read it fully, then trace outward: callers and importers, what it calls, data in and out, side effects, business rules, success and failure paths, config that changes behavior, and who depends on the output.

- **Service/backend:** entry point, auth, validation, business logic, data access and transactions, external calls, background jobs, response shape, error handling.
- **Frontend/mobile:** parents and children, routing and navigation, state, data fetching, forms, shared components, loading/error/empty states, responsive behavior, design system.
- **Data pipeline:** sources, transforms, sinks, ordering and idempotency guarantees, backfill and replay behavior.
- **Whole repo (only if explicitly asked):** map entry points first, then follow dependency flow module by module.

Also read existing tests for the target, project docs and lint config, and two or three sibling files for conventions. Run side-effect-free tests, lint and typecheck now to get a baseline, so later failures are attributable.

## Phase 2 - Dead-code scan

Follow `references/dead-code.md`: search every reference channel before classifying. Classes: CONFIRMED UNUSED (only these are removable), LIKELY UNUSED (needs a user decision), NOT SAFE TO REMOVE, DUPLICATE. Definitions: NOT SAFE means public API, exported library surface, dynamically registered, or unverifiable. DUPLICATE means equivalence and usage must be proven before consolidating. If a reference cannot be ruled out, leave the code and report the uncertainty. Never remove code just to cut lines or because it looks old. Never delete tests because the code they cover is going away without asking.

## Phase 3 - Find problems, measure first

Apply only the relevant sections of `references/checklists.md`, and only report what the code or evidence supports:

- **Performance:** data access, algorithms and data structures, concurrency and backpressure, caching, memory, startup and cold-path cost, frontend rendering and bundle size.
- **Bugs and regression risks** noticed while reading.
- **Security:** injection, authn/authz, ownership checks, mass assignment, secrets, SSRF, XSS, missing validation. Security outranks performance.
- **Readability and reliability:** dead branches, deep nesting, duplicated logic, unclear names, swallowed errors, missing timeouts, unbounded retries or queues, resource leaks, non-atomic multi-step writes, missing observability.
- **UI/UX** (frontend/mobile): layout, accessibility, missing states, without changing flow or design system.

**Measure before proposing.** Pick the metric (latency percentiles, query count and plan, CPU, memory, throughput, render count, bundle size, startup time) and capture a baseline with the right tool: query plans and the ORM query log for data access, a sampling profiler or flame graph for CPU, heap snapshots for memory, a bundle analyzer and render profiler for frontend, a startup trace for cold paths. Use the same inputs, a realistic data size and several runs. Rank candidates by measured share of total cost, not by how ugly the code looks. If measuring needs a shared system or special access, say so and mark the item "expected, not measured".

**Untested code needs characterization tests first.** If a target has no tests, the plan must include tests that pin current behavior (including odd behavior) before any change.

## Phase 4 - Explain simply

For each finding: what happens now, where (`file:line`), why it matters, what happens if left alone, and how the fix helps. Plain language; define jargon.

## Phase 5 - Present the plan, then STOP

Use `references/report-templates.md`. Number every change (`DC-1`, `PF-1`, `SEC-1`, `REL-1`, `UX-1`) so the user can approve by ID. Tag each LOW, MEDIUM or HIGH risk with a one-line reason:

- LOW: internal, no behavior change.
- MEDIUM: queries, caching, concurrency, shared components, resource management.
- HIGH: data consistency, transactions, critical workflows, API contracts, navigation, architecture.

For each MEDIUM or HIGH item, state the rollout and rollback plan: feature flag or config switch where one is practical, canary or staged release, what metric or alert shows a regression, and how to revert. Large structural changes use the incremental (strangler) approach: put the new path beside the old one, route a small share of traffic or a single caller to it, compare results, then migrate the rest and delete the old path in a later, separately approved step. No big-bang rewrites.

Then ask which items to implement. Approval of the plan is not approval of unlisted extras.

## Phase 6 - Implement approved items only, in this order

1. **Characterization tests** for any untested code that approved items will touch.
2. **Remove approved dead code.** Fix imports, exports and registrations. Run typecheck, lint, tests and a side-effect-free build. Stop and investigate if anything breaks.
3. **Fix security issues and bugs** at the shared point every caller routes through, not as per-caller patches.
4. **Optimize**, one logical change at a time, preserving results for equivalent inputs. Prefer existing infrastructure (cache, queue, utilities) over new machinery. Every cache needs a key that includes tenant/user/params, an invalidation story, a justified TTL and stampede protection for expensive keys. Parallelism needs a concurrency cap and must not reorder side effects. Mark deliberate trade-offs with a short comment only if the repo does that.
5. **UI/UX fixes** (approved only), preserving layout, flow and design system.
6. **Readability pass** on code you touched only: clear names, flatter control flow, no clever tricks. Do not reformat or restyle untouched code.

Keep diffs reviewable and unrelated files untouched. Do not commit, push or open PRs unless the user asks; if they do, follow the project's git rules.

Leave or add observability for anything risky you changed: logs with context (no secrets or PII), metrics or timings for the optimized path, and error visibility. Never remove existing monitoring to make code "cleaner".

## Phase 7 - Verify

- Do not assume one green test means safe.
- Add or update tests for changed behavior: success and failure, null, empty and missing values, boundaries, duplicates and concurrency where relevant, authorization, pagination and ordering, rollback. UI: interactions, states and responsive behavior.
- Run lint, typecheck, unit, integration and e2e as available, plus a build. Fix causes; never weaken, skip or delete a test to get green. Report unresolved failures honestly.
- **Prove behavior preservation:** same outputs for equivalent inputs, comparing old and new where feasible. For queries, compare result sets, SQL and query count.
- **Re-measure** with the same inputs and tool as the baseline. Report before and after.
- **Memory and leaks:** for long-lived processes, check that memory is flat across repeated runs when the change touches caches, listeners, timers or streams.
- **Security re-check of the diff:** did anything loosen validation, auth, ownership scoping or error handling? Review `git diff` as a skeptical reviewer.
- State exactly what could not be run and why.

## Phase 8 - Final report

Use the final-report template in `references/report-templates.md`. Separate measured from expected results, list what was tested and what remains unverified, and never claim that regressions are impossible or that scalability is guaranteed.

## Common mistakes

| Mistake | Instead |
|---|---|
| Zero grep hits means delete | Check dynamic, DI, route, config, reflection and public-export channels first |
| Optimizing code that is not the bottleneck | Profile, then fix the largest measured cost |
| Optimizing before knowing the caller's usage | Trace callers; hot path versus rare path decides the value |
| Redesigning the UI because it looks better | Fix bugs; keep layout and flow |
| Parallelizing or caching "because faster" | Check ordering, shared state, invalidation, per-user data, pool and rate limits |
| Memoizing everywhere | Memoize only where measured cost justifies it |
| "Cleaning up" unrelated files | Stay inside approved scope |
| Adding a dependency for a few lines | Use the standard library or an existing dependency |
| Starting edits right after the findings | Stop and wait for approval |
| Changing untested code first | Write characterization tests first |

## Definition of Done

- [ ] Only approved change IDs were implemented, nothing extra.
- [ ] Baseline and after measurements exist, or the item is labeled "expected, not measured".
- [ ] Behavior preservation is demonstrated, not asserted.
- [ ] Tests, lint, typecheck and build results are reported with real output; skipped checks are named.
- [ ] No security, validation or ownership check was loosened.
- [ ] Rollback path and monitoring exist for MEDIUM and HIGH items.
- [ ] Diff contains no unrelated changes; nothing was committed or deployed unless asked.
