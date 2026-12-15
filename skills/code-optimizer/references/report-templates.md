# Report templates

## Plan (present, then STOP for approval)

Number every proposed change (`DC-1`, `PF-1`, `SEC-1`, `BUG-1`, `REL-1`, `RD-1`, `UX-1`) so the user can approve by ID. Keep findings short and use `file:line` references. Label each CONFIRMED (verified), SUSPECTED (inferred) or OPTIONAL (assumed).

```
## A. Understanding of existing code
What the target does, how it is called, what it depends on, side effects, business rules.
Baseline: tests, lint, typecheck results before any change; uncommitted changes noted.

## B. Dead code findings
[DC-n] file:line - name - CONFIRMED UNUSED | LIKELY | NOT SAFE | DUPLICATE
Evidence / channels checked / safe to remove? / impact of removal

## C. Performance findings (measured first)
[PF-n] file:function
Current behavior and metric baseline (measured | expected, not measured) -> inefficiency -> proposed fix
-> expected benefit (measured? y/n) vs added complexity -> risk
Worth-it verdict: do | drop (reason)

## D. Security, bug, reliability, readability findings
[SEC-n]/[BUG-n]/[REL-n]/[RD-n] file:line
Problem -> impact if left -> fix -> risk

## E. UI/UX findings (if applicable)
[UX-n] page or component
What users experience -> fix -> how layout and flow are preserved
Separate list: improvements that would change flow, navigation or design (need explicit approval)

## F. Implementation plan (execution order)
1. Characterization tests for untested code being touched
2. Dead-code removal
3. Security and bug fixes
4. Optimization
5. UI/UX
6. Readability on touched code
7. Tests, measurement and verification

## G. Risk, rollout and testing plan
Per ID: LOW | MEDIUM | HIGH + one-line reason.
For MEDIUM and HIGH: rollout (flag, canary, staged), rollback step and trigger metric, monitoring to watch.
Tests to add or update, commands to run (lint, typecheck, unit, integration, e2e, build),
measurements to take, anything that cannot be verified in this environment.

Which items should I implement? (all / list IDs / investigation only)
```

Risk levels:

- **LOW:** internal, no behavior change.
- **MEDIUM:** queries, caching, concurrency, shared components, resource management.
- **HIGH:** data consistency, transactions, critical workflows, API contracts, navigation, architecture.

## Final report

```
A. Summary - plain-language outcome
B. Dead code removed - files, functions, components, imports, dependencies, and why each was safe
C. Files changed - path: reason
D. Changes by ID - what was implemented, what was skipped and why
E. Performance results - MEASURED before and after (metric, tool, inputs, runs)
   versus EXPECTED, clearly separated; "none" if nothing was measured
F. UI/UX - issues fixed and how flow was preserved
G. Data layer - queries and round trips, indexes, pooling, caching and its invalidation
H. Verification - every command run with its result (lint, types, tests, build)
I. Behavior preservation - how contracts, business rules, response shapes and journeys were checked
J. Security review of the diff - what was checked, residual risk
K. Rollout and rollback - flags, release strategy, monitoring signals, revert steps
L. Remaining issues - deferred items and suggestions that were not approved
M. Environment and deployment notes - migrations, config, monitoring, rollout and operational risks
N. Overall assessment - done versus unverified
```

Rules: report failures and skipped checks plainly; never say regressions are impossible; never present expected gains as measured; do not report a tier as done without output.
