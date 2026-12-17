# Workboard

Workboard is an internal task management application. This repository currently contains the project foundation; authentication, tasks, invitations, mail delivery, analytics events, and other business features are not yet implemented.

## Local development

Prerequisites: Node.js 22 or 24, pnpm 10, Docker and Docker Compose. Ports 3000, 3001, 5432, 27017, 1025 and 8025 must be available. The example database credentials are for local use only.

```sh
cp .env.example .env
pnpm install
docker compose up -d
pnpm db:generate
pnpm dev
```

The web app is at http://localhost:3000, the API at http://localhost:3001/api/v1, and the Mailpit UI at http://localhost:8025. Infrastructure ports are bound to localhost. If changing PostgreSQL credentials, update both the Compose settings and `DATABASE_URL`; existing database volumes retain their initial credentials.

`GET /api/v1/health` is a liveness check. `GET /api/v1/health/ready` checks PostgreSQL and MongoDB; it returns 503 when PostgreSQL is unavailable and reports degraded status when only MongoDB is unavailable, since analytics is best effort. Mailpit is infrastructure only; the API does not yet send email.

The Prisma schema is intentionally empty of domain models. Once models are added, create migrations with `pnpm db:migrate`; an initial migration and seed will accompany the first domain models. No seed credentials exist yet. The same-origin API proxy, authentication security, and production deployment configuration are future work.

Validation commands: `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, and `pnpm build`. Stop infrastructure with `docker compose down`; add `-v` only when intentionally deleting local database data.
