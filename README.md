# Workboard

Workboard is an internal task management application with authentication, task workflows, and an employee directory.

## Local development

Prerequisites: Node.js 22 or 24, pnpm 10, Docker and Docker Compose. Ports 3000, 3001, 5432, 27017, 1025 and 8025 must be available. The example database credentials are for local use only.

```sh
cp .env.example .env
pnpm install
docker compose up -d
pnpm db:migrate
# Set SEED_ADMIN_EMAIL, SEED_ADMIN_NAME, and SEED_ADMIN_PASSWORD in .env first.
pnpm db:seed
pnpm dev
```

The web app is at http://localhost:3000, the API at http://localhost:3001/api/v1, and the Mailpit UI at http://localhost:8025. Infrastructure ports are bound to localhost. If changing PostgreSQL credentials, update both the Compose settings and `DATABASE_URL`; existing database volumes retain their initial credentials.

`GET /api/v1/health` is a liveness check. `GET /api/v1/health/ready` checks PostgreSQL and MongoDB; it returns 503 when PostgreSQL is unavailable and reports degraded status when only MongoDB is unavailable, since analytics is best effort. Mailpit is infrastructure only; the API does not yet send email.

The initial PostgreSQL migration creates users, invitations, tasks, categories, task-category links, comments, and append-only audit records. `pnpm db:seed` creates one active admin and five default categories. Set `SEED_ADMIN_EMAIL`, `SEED_ADMIN_NAME`, and `SEED_ADMIN_PASSWORD` in your untracked `.env` before seeding; use a unique passphrase of at least 15 characters. The seed hashes it with Argon2id, does not print it, and does not reset an existing admin password. Run the seed again safely to fill missing default categories. Never use the example PostgreSQL credentials outside local development.

The employee directory is available to authenticated employees. Administrators can create active employee accounts at `/employees/new`; each receives the `EMPLOYEE` role and the administrator supplies an initial password of at least 15 characters. The API validates case-insensitive email uniqueness and stores passwords with Argon2id. This is the current registration MVP; email invitations and employee-set passwords are future improvements. Do not send passwords by email. Due dates are PostgreSQL `DATE` values; overdue calculations use `BUSINESS_TIMEZONE` (initially Asia/Makassar).

Validation commands: `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, and `pnpm build`. Stop infrastructure with `docker compose down`; add `-v` only when intentionally deleting local database data.
