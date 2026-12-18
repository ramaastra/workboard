# Workboard — Technical Architecture

Status: Approved design baseline · 2026-12-17

This document includes both implemented architecture and forward-looking design notes. The current shipped endpoint surface and known limitations are summarized in `README.md`; proposed API operations below should not be read as implemented unless identified as such there.

## 1. System overview

- **Monorepo:** `apps/web` (Next.js App Router, TypeScript, Tailwind), `apps/api` (NestJS, TypeScript), optional `packages/shared` only when it simplifies shared contracts.
- **Browser:** connects to same-origin Next.js route handlers/BFF for authenticated API calls. A server-side proxy forwards necessary requests and authentication to NestJS; do not expose private API secrets or duplicate business rules in Next.js.
- **NestJS:** REST under `/api/v1`, validated inputs, JWT authentication, role/resource policy checks, task workflow service, persistence adapters, structured API errors, and generated Swagger/OpenAPI documentation at `/api/docs`.
- **PostgreSQL + Prisma:** transactional domain entities, relational constraints, polymorphic AuditLog.
- **MongoDB + Mongoose:** application analytics events, flexible event-specific metadata and indexes.
- **Mailpit:** locally captured SMTP invitation emails; NestJS uses an SMTP adapter, e.g. Nodemailer.
- **Docker Compose:** PostgreSQL, MongoDB, Mailpit. Apps can be run via documented dev commands or Compose if convenient.

Prefer a straightforward modular monolith rather than microservices, queues, extra infrastructure, or premature abstractions.

## 2. Suggested monorepo layout

```text
workboard/
  apps/
    web/
      app/
      components/
      lib/
    api/
      src/
        auth/
        users/
        invitations/
        tasks/
        categories/
        comments/
        audit/
        events/
        common/
      prisma/
  docs/
    product-spec.md
    architecture.md
  compose.yaml
  .env.example
  README.md
```

Use package manager workspace support if it reduces duplication. Avoid expanding the structure with empty placeholder packages.

## 3. PostgreSQL data model

Seven relational models:

**User**
- `id UUID PK`, `name`, `email` (unique normalized lowercase), `passwordHash` (nullable only while invited or until acceptance, based on chosen onboarding structure), `role ENUM(ADMIN, EMPLOYEE)`, `status ENUM(INVITED, ACTIVE, INACTIVE)`, `sessionVersion INT DEFAULT 1`, `createdAt`, `updatedAt`.
- Admin role must never be assignable through public input. Model account state consistently: preferably create `User` on invitation acceptance and represent pending status via Invitation; if user records are created earlier, ensure INVITED users cannot log in. The implementation must document which consistent option is chosen.

**Invitation**
- `id UUID PK`, `email`, `name`, `tokenHash UNIQUE`, `expiresAt`, `acceptedAt NULL`, `revokedAt NULL`, `invitedById UUID FK(User)`, `createdAt`; possibly `userId` if pre-created users are chosen.
- Prevent concurrent live invitations for one email in application logic and/or partial unique index. Acceptance must atomically verify token, expiry, revocation, single-use, and email uniqueness; create/activate employee, mark invitation consumed, and audit.
- Never store the raw invitation token, include it in logs, or send passwords by email.

**Task**
- `id UUID PK`, `title VARCHAR(150)`, `description TEXT`, `creatorId UUID FK(User)`, `assigneeId UUID FK(User)`, `status ENUM(TODO, IN_PROGRESS, IN_REVIEW, DONE, CANCELLED)`, `priority ENUM(LOW, MEDIUM, HIGH)`, `dueDate DATE NULL`, `version INT DEFAULT 1`, `deletedAt TIMESTAMPTZ NULL`, `createdAt`, `updatedAt`.
- `creatorId` immutable. Keep historical relations to inactive users. `dueDate` represents a date, not a timestamp; use a documented business timezone (Asia/Makassar as a configurable initial default) for overdue evaluation, avoiding timezone-shifted dates.

**Category**
- `id UUID PK`, `name UNIQUE` (case-insensitive uniqueness if feasible), `createdAt`, `updatedAt`. Admin manages; deletion only if unused.

**TaskCategory**
- `taskId UUID FK(Task)`, `categoryId UUID FK(Category)`, composite PK (`taskId`, `categoryId`). Validate 1–5 categories per task in application transaction. Multi-category filters match ANY selected ID.

**Comment**
- `id UUID PK`, `taskId UUID FK(Task)`, `authorId UUID FK(User)`, `content TEXT`, `editedAt NULL`, `createdAt`, `updatedAt`.
- NestJS enforces own-author edits within 15 minutes after `createdAt`, regardless of prior edit time. No deletion in MVP.

**AuditLog**
- `id UUID PK`, `entityType ENUM(TASK, USER, COMMENT, CATEGORY, INVITATION)`, `entityId UUID`, `action STRING/ENUM`, `actorId UUID NULL FK(User)`, `taskId UUID NULL FK(Task)`, `before JSONB NULL`, `after JSONB NULL`, `reason TEXT NULL`, `correlationId UUID NULL`, `createdAt TIMESTAMPTZ`.
- Type + entity ID is a polymorphic link and cannot have a standard FK to all target tables. Create entries in trusted domain services, transactionally with business changes. `taskId` is a concrete context FK for task timelines; comment records related to a task set it.
- `actorId` nullable for system/seeding events; do not mutate/delete audit records through standard app APIs. Ensure before/after are allowlisted and redact secrets.

The initial migration uses native PostgreSQL UUIDs with application-generated UUIDv4 values. `User` rows are created when invitations are accepted; pending onboarding is represented by `Invitation`, while `INVITED` remains available in the user status enum for lifecycle compatibility. Email values are stored lowercase and checked in PostgreSQL. Category names keep display casing and use a case-insensitive unique index. The initial seed creates an active admin from environment-supplied credentials and five categories; its audit entries exclude password hashes. PostgreSQL triggers prevent task creator changes and updates or deletes to audit history. The 1–5 category selection rule and other workflow rules remain application transaction responsibilities.

### Recommended indexes

- User: unique email, `status` as needed for active directory.
- Invitation: unique `tokenHash`, `(email, acceptedAt, revokedAt)` or equivalent lookup.
- Task: `(assigneeId, status, deletedAt)`, `(creatorId, status, deletedAt)`, `(dueDate, status, deletedAt)`, `(createdAt, id)`; inspect query plans before adding more.
- TaskCategory: composite PK plus inverse `(categoryId, taskId)` for filters.
- Comment: `(taskId, createdAt, id)`.
- AuditLog: `(entityType, entityId, createdAt)`, `(taskId, createdAt)`, `(correlationId)`.
- Enforce email/category case-insensitive uniqueness through normalized values or PostgreSQL appropriate indexes; do not depend solely on frontend validation.

**UUIDs:** Native PostgreSQL UUID columns. Prefer UUIDv7 only if straightforward with selected runtime/Prisma version; otherwise UUIDv4. MongoDB retains native `_id` and stores PostgreSQL UUID identifiers as strings in analytics references. A UUID is not an authorization measure.

## 4. Transactions, concurrency, and authorization

All authoritative task mutations (including status transitions, assignment, category edits, comment creation/edits) write corresponding audit entries in a **single PostgreSQL transaction**.

Implement a central task workflow service/policy functions (`canViewTask`, `canEditTask`, `canAssignTask`, `canApproveTask`, `canCommentOnTask`) used by all entry points. List queries incorporate authorization scope in SQL; never fetch all and filter in JavaScript.

For state-changing task operations, use a task `version` as an optimistic concurrency precondition. Apply compare-and-set semantics (conditional `UPDATE`/`updateMany` with `id`, `version`, expected status, `deletedAt IS NULL` where applicable) and increment version atomically. A zero-row update returns `409 Conflict`; avoid read-then-write checks that race. Create audit record only if the guarded mutation succeeds. Ensure ordinary edits and workflow actions obey the same version contract. Bulk reassignment validates all targets and commits atomically with individual audit rows and shared correlation ID.

Return `401` unauthenticated, `403` forbidden for known resources, `404` for missing/hidden resources as appropriate to avoid leaking existence, `409` stale version/invalid concurrent state, `422` or `400` for validated business input errors with consistent response shape. Map expected errors to **RFC 9457 Problem Details** (`type`, `title`, `status`, `detail`, app `code`); avoid exposing stack traces. Be consistent in Swagger.

## 5. API outline (`/api/v1`)

**Authentication / profile**
- Implemented authentication routes are `POST /auth/login`, `POST /auth/logout`, and `GET /auth/me`. Password change/profile settings are not currently implemented.
- Auth and invitation endpoints that are public only expose the minimal intended operations.

**Invitations / employees**
- Implemented invitations: `GET /invitations`, `POST /invitations`, `POST /invitations/:id/resend`, and `POST /invitations/:id/revoke` (admin); `POST /invitations/validate` and `POST /invitations/accept` (public).
- Implemented employee routes: `GET /employees` (active searchable directory), `GET /employees/management` (admin paginated employee/invitation list), `GET /employees/:id`, and `POST /employees` (admin direct employee creation). Deactivation/reactivation and bulk handover are future work.

**Tasks / workflow**
- `GET /tasks` (scoped filters/search/sort/pagination), `POST /tasks`, `GET /tasks/:id`, `PATCH /tasks/:id`, `DELETE /tasks/:id` (soft delete).
- `POST /tasks/:id/start`, `/submit`, `/approve`, `/reject`, `/reopen`, `/cancel`.
- `POST /tasks/:id/reassign` or `PATCH` for assignment, with one canonical contract; maintain version checks.
- Workflow requests include `version`, and reason when required. Never permit arbitrary status writes in the generic task PATCH.

**Comments / timeline**
- `GET /tasks/:id/comments`, `POST /tasks/:id/comments`, `PATCH /comments/:id`, `GET /tasks/:id/timeline` (merged comments/audit entries).

**Categories / events**
- Implemented categories: `GET /categories`, `POST /categories`, `PATCH /categories/:id`, and `DELETE /categories/:id` (admin writes).
- Implemented events: `POST /events` (authenticated frontend-event allowlist) and `GET /events` (admin-only). Event details are returned as part of the list response; there is no `GET /events/:eventId` endpoint.
- Audit admin exploration endpoint optional; task timeline must be available to authorized participants.

Use a consistent list envelope:

```json
{"data": [], "meta": {"page": 1, "pageSize": 20, "totalItems": 0, "totalPages": 0}}
```

Allowlisted sort keys; default page size 20, max 100. Validate UUIDs, enums, text lengths, dates, query parameters, request size; whitelist fields and reject unknown payload properties. Endpoint details are represented in the generated Swagger/OpenAPI document and summarized in the README. OpenAPI annotations describe the existing contracts and are not the runtime validation boundary.

## 6. Authentication and browser security

- Argon2id password hashing with deliberately configured OWASP-suitable settings; password length min 15; no unnecessary composition constraints; allow passphrases.
- Two-hour signed JWT with expected algorithm and claims validated. No refresh tokens in MVP. `sessionVersion` claim checked against current user record; also check `ACTIVE` status on protected requests. Password change increments sessionVersion; deactivation invalidates sessions by status (and increment version).
- Preferred session cookie: HttpOnly, Secure under HTTPS, suitable SameSite, scoped Path, host-only (consider `__Host-` on HTTPS deployments). Expire cookie at token expiry. Explicit logout clears cookie; **revocation only works if server checks sessionVersion/status**.
- Browser uses same-origin Next.js API layer. Avoid forwarding user-controlled host URLs, sensitive request headers, or untrusted redirects. The BFF acts as a narrowly scoped proxy with correct cookie forwarding, caching disabled for user-specific responses, Origin/CSRF controls for unsafe methods, and appropriately configured CORS/network trust between web and API.
- Rate-limit login, invitation validation/acceptance, registration-related actions, and frontend event ingestion. Generic authentication failure messages. No password hashes or token values in API, audit, analytics, or logs.
- Invitation acceptance uses a random single-use token (hash stored), 24h expiry, revocation and replay checks. Email links put the token in a URL fragment; the browser removes it from the address bar and posts it in the request body. Do not forward tokens to third-party analytics.

## 7. MongoDB event collection

`events` document:

```ts
{
  _id: ObjectId,
  eventId: string,            // unique UUID
  eventName: string,          // allowlisted event name
  schemaVersion: number,      // start at 1
  source: 'FRONTEND' | 'BACKEND',
  actorId: string | null,     // server-derived where authenticated
  entityType: string | null,
  entityId: string | null,
  metadata: Record<string, unknown>, // typed by event, <= ~4 KB
  occurredAt: Date,
  receivedAt: Date
}
```

Indexes: unique `eventId`, `occurredAt`, plus practical `(eventName, occurredAt)`, `(actorId, occurredAt)`, `(entityType, entityId, occurredAt)` as needed by event explorer.

Frontend events accepted via authenticated `POST /events`; validate event name, version, metadata schema, size, and rate. Backend events are emitted directly after successful PostgreSQL commit, not through the public ingestion endpoint. Reuse `eventId` on retries to deduplicate. Do not claim exactly-once processing; any failure after PostgreSQL commit may lose analytics. No raw search text, task bodies, passwords, tokens, IP, geolocation, or unrestricted headers. Metadata examples:

- `task.approved`: old/new status, priority, bounded review duration.
- `task.reassigned`: old/new assignee UUIDs, prior/new status, handover reason code, bulk flag.
- `task.searched`: search length, matched count, active-filter names, view; **never raw search term**.
- `task.filtered`: filter types/count, matched count.
- `task.viewed`: entry point, view.

The API stores events in MongoDB through a lazy Mongoose connection so an unavailable analytics database does not prevent API startup. Persistence failures are logged and swallowed for backend business events after PostgreSQL commits. Frontend event ingestion returns a service-unavailable response if MongoDB cannot store the event. A small in-memory per-actor rate window limits ingestion to 60 requests per minute per API process; deployments with multiple replicas should move this limit to shared infrastructure. The admin event list is protected by the same authentication guard plus an explicit ADMIN role check. A transactional outbox remains the recommended reliability improvement if analytics delivery becomes business-critical.

## 8. Frontend pages and state

- Implemented pages include `/login`, `/accept-invitation`, `/tasks`, `/tasks/[id]`, `/employees` (invitation status and actions), `/categories`, and `/events`. Profile/password settings are future work.
- Authenticated shell, role-aware navigation, responsive task list, form validation, comments/timeline, useful empty/loading/errors, clear authorization feedback.
- Browser localStorage: view, columns, filters, sort, page size. Active search and filters in URL; explicit URL wins. Never store auth tokens in localStorage. No remembered search-history list.
- Ensure frontend event tracking is triggered by meaningful user interactions, not duplicate React effect mounts. Debounce searches and avoid sending an event for every keystroke.

## 9. Tests and documentation

- Unit tests: workflow transitions and invalid transitions; policy/authorization; invitation token lifecycle; comment editing time limit; event metadata validation.
- Integration tests where feasible: transactional task+audit write, conflict handling, task list access scope, bulk handover atomicity, role guards.
- Frontend tests: at least login/form validation or filtering interaction plus a key task workflow interface.
- README: prerequisites, environment variables, setup, migration/seed, invitation workflow, running tests, Mailpit URL, Swagger URL/API reference, trade-offs, limitations. Document only implemented features.
- Example `.env.example` may contain names and safe placeholder values only. Never commit live credentials, session secrets, tokens, or private mail configuration.

## 10. Decisions and trade-offs

| Decision | Benefit | Cost / limitation |
| --- | --- | --- |
| Next.js + NestJS modular monolith | Clear frontend/backend separation | Two app runtimes |
| PostgreSQL for core, MongoDB for events | Transactions plus flexible analytics | Two persistence technologies; best-effort consistency |
| Generic polymorphic AuditLog | Reusable across entities | Type+ID has no universal FK |
| UUID primary keys | Independent generation, cross-store references | Larger than integers; UUIDv7 compatibility considerations |
| Explicit workflow endpoints | Easier permission validation | More endpoints |
| Optimistic concurrency | Prevents silent write overwrites | Requires 409 recovery UX |
| Admin invitations via Mailpit | Demonstrable secure onboarding | Adds SMTP/token lifecycle |
| Short-lived JWT without refresh | Simple MVP | Reauthentication after expiry; revocation requires sessionVersion check |
| Local preferences + URL state | Useful UX without server preference model | Preferences don't sync across devices |
| No outbox worker | Less time and infrastructure | Analytics events may be lost after successful business commit |

### Implementation scope control

Build a coherent vertical slice and run it end-to-end early. See priority tiers in `docs/product-spec.md`. Record deviations and incomplete features clearly in the README rather than presenting the specification as proof of implementation.
