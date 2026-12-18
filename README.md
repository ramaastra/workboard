# Workboard

Workboard is an internal task and collaboration application. The Next.js web client uses a NestJS API for authentication, authorization, workflows, and persistence. PostgreSQL is the source of truth for application data and audit history; MongoDB stores best-effort analytics events. Docker Compose also runs Mailpit for local SMTP capture.

## Features

- Email and password login, role-aware access (`ADMIN` and `EMPLOYEE`), and HttpOnly session cookies.
- Admin-managed employee invitations by email; employees choose a password through a single-use acceptance link.
- Task creation, editing, soft deletion, assignment, categories, search, filters, sorting, pagination, comments, workflow actions, and task audit timelines.
- Admin category management with case-insensitive unique names. Categories used by tasks cannot be deleted.
- PostgreSQL audit records for domain changes, written transactionally with the corresponding mutation.
- MongoDB capture of allowlisted frontend and backend events, with an admin event explorer at `/events`.
- Responsive list pages with server-side search, filters, sorting, pagination, and URL/localStorage-backed preferences for tasks, employees, categories, and events.

Employee onboarding starts with an authenticated admin invitation. Invitation email is sent through SMTP and captured by local Mailpit; the invitee follows a single-use link and chooses a password. Production SMTP is not configured by this repository.

## Architecture

- **Next.js 15 / React 19** serves the browser UI and a same-origin API proxy. The proxy allowlists routes, forwards the HttpOnly session to NestJS, and checks `Origin` on writes.
- **NestJS 11** owns authentication, authorization, validation, task workflows, employee invitations and directory administration, category management, audit writes, and event access.
- **PostgreSQL 17 / Prisma 6** stores users, tasks, categories, comments, and append-only audit records. Business mutations and audit writes share a transaction.
- **MongoDB 8 / Mongoose 8** stores compact analytics events. MongoDB is intentionally not the system of record: backend event writes are best effort after PostgreSQL commits, so an event can be lost if MongoDB is unavailable.
- **Mailpit** captures SMTP invitation emails during local development; deployments can configure a compatible SMTP provider.

The modular monolith keeps authorization and business rules in one API while the browser uses a narrow same-origin boundary. Keeping analytics separate avoids coupling task availability to MongoDB, at the cost of no exactly-once event delivery or transactional outbox. A small in-memory event rate limit is per API process and should move to shared infrastructure if the API is scaled horizontally.

## Requirements and setup

Use Node.js 22–24, pnpm 10 (the repository pins `pnpm@10.25.0`), and Docker with Docker Compose. Copy `.env.example` to `.env` and replace the local JWT placeholder with a random secret of at least 32 characters. Set the seed admin values before running the seed. Keep `.env` private; it contains local-only database defaults and is not suitable for deployed environments.

```sh
cp .env.example .env
corepack enable
pnpm install --frozen-lockfile
docker compose up -d
pnpm db:generate
pnpm db:migrate
```

Set `SEED_ADMIN_EMAIL`, `SEED_ADMIN_NAME`, and `SEED_ADMIN_PASSWORD` in `.env`, then seed the local database and start both applications:

```sh
pnpm db:seed
pnpm dev
```

The seed requires a valid email, a name, and a passphrase of at least 15 characters. It hashes the password with Argon2id, does not print it, and does not overwrite an existing admin password. It creates five default categories when missing. The migration command applies the checked-in Prisma migrations, including the case-insensitive category-name index. Use a separate database for tests or experiments; do not run destructive database commands against data you need.

### Environment variables

`.env.example` lists the supported local configuration:

| Variable                                                     | Purpose                                                                                                       |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------- |
| `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`          | Local Compose PostgreSQL initialization. Existing Docker volumes retain their original initialization values. |
| `DATABASE_URL`                                               | Prisma connection string for PostgreSQL.                                                                      |
| `MONGODB_URI`                                                | MongoDB connection string for event storage.                                                                  |
| `JWT_SECRET`                                                 | Local signing secret; use a unique random value.                                                              |
| `API_PORT`                                                   | NestJS listen port (default `3001`).                                                                          |
| `BUSINESS_TIMEZONE`                                          | Timezone used for business-date calculations (default `Asia/Makassar`).                                       |
| `SMTP_HOST`, `SMTP_PORT`                                     | SMTP host and port (Mailpit uses `localhost:1025`).                                                           |
| `SMTP_SECURE`, `SMTP_FROM`, `SMTP_USER`, `SMTP_PASS`         | SMTP transport security, sender identity, and optional provider authentication.                               |
| `APP_URL`                                                    | Public web origin used in invitation links (defaults to `http://localhost:3000`).                             |
| `SEED_ADMIN_EMAIL`, `SEED_ADMIN_NAME`, `SEED_ADMIN_PASSWORD` | Required only when creating the seeded local admin.                                                           |
| `API_URL`                                                    | Optional web proxy upstream; defaults to `http://127.0.0.1:3001/api/v1`.                                      |
| `MAILPIT_API_URL`                                            | Mailpit HTTP API URL (`http://localhost:8025`); used by the invitation email integration test.                |

## Local URLs and commands

- Web app: <http://localhost:3000>
- NestJS API: <http://localhost:3001/api/v1>
- Swagger UI: <http://localhost:3001/api/docs>
- OpenAPI JSON: <http://localhost:3001/api/docs-json>
- Mailpit UI: <http://localhost:8025> (SMTP on `localhost:1025`)
- PostgreSQL: `localhost:5432`; MongoDB: `localhost:27017`
- Admin event explorer: <http://localhost:3000/events> after signing in as an admin

Useful root commands:

```sh
pnpm dev             # run Next.js and NestJS in parallel
pnpm db:generate     # generate Prisma client
pnpm db:migrate      # apply local Prisma migrations
pnpm db:seed         # seed admin and default categories
pnpm lint            # lint both workspaces
pnpm typecheck       # typecheck both workspaces
pnpm build           # production builds for both workspaces
pnpm format:check    # check Prettier formatting
docker compose down  # stop local infrastructure, preserving volumes
```

There is no root `test` script. Run the available focused tests with Node's test runner from each package:

```sh
cd apps/api
node --import tsx --test test/*.test.ts src/categories/categories.validation.spec.ts src/employees/employees.validation.spec.ts src/events/events.spec.ts src/events/events.controller.spec.ts src/tasks/task-list-query.spec.ts src/tasks/task-policy.spec.ts src/tasks/tasks.service.spec.ts
cd ../..
node --import ./apps/api/node_modules/tsx/dist/loader.mjs --test apps/web/app/list-state-url.test.ts apps/web/app/task-list-query.test.ts apps/web/app/task-timeline-label.test.ts apps/web/lib/events.test.ts apps/web/lib/searchable-select-options.test.ts
```

These unit tests do not require database services. Integration tests are `apps/api/src/events/events.integration.spec.ts`, `apps/api/src/events/events.controller.integration.spec.ts`, `apps/api/src/list-pages.integration.spec.ts`, and `apps/api/src/invitations/invitations.integration.spec.ts`. Run them separately with isolated `DATABASE_URL` and `MONGODB_URI` values and the SMTP, `APP_URL`, and `MAILPIT_API_URL` settings from `.env.example`. Invitation integration fails immediately if required configuration is missing, and its PostgreSQL fixtures/audit entries remain; integration tests with optional database configuration can otherwise be reported as skipped by Node's test runner.

## Login, roles, and task workflows

Sign in at `/login` with the admin credentials supplied to the seed. Admins invite employees from `/employees`; pending invitations, their status, and resend/revoke actions appear on that page. Invitation details are available from the linked invitee name. Acceptance is public but requires a valid, unexpired, single-use token; the employee sets a password of at least 15 characters. Tokens are stored hashed and omitted from API responses and audit records. Both roles can view the employee directory and list categories. Only admins can manage invitations, create/rename/delete categories, and browse analytics events.

Tasks support create, edit, soft-delete, assignment, one to five categories, due dates, priorities, and status workflows (`TODO`, `IN_PROGRESS`, `IN_REVIEW`, `DONE`, `CANCELLED`). Employees see tasks where they are creator or assignee; admins can manage the full task set. Workflow operations use task versions for optimistic concurrency. Comments can be added by users with task access and edited by their author within the allowed edit window. The task timeline combines comments and PostgreSQL audit history. PostgreSQL audit records are append-only and omit password hashes and other credentials.

All four list pages support debounced search, filters, allowlisted sorting, server-side pagination, and selectable columns where applicable. Search and active filters synchronize to the URL; view, column, filter, sort, and page-size preferences are saved in localStorage. Task filters include view, status, priority, assignee, creator, category, due date, created date, and overdue state. Category filtering supports usage; employee management includes role and invitation/account status; the admin event explorer supports event, source, actor, entity, and date filters. Search text is used to find records but raw search text is not included in analytics metadata.

## MongoDB event tracking

Frontend events are submitted through the authenticated same-origin proxy to `POST /api/v1/events`. The API accepts only `task.viewed`, `task.searched`, and `task.filtered`, derives the actor from the session, validates event metadata and its 4 KB limit, and deduplicates by event UUID. Backend task and comment events are emitted after their PostgreSQL transaction commits. The admin-only event list is available in the UI at `/events` and through `GET /api/v1/events`. Analytics excludes raw search text and full task or comment content.

To verify locally:

1. Start Docker services and the apps, then sign in as the seeded admin.
2. Invite an employee from `/employees/new`. In local development, inspect the message at <http://localhost:8025> and open its acceptance link.
3. Choose a password on `/accept-invitation` and sign in as the new employee. Invitation links expire after 24 hours; admins can resend or revoke pending invitations from the employee directory.
4. Open a task, search or filter the task list, and create or move a task through a workflow action. Task changes and comments emit backend events after their PostgreSQL transaction commits; task views, searches, and filters emit allowlisted frontend events.
5. Open `/events` to view captured events. The UI supports filtering and pagination.
6. Inspect the local MongoDB database with `mongosh "mongodb://localhost:27017/workboard"` and query `db.events.find().sort({ receivedAt: -1 }).limit(20)`. Event documents include `eventId`, `eventName`, `source`, actor/entity references, bounded metadata, and event timestamps.

If MongoDB is down, committed PostgreSQL task work remains successful but backend analytics may be absent. Direct frontend event ingestion reports a storage error when persistence fails. `GET /api/v1/health/ready` reports PostgreSQL and MongoDB health; MongoDB degradation alone does not make the application unready.

## API reference

The API is versioned under `/api/v1`. Swagger UI is served at <http://localhost:3001/api/docs>, with the generated OpenAPI JSON at <http://localhost:3001/api/docs-json>. The document is generated from the NestJS controllers and describes the implemented endpoint surface, query parameters, request/response schemas, bearer security, and common errors. Browser pages use the same-origin Next.js `http://localhost:3000/api/...` proxy and an HttpOnly cookie; Swagger's Bearer authentication is for direct API clients. For direct testing, sign in through `POST /api/v1/auth/login`, copy the returned short-lived JWT into Swagger's **Authorize** dialog, and use the `access-token` bearer scheme. Never share or commit that token. No real passwords, JWTs, or invitation tokens are included in the schemas or examples.

| Method and path                                                                 | Access                                        | Purpose                                                                                                                                                                      |
| ------------------------------------------------------------------------------- | --------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /health`                                                                   | Public                                        | Liveness check.                                                                                                                                                              |
| `GET /health/ready`                                                             | Public                                        | PostgreSQL and MongoDB readiness/degraded status.                                                                                                                            |
| `POST /auth/login`                                                              | Public                                        | Validate credentials; API returns a short-lived JWT and user projection. The web proxy stores JWT in an HttpOnly cookie and returns only the user projection to the browser. |
| `GET /auth/me`                                                                  | Authenticated                                 | Current user projection.                                                                                                                                                     |
| `POST /auth/logout`                                                             | Authenticated                                 | Clear the web session cookie through the proxy.                                                                                                                              |
| `GET /employees`, `GET /employees/:id`                                          | Authenticated                                 | Directory list and employee detail.                                                                                                                                          |
| `GET /employees/management`                                                     | Admin                                         | Unified paginated directory of active employees and pending/expired invitations.                                                                                             |
| `POST /employees`                                                               | Admin                                         | Create an employee account with an initial password (legacy API endpoint; UI onboarding uses invitations).                                                                   |
| `GET /invitations`                                                              | Admin                                         | List invitation status and expiry without token material.                                                                                                                    |
| `GET /invitations/:id`                                                          | Admin                                         | Read one invitation's status and expiry without token material.                                                                                                              |
| `POST /invitations`                                                             | Admin                                         | Create an invitation and deliver its email.                                                                                                                                  |
| `POST /invitations/:id/resend`, `POST /invitations/:id/revoke`                  | Admin                                         | Rotate and resend a pending token, or revoke an invitation.                                                                                                                  |
| `POST /invitations/validate`                                                    | Public                                        | Validate a token and return invitation name, email, and expiry.                                                                                                              |
| `POST /invitations/accept`                                                      | Public                                        | Accept a valid token and create an employee account with the submitted password.                                                                                             |
| `GET /categories`                                                               | Authenticated                                 | List categories.                                                                                                                                                             |
| `POST /categories`                                                              | Admin                                         | Create category.                                                                                                                                                             |
| `PATCH /categories/:id`                                                         | Admin                                         | Rename category.                                                                                                                                                             |
| `DELETE /categories/:id`                                                        | Admin                                         | Delete an unused category.                                                                                                                                                   |
| `GET /users`                                                                    | Authenticated                                 | List active task assignees.                                                                                                                                                  |
| `GET /tasks`                                                                    | Authenticated                                 | Scoped, filtered, searched, sorted, paginated task list.                                                                                                                     |
| `POST /tasks`                                                                   | Authenticated                                 | Create task.                                                                                                                                                                 |
| `GET /tasks/:id`                                                                | Authenticated and task-scoped                 | Get task.                                                                                                                                                                    |
| `PATCH /tasks/:id`                                                              | Authenticated and task-scoped                 | Edit task using a version precondition.                                                                                                                                      |
| `DELETE /tasks/:id`                                                             | Authenticated and policy-checked              | Soft-delete task using a version precondition.                                                                                                                               |
| `POST /tasks/:id/start`, `/submit`, `/approve`, `/reject`, `/reopen`, `/cancel` | Authenticated and workflow-policy-checked     | Perform a versioned workflow transition; some transitions require a reason.                                                                                                  |
| `GET /tasks/:id/comments`, `POST /tasks/:id/comments`                           | Authenticated and task-scoped                 | List or add comments.                                                                                                                                                        |
| `PATCH /comments/:id`                                                           | Authenticated; author and time-window checked | Edit a comment.                                                                                                                                                              |
| `GET /tasks/:id/timeline`                                                       | Authenticated and task-scoped                 | Read merged task comments and audit entries.                                                                                                                                 |
| `POST /events`                                                                  | Authenticated                                 | Ingest an allowlisted frontend event.                                                                                                                                        |
| `GET /events`                                                                   | Admin                                         | Browse MongoDB events with supported pagination and filters.                                                                                                                 |

List endpoints return `{ data, meta }` with `page`, `pageSize`, `totalItems`, and `totalPages`; API page size is bounded to 100. Task sort fields are `createdAt`, `dueDate`, `priority`, `title`, `status`, `assignee`, and `creator`. Employee, category, and event sort fields are also allowlisted by their API parsers. Query validation and role/resource checks are enforced by NestJS.

## Current limitations

- Local SMTP invitation delivery through Mailpit is implemented and covered by an API integration test. Production SMTP credentials, domain authentication, and delivery monitoring must be configured by the operator. Delivery and database state do not use a transactional outbox, so failures between those operations can leave delivery state uncertain.
- MongoDB analytics is best effort without a transactional outbox; events may be lost after a PostgreSQL commit. Frontend ingestion has a per-process in-memory rate limit.
- Swagger documents the implemented controllers. Business rules remain enforced by NestJS guards and validation; OpenAPI annotations do not add runtime validation.
- Automated tests are focused unit and integration tests rather than a complete browser end-to-end suite. Use isolated PostgreSQL and MongoDB databases for integration testing; some PostgreSQL fixtures intentionally remain because audit history is append-only.
- Deployment hardening, shared rate limiting, and production operations configuration are outside the current local-development setup.
