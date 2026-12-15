# Attack Areas

Checklists for the attack step of `security-review`. Apply the sections that match the code. Every bullet is a question to answer or an attack to attempt in a local or disposable environment. Category tags map to the OWASP Top 10 (2021) as A01 to A10, and to OWASP ASVS chapters (V1 to V14).

## 1. Access control (A01; ASVS V4)

- Authentication is required on every route, handler, job, and message consumer unless explicitly public.
- **Object-level authorization (BOLA / IDOR):** every read, update, and delete by identifier checks that the caller owns or may access that object. Try another user's id and another tenant's id.
- **Function-level authorization (BFLA):** privileged operations (admin, approve, refund, export, impersonate) check role or permission on the server, not by hiding UI.
- **Mass assignment:** request bodies are mapped through an allowlist; unknown or privileged fields (`role`, `isAdmin`, `tenantId`, `balance`, `ownerId`) never reach the ORM from client input.
- Client-supplied user, tenant, or owner identifiers are never trusted; derive them from the authenticated session.
- Privilege escalation: can a user grant themselves a role, change another user's email, or accept their own invitation?
- Deny by default; new endpoints inherit a restrictive policy.
- CORS is an allowlist of origins, not `*` with credentials. Direct object references in URLs, signed links, and exports are scoped and expiring.

## 2. Multi-tenant isolation (A01; ASVS V4)

- Every query, cache key, file path, queue message, search index, and background job is scoped by tenant.
- Tenant scoping is enforced in one shared layer (row-level security, a repository base class, or a mandatory query filter), not remembered per query.
- Aggregates, exports, search, autocomplete, and admin tools cannot cross tenants.
- Shared caches and CDNs cannot serve one tenant's response to another (vary on tenant and auth).
- Tenant-level resource limits prevent one tenant from starving others (noisy neighbor).

## 3. Injection (A03; ASVS V5)

- SQL and NoSQL: raw queries, string-built filters, `$queryRawUnsafe`-style APIs, operator injection (`{"$ne": null}`), dynamic `ORDER BY` and column names from input (use an allowlist).
- OS command injection: any shell invocation with input. Prefer argument arrays, no shell.
- Path traversal: `../`, absolute paths, symlinks, URL-encoded and double-encoded variants.
- Template and expression injection; header and log injection (CRLF).
- XSS: unsafe HTML rendering (`innerHTML`, `dangerouslySetInnerHTML`, `v-html`), unescaped output contexts, untrusted URLs in `href`/`src` (`javascript:`), markdown rendering without sanitization.
- CSV and formula injection in exports (cells starting with `=`, `+`, `-`, `@`).
- Deserialization of untrusted data; XML external entities.
- Regular expression denial of service on user-supplied input or patterns.

## 4. Server-side request forgery and outbound calls (A10; ASVS V12)

- Any feature that fetches a user-supplied URL (webhooks, link previews, imports, image proxies, PDF renderers) is an SSRF surface.
- Block private, loopback, link-local, and cloud-metadata addresses (for example `169.254.169.254`) after DNS resolution, and re-check on redirects. Allowlist schemes and hosts where possible.
- Outbound calls have timeouts, response-size limits, and redirect limits.

## 5. Webhooks and inbound integrations (A08; ASVS V13)

- Signature verification with a constant-time comparison over the raw request body, using a per-integration secret.
- **Replay protection:** timestamp tolerance plus a stored event id or nonce so a captured request cannot be re-sent.
- Handlers are idempotent; duplicates and out-of-order events are safe.
- Source allowlisting where the provider publishes ranges; secrets rotate without downtime.
- Payloads are validated against a schema before use; the handler never trusts fields that grant access.

## 6. Authentication and sessions (A07; ASVS V2, V3)

- **Passwords:** hashed with a slow, salted, memory-hard algorithm (argon2id, or bcrypt/scrypt with a suitable cost). Never MD5, SHA-1, plain SHA-256, or reversible encryption. Constant-time comparison.
- **JWT pitfalls:** reject `alg: none`; pin the expected algorithm and key; do not let the token choose its algorithm (HS/RS confusion); verify signature, `exp`, `nbf`, `iss`, and `aud`; keep lifetimes short; do not put secrets or excessive personal data in claims; plan for revocation (denylist, rotation, short access tokens with rotating refresh tokens that detect reuse).
- Sessions: new identifier after login, invalidated on logout and password change, idle and absolute timeouts, bound to secure cookie flags.
- Password reset, email change, and OTP flows: single-use, expiring, unguessable tokens; no account enumeration through messages or timing; rate limits and lockout; MFA cannot be bypassed by a fallback path.
- Service-to-service authentication uses scoped, rotating credentials, not shared static keys.

## 7. Cryptography and randomness (A02; ASVS V6)

- Security-relevant randomness (tokens, ids, reset codes, nonces, keys) comes from a cryptographically secure generator, never `Math.random`, `rand()`, or time-seeded values.
- Use vetted libraries and modern primitives (AES-GCM or ChaCha20-Poly1305, Ed25519 or ECDSA P-256, TLS 1.2+). No home-made schemes, no ECB mode, no static or reused IVs and nonces, no keys derived from weak passwords without a KDF.
- Encryption at rest and in transit where data is sensitive; certificate validation is never disabled.
- Keys are separated by purpose and environment, rotatable, and stored in a secrets manager or KMS.

## 8. Secrets and key management (A02, A05; ASVS V6, V14)

- No secrets in source, history, container images, client bundles, build logs, error messages, or example files. Scan the diff and, where permitted, the history.
- Secrets come from the environment or a secrets manager, are scoped to least privilege, and differ per environment.
- A rotation procedure exists and is exercised; a leaked secret can be revoked without a rewrite. If a secret was ever exposed, treat it as compromised: rotate, then audit usage logs.
- `.env` files and credential files are ignored by version control; templates contain placeholders only.

## 9. Data exposure and privacy (A02, A04; ASVS V8)

- Responses return only the fields the caller needs (no password hashes, tokens, internal ids, or personal data by default); use explicit response models.
- Errors carry no stack traces, SQL, file paths, or hostnames.
- Sensitive data is not placed in URLs, query strings, analytics events, or cache keys.
- Cache headers on private responses (`Cache-Control: no-store` where appropriate).
- Retention and deletion: personal data can be found and deleted; backups and logs are covered by the policy.

## 10. Logging, monitoring, and audit trail (A09; ASVS V7)

- Security events are logged with who, what, when, where, and outcome: login success and failure, permission denial, privilege change, data export, admin action, token and key changes.
- Logs are structured, tamper-resistant, and carry a correlation id.
- Logs never contain secrets, tokens, full card numbers, or unnecessary personal data; user input is encoded to prevent log injection.
- Alerts exist for brute force, spikes in denials, and anomalous access.

## 11. Business logic and abuse (A04; ASVS V11)

- Races on money, stock, quotas, and one-time actions: read-check-write without a transaction or conditional update.
- Replay and missing idempotency on payments, transfers, and state changes.
- Skipping workflow states (for example refunding an unpaid order, approving your own request).
- Negative, zero, NaN, fractional, and very large amounts; float money; integer overflow; currency mismatch.
- Coupon, referral, and trial abuse; enumeration of ids, emails, and coupon codes.
- Limits on actions per user, per tenant, and per time window.

## 12. API-specific (A01, A04, A05; ASVS V13)

- **Rate limiting and quotas** on authentication, OTP, password reset, search, export, and any expensive or money-moving endpoint; limits keyed by user, IP, and tenant; clear `429` handling.
- Pagination caps and maximum page size; limits on query depth, batch size, and GraphQL complexity; introspection and debug endpoints disabled in production.
- Content-type and size validation; strict schema validation at the edge; reject unknown fields where appropriate.
- Verbose methods (`TRACE`, unexpected `PUT`/`DELETE`) are disabled when unused.
- Versioning: old, less-protected API versions are retired or kept at the same security level.
- Idempotency keys on unsafe operations that clients retry.

## 13. Frontend and browser (A05, A03; ASVS V3, V14)

- Tokens in `httpOnly`, `Secure`, `SameSite` cookies rather than `localStorage` or `sessionStorage` (any script on the page, including an XSS payload or a compromised third-party script, can read those); CSRF protection for cookie-authenticated state-changing requests.
- Cookie flags checked on every auth cookie: `Secure`, `HttpOnly`, `SameSite`, scoped `Domain` and `Path`, sensible expiry.
- Content Security Policy, `X-Content-Type-Options`, frame-ancestors or `X-Frame-Options`, `Referrer-Policy`, HSTS.
- Open redirects (`?next=`), `postMessage` origin checks, `target="_blank"` without `rel="noopener"`.
- Client-only validation or authorization is not a control; secrets are not shipped in the bundle or source maps.
- Third-party scripts are pinned, subresource-integrity protected, or avoided.

## 14. Files and uploads (A04, A08; ASVS V12)

- Validate type by content (magic bytes), not only extension or `Content-Type`; enforce size limits; store outside the web root; generate server-side names; never execute uploaded content.
- Strip or reject dangerous formats (SVG with script, HTML, archives with traversal paths, zip bombs); scan for malware if files are shared with other users.
- Storage buckets are private by default; signed URLs are short-lived and scoped to one object.
- Image and document processors run with resource limits and no network access.

## 15. Availability and resource abuse (A04; ASVS V11)

- Unbounded queries, deep includes, large pagination, heavy regular expressions, decompression bombs, large uploads, expensive work on the request path, fan-out amplification.
- Missing timeouts, unbounded retries, or retry storms against dependencies.
- Queue and worker limits; per-tenant quotas; graceful degradation under load.

## 16. Supply chain and dependencies (A06, A08; ASVS V14)

- Lockfiles are committed and used in CI (`npm ci`, `pip install --require-hashes`, `cargo --locked`); versions are pinned or tightly ranged.
- Run the ecosystem audit for known vulnerabilities and triage by reachability, not just count.
- Review new dependencies: maintainer reputation, typosquatting, recent ownership changes, install and postinstall scripts, unexpected network access.
- Prefer few, well-maintained dependencies; remove unused ones.
- Build integrity: reproducible builds where possible, artifact signing or provenance, protected registries.

## 17. CI/CD, containers, and infrastructure as code (A05, A08; ASVS V14)

- CI secrets are scoped and not exposed to pull requests from forks; third-party actions and plugins are pinned to a commit or digest; workflows use least-privilege tokens.
- Deploy credentials are short-lived; production deploys require review and are auditable.
- Containers: minimal base image, pinned tag or digest, non-root user, read-only filesystem where possible, no secrets baked into layers, image scanning.
- Infrastructure as code: no public buckets or databases, no `0.0.0.0/0` on admin ports, least-privilege roles, encryption enabled, logging on, no wildcard IAM actions or resources.
- Production and non-production data, credentials, and networks are separated.

## 18. LLM and AI features (OWASP Top 10 for LLM Applications)

Apply when the code calls a language model or runs agent tools.

- **Prompt injection:** treat all retrieved documents, web pages, emails, tool results, and user input as untrusted; they can carry instructions. Do not let model output decide authorization.
- Tool and action permissions are least-privilege, scoped to the requesting user, and require confirmation for destructive or outward-facing actions.
- Model output is untrusted input to downstream systems: sanitize before rendering as HTML, running as code or SQL, or using as a URL or file path.
- No secrets or other tenants' data in prompts, context, or logs; retrieval is filtered by the caller's permissions.
- Rate limits, token and cost caps, and timeouts to prevent abuse and runaway spend.

## 19. Transport, edge, CDN, and least-privilege credentials (A02, A05; ASVS V9, V14)

- **HTTPS assumptions:** every user-facing and service-to-service hop uses TLS; HTTP redirects to HTTPS; HSTS is set; no mixed content; `Secure` cookies are not sent over HTTP; TLS termination is understood (what the proxy or load balancer terminates, and what is plain text behind it).
- Forwarded headers (`X-Forwarded-For`, `X-Forwarded-Proto`, `Host`) are trusted only from known proxies; the app does not build absolute URLs, password-reset links, or rate-limit keys from an attacker-controlled `Host` or forwarded header.
- **CDN and cache configuration:** private or per-user responses are never cached by a shared cache (`Cache-Control: private` or `no-store`, `Vary` on the headers that change the response, such as `Authorization`, `Cookie`, `Accept-Language`); cache keys include everything that changes the response (tenant, user, locale); unkeyed inputs cannot poison the cache; authenticated and unauthenticated paths are not cached under the same key; origin is not reachable directly, bypassing CDN and WAF protections.
- **Least-privilege database credentials:** the application database user cannot `DROP`, `ALTER`, `TRUNCATE`, create roles, or read tables it does not need; migrations run under a separate, more privileged credential used only at deploy time; read-only workloads use read-only credentials; credentials are per service and per environment.
- **Least-privilege cloud credentials:** each service has its own role limited to the resources it uses; no wildcard actions or resources; no long-lived keys where short-lived, role-based credentials are available; storage access is scoped to a prefix or bucket per purpose.

## Authorization matrix guide

For each endpoint or action, test every row and record expected versus actual:

| Caller | Expected |
|---|---|
| Anonymous (no credentials) | 401 |
| Expired, malformed, or wrong-type token | 401 |
| Authenticated, other user's object | 403 or 404, nothing leaked |
| Authenticated, other tenant's object | 403 or 404, nothing leaked |
| Authenticated, right tenant, role lacking permission | 403 |
| Authenticated, allowed role, own object | 2xx |
