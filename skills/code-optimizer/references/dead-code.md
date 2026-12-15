# Dead-code investigation

Goal: remove only what is provably unused, and do it before spending effort optimizing it.

## Candidates

Unused functions, methods, variables, imports, constants, classes, components, hooks, services, endpoints and routes, utilities, files, styles and CSS classes, event handlers, state variables, database queries, config entries and dependencies. Also: duplicate implementations, code left behind after feature changes, unreachable branches, redundant conditions, and flags that are permanently on or off.

## Reference channels: check ALL before classifying

1. **Direct:** identifier search across the whole repo (code, tests, docs, config, scripts), including other casing, quoting and string forms.
2. **Imports and exports:** barrel and index files, re-exports, aliased imports, package entry points (`exports`, `main`, `types` or the language equivalent).
3. **Dynamic:** dynamic imports and requires, lazy-loaded components, reflection, `getattr`-style lookups, string-built names, `eval`-like resolution.
4. **Framework registration and discovery:** dependency-injection containers and decorators, module and provider registries, file-based routing (for example Next, Nuxt, SvelteKit, Rails, Django), route tables, navigation configs (React Native, Flutter, Android manifest, iOS storyboards and plists), plugin and event-listener registration, lifecycle hooks, ORM model discovery, migrations, serializers.
5. **Config-driven:** environment variables, feature flags, JSON, YAML or TOML files, build scripts, CI, container files, package scripts, bundler config, runtime-composed CSS class names (for example `` `btn-${variant}` ``), i18n keys.
6. **Runtime and background:** scheduled jobs, queue consumers, webhooks, message-broker handlers, database triggers, stored procedures and views, CLI commands.
7. **Tests:** code referenced only by tests is not proven unused by the application, and existing tests mean someone relies on it.
8. **External consumers:** public HTTP endpoints (check access logs, clients, mobile apps, other services), published packages, SDKs, generated clients, API specs and collections, other repos in a monorepo.
9. **Generated or vendored code:** do not hand-edit. Fix the generator input or leave it.

## Technique

- Use language tools when present and side-effect free, as candidate generators and not verdicts. Examples: compiler unused-symbol flags (`tsc --noUnusedLocals`), linter unused-variable rules (ESLint `no-unused-vars`), `knip`, `ts-prune`, `depcheck`, `vulture`, `deadcode`, `staticcheck`, `cargo udeps` and clippy, IDE analyzers. They miss DI, reflection and config usage.
- Use `git log -S<name>` and `git blame` to learn why code exists and when its callers disappeared.
- Endpoints: look for callers in frontends, mobile apps, other services, webhooks, docs and access logs over a period long enough to cover infrequent jobs (monthly or quarterly).
- Dependencies: check imports, config files, scripts, peer requirements, plugins loaded by name, and CLI binaries.
- Database columns, tables and indexes: never propose dropping from code evidence alone. Flag them to the data owner with usage evidence, and use a reviewed expand-then-contract migration.
- Feature flags: confirm the flag's current value in every environment before treating a branch as dead.

## Classification output (per finding)

```
file:line  name
Class: CONFIRMED UNUSED | LIKELY UNUSED | NOT SAFE | DUPLICATE
Evidence: <searches run, channels checked, results>
Channels checked: <direct / imports / dynamic / framework / config / runtime / tests / external>
Removal impact: <imports, exports, tests, docs, config affected>
Safe to remove: yes | no | needs decision
Confidence label: verified | inferred | assumed
```

Class meanings:

- **CONFIRMED UNUSED:** evidence across all channels; the only class eligible for removal.
- **LIKELY UNUSED:** no obvious references, but dynamic or external consumers cannot be ruled out; needs a user decision.
- **NOT SAFE:** public API, exported library surface, dynamically registered, or unverifiable.
- **DUPLICATE:** equivalence and usage must be proven before consolidating.

If a reference cannot be verified, leave the code and report the uncertainty.

## Removal checklist (after approval)

1. Re-run the reference search immediately before deleting; the tree may have changed.
2. Remove the code, then the imports, exports, registrations, styles and config touched only by it.
3. Keep tests for surviving behavior. Ask before deleting tests of removed code.
4. Run typecheck, lint, tests and a side-effect-free build. Confirm no broken imports and no missing routes, components or exports.
5. For public or externally consumed surface: do not remove without understanding consumers. Prefer a deprecation notice, a usage-monitoring period and a removal in a later release.
6. Remove in small, separately revertible steps so a surprise consumer can be restored quickly.
