---
name: security-review
description: 'Use when code touches authentication, authorization, user input, raw queries, file uploads, payments/wallets, tenant data, secrets, webhooks, or external integrations, or when asked for a security review, pentest-style check, vulnerability scan, OWASP check, threat model, or "is this safe to deploy".'
---

# Security Review

## Overview

Find vulnerabilities the way an attacker would, prove each with a test the way a defender would, and recommend the smallest secure fix. The review is read-only: do not modify production code without explicit approval.

## Safety rules

- Never run attacks, fuzzers, load, or exploit tests against production or shared environments. Exploit tests run locally or in a disposable test environment only.
- Never print, copy, or commit secrets. Report the location and recommend rotation.
- Never remove or weaken an existing security control to make something pass.
- Do not commit, push, deploy, migrate, or rotate credentials unless the user asked for that exact action.
- If the target environment is not clearly local or disposable, stop and ask.

## Workflow

1. **Context.** Read the diff or target, its entry points (routes, handlers, jobs, consumers), schemas and DTOs, guards and middleware, and data models. For frontend, also read the component, the API calls it makes, how it stores tokens and user data, what it renders from user input, and its route guards. Read the repo's security docs and conventions. Map who can call this (roles, tenants), what input reaches it, and what data and money it touches.
2. **Threat model (lightweight, 10 minutes).** Write down:
   - **Assets:** data and capabilities worth protecting (credentials, personal data, money, tenant data, admin functions, availability).
   - **Actors:** anonymous user, authenticated user, other tenant, privileged user, internal service, third-party integration, malicious insider.
   - **Entry points and trust boundaries:** every place where data crosses from a less-trusted to a more-trusted zone (browser to API, API to database, webhook to handler, queue to worker, model output to tool).
   - **STRIDE per boundary:** Spoofing, Tampering, Repudiation, Information disclosure, Denial of service, Elevation of privilege. Note which apply; skip those that clearly do not.
3. **Attack each area** that matches the threat model, using [references/attack-areas.md](references/attack-areas.md). Assume every input, header, identifier, file, webhook, and job payload is attacker-controlled. Map findings to OWASP Top 10 (2021) and ASVS where useful.
4. **Run tooling (read-only):**
   - Dependency audit: `npm audit --omit=dev --audit-level=high`, `pip-audit`, `cargo audit`, `govulncheck`, or the stack's equivalent. Triage by reachability.
   - Secrets scan of the diff and config (for example `gitleaks` or `trufflehog`, if installed; otherwise targeted search for key patterns).
   - Static analysis or linters with security rules, if configured.
   - Configuration checks: security headers, CORS, rate limits, cookie flags, TLS settings, container and infrastructure-as-code basics.
   - Paste commands and results. State clearly what could not be run.
5. **Write an exploit test per finding.** Plan it, or write it once approved: the setup, exact payload or request sequence, and the expected secure result. It must fail on the vulnerable code and pass on the fix.
6. **Report** with the template, then ask: "Would you like me to implement these security improvements?" Wait for explicit approval. When approved, change only what was approved, keep APIs and behavior otherwise identical, and make the exploit tests pass without loosening any existing check.

## Attack areas (summary)

Full checklists with specific attacks are in [references/attack-areas.md](references/attack-areas.md).

- Access control, including object-level (BOLA/IDOR) and function-level (BFLA) authorization, mass assignment, tenant isolation
- Injection (SQL/NoSQL, command, path, template, XSS, CSV), SSRF, unsafe deserialization
- Webhooks and inbound integrations: signature verification and replay protection
- Authentication and sessions: password hashing (argon2id or bcrypt), JWT pitfalls, reset and OTP flows, MFA
- Cryptography and randomness; secrets and key management and rotation
- Data exposure and privacy; logging and audit trail
- Business-logic abuse: races, idempotency, workflow skipping, amount handling
- API-specific: rate limiting, pagination and complexity caps, versioning
- Frontend and browser controls; file uploads
- Availability and resource abuse
- Supply chain, CI/CD, containers, infrastructure as code
- Transport and edge: HTTPS assumptions, CDN and cache configuration, least-privilege database and cloud credentials
- LLM and AI features: prompt injection, tool permissions, output handling

## Severity rubric (likelihood x impact)

Score each finding on two axes, then combine. Severity reflects real exploitability and impact in this system, not theory.

**Likelihood**

| Level | Meaning |
|---|---|
| High | Reachable by an anonymous or any authenticated user with a simple, repeatable request; no special conditions |
| Medium | Needs a specific role, a particular state, timing, or chained steps |
| Low | Needs privileged access, an unlikely precondition, or a leaked secret |

**Impact**

| Level | Meaning |
|---|---|
| High | Account takeover, cross-tenant data access, bulk personal-data exposure, remote code execution, money theft, full outage |
| Medium | Limited data exposure, single-user compromise, partial privilege gain, degraded service |
| Low | Minor information leak, hardening gap with no direct exploit path |

| Likelihood \ Impact | High | Medium | Low |
|---|---|---|---|
| High | **Critical** | **High** | **Medium** |
| Medium | **High** | **Medium** | **Low** |
| Low | **Medium** | **Low** | **Info** |

An exploit that is proven (`verified`) can raise likelihood; a control that is merely absent but not reachable should not be rated above Low.

## Evidence labels

- `verified`: a command, test, or request you ran showed it.
- `inferred`: found by reading code or config, however certain.
- `assumed`: depends on something you could not check; state the assumption.

## Report template

```
### Summary - exploitable now? worst impact in one line
### Threat model - assets, actors, trust boundaries, STRIDE notes
### Findings - per finding: title, severity (Critical/High/Medium/Low/Info) with likelihood x impact,
    OWASP/ASVS category, file:line, attack (exact payload or request sequence), impact, fix, verified|inferred|assumed
### Authorization matrix - endpoint x {anonymous, other user, other tenant, wrong role, right role} -> expected vs actual
### Exploit tests - one per finding: name, setup, payload, expected secure result
### Tooling results - audit, secrets scan, static analysis, config checks (commands + output, and what was not run)
### Regression risk of the fixes - behavior or response shapes that change; rollout and rollback notes
### Performance impact of the fixes
### If already deployed - logs to audit, credentials to rotate, users or tenants to notify
### Remaining risks and what was not checked

## Plain summary
Verdict: ✅ Safe to deploy | ⚠️ Fix first | ❌ Exploitable now - one sentence why
| # | Problem (plain words) | Why it happened | What an attacker could do | How to fix | Severity |
|---|---|---|---|---|---|
```

Plain summary rows: most severe first, everyday words (explain any technical term in brackets), at most 10 rows (point to the details for the rest).

## Rules

- Every finding names the exact attack and a fix. "Consider validating input" is not a finding.
- Do not report speculation as a confirmed vulnerability; label it `inferred` or `assumed`.
- Prefer framework protections (parameterized queries, schema validation, guards, built-in CSRF and escaping) over hand-rolled checks.
- Fix at the shared enforcement point (middleware, base repository, policy layer) so every caller is covered, and sweep sibling code for the same flaw.
- Fixes must be backward compatible where possible; if a fix changes a contract, say so and propose a rollout plan.
- A security finding is never closed without a passing exploit test.

## Definition of Done

- [ ] Threat model written (assets, actors, boundaries, STRIDE)
- [ ] Relevant attack areas covered, or listed under "not checked"
- [ ] Tooling run read-only; output pasted; gaps stated
- [ ] Every finding has severity (likelihood x impact), category, exact attack, fix, and evidence label
- [ ] Authorization matrix filled for every affected endpoint
- [ ] One exploit test specified or written per finding
- [ ] Nothing attacked outside local or disposable environments; no secrets printed
- [ ] Approval requested before any change; plain summary included
