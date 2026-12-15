# Adapter: backend / web API work

Load this when the feature touches server-side endpoints, a database, queues, or background jobs. The principles are stack-neutral; the examples (labeled) show one concrete stack (NestJS, Prisma, Jest, Swagger, Postman).

## Required deliverables for backend work

For backend work, every item below is part of the plan and of the implementation. When the repo uses a different tool or format (an OpenAPI generator, Bruno, Insomnia, `.http` files, another ORM or test runner), use the repo's own tool and keep the same intent. An item that truly does not apply is listed in the plan with a one-line reason; it is never silently dropped.

1. **Database migration** when the schema changes: generated without applying, SQL reviewed, applied locally only, client regenerated (see Database changes).
2. **API documentation** for every new or changed endpoint and schema, verified by loading the docs route (see API contract and documentation).
3. **API client collection update** with requests, variables, test scripts, and at least one negative request per endpoint (see API client collection).
4. **Tests**: unit, e2e/integration, and regression tests (see Tests).

## Discover first (Phase 1)

- Route/controller layer, service layer, data-access layer, and where auth, validation, and error handling live. Copy an existing similar endpoint.
- Data models and schema source of truth, migration tool, and how migrations are generated and applied.
- API documentation source (OpenAPI/Swagger spec, generated docs, annotations) and any API client collection (Postman, Bruno, Insomnia, `.http` files).
- Test layout: unit tests, integration/e2e tests, how the database and external services are mocked or provided.
- Global prefix, versioning scheme, pagination convention, error format.
- Example (NestJS, Prisma, Jest): read the module closest to the feature with its controllers, services, DTOs, and Prisma models; `prisma/schema.prisma` for related models; the Swagger setup in `main.ts` (`SwaggerModule`, docs path) and the decorators existing controllers use; the Jest config, existing `*.spec.ts` and `test/*.e2e-spec.ts` files, and how they mock Prisma; the `package.json` scripts for lint, build, test, and test:e2e. Find existing Postman collections with:
  ```bash
  find . -name "*.postman_collection.json" -not -path "*/node_modules/*"
  ```

## Design checklist (put answers in the plan)

| Area | Question |
|---|---|
| Authorization | Who may call this? Is ownership/tenant scoping enforced in the query, not only in the UI? |
| Validation | Is every input validated and bounded (type, length, range, enum, unknown fields rejected)? |
| Pagination | Does every list endpoint have a default and maximum page size, and stable ordering? |
| Queries | One batched query instead of a loop? Only needed fields selected? Index for each new filter, sort, or join? |
| Transactions | Do multi-write operations commit atomically? Are read-check-write races handled (constraint, conditional update, lock)? |
| Idempotency | Is a retried or duplicated request safe (idempotency key, unique constraint)? |
| External calls | Timeout, bounded retries with backoff, circuit-breaking or graceful degradation? |
| Async work | Is the consumer idempotent? Retry limit, dead-letter handling, concurrency limit, graceful shutdown? |
| Errors | Correct status codes, no stack traces or SQL in responses, consistent error shape? |
| Observability | Structured logs with a request/correlation id, metrics for rate/errors/latency, no secrets or PII logged? |

## Database changes

Use expand/contract so old and new code can run side by side during a rollout.

1. Edit the schema source exactly as planned.
2. Generate the migration without applying it, then read the SQL.
3. The migration must contain no `DROP`, no column type change on an existing column, and no `NOT NULL` without a default on an existing table, and no table rewrite or long lock on a large table. If it does, stop and report to the user instead of applying it. Add before you remove; never rename or drop in the same release that stops using the old name.
4. Large backfills run in resumable batches, outside the migration, with a progress check.
5. Add an index only for a real query pattern, and say which. On large tables prefer the online/concurrent index form your database supports.
6. Apply locally only, against a disposable database. Never apply to dev, staging, or production unless the user asks for that exact action.

Example (Prisma), using the issue number in the migration name, `<issue-number>_<short_desc>`:

```bash
# 1. edit prisma/schema.prisma exactly as planned, then generate without applying
npx prisma format
npx prisma migrate dev --name <issue-number>_<short_desc> --create-only
# 2. read the SQL and check it against rule 3 above
cat prisma/migrations/*_<issue-number>_<short_desc>/migration.sql
# 3. only if it is clean: apply locally, then regenerate the client
npx prisma migrate dev
npx prisma generate
```

Local only: confirm the `.env` database points at a local or disposable database before step 3.

## API contract and documentation

- Keep existing response shapes valid. Add fields as optional; version the API for a breaking change and say so in the plan.
- Update the API spec in the repo's existing format, for every new or changed endpoint and schema: summary, auth requirement, parameters, request and response schemas with examples, and the main error responses.
- Verify the spec renders: start the app and open the docs route, or run the spec linter if the repo has one. Confirm the new endpoints appear with correct schemas.
- Example (NestJS with `@nestjs/swagger`): match the decorators neighbouring controllers already use. Typically:
  - Controller: `@ApiTags`, and `@ApiBearerAuth` if the routes are guarded.
  - Endpoint: `@ApiOperation({ summary })`, `@ApiResponse` for the success response and the main error codes, and `@ApiQuery` / `@ApiParam` where relevant.
  - DTO fields: `@ApiProperty` / `@ApiPropertyOptional` with `example` and `enum` where applicable.
- Verify by starting the app and loading the docs path from `main.ts` (for example `/api/docs`). The new endpoints must appear with correct schemas.

## API client collection

Required for backend work. Update the repo's existing collection file. If there is none, create `docs/postman/<repo>.postman_collection.json` (or the equivalent in the repo's tool: Bruno, Insomnia, `.http` files) and mention the new file in the final summary.

- Add a request per new or changed endpoint in the matching folder, using variables (`{{baseUrl}}`, `{{accessToken}}`), never real values.
- Include an example body and test scripts, for example:
  ```javascript
  pm.test("Status is 2xx", () => pm.response.to.be.success);
  pm.test("Has expected fields", () => {
    const json = pm.response.json();
    pm.expect(json).to.have.property("<field>");
  });
  ```
- Add at least one negative request per endpoint (validation error or unauthorized).
- Run it headlessly if the tool supports it, against a local instance only, for example `npx newman run <collection> -e <local-env-file>`. Report "newman: pass" or "newman: not run" in the summary.

## Code notes

- Follow the existing patterns found in Phase 1 (module structure, naming, error handling). Example (NestJS): validation with `class-validator` DTOs.
- Keep services focused and functions small. Comments only where the "why" is not obvious.
- Avoid N+1 queries: use the ORM's `include` / `select` (or a joined or batched query) and fetch only the fields needed.

## Tests

- **Unit** (example: `*.spec.ts`): new service/domain methods - happy path, validation failure, not found, permission denied, boundaries, every error path. Mock the database the same way existing specs do (example: how they mock Prisma).
- **Integration/e2e** (example: `test/*.e2e-spec.ts`): each new endpoint - success, validation failure, auth failure, other-user/other-tenant access denied.
- **Data:** queries and transactions run against a real disposable database when the logic depends on SQL behavior, constraints, or concurrency. Mocks alone do not prove these.
- **Concurrency:** parallel calls for read-modify-write paths assert the invariant.
- **Query budget:** query count stays constant between 1 and 1000 rows (no N+1).
- **Regression:** extend tests for any existing code you modified.
