# Workboard — Product Specification

Status: Approved product baseline · 2026-12-17

This is the approved product design and includes planned behavior as well as the current MVP. The current implementation and known gaps are summarized in `README.md`; items labeled future work are not implemented.

## 1. Product overview

Workboard is an internal company platform for assigning, managing, reviewing, and discussing work. An employee creates a task, assigns it to one employee (including themselves), and tracks its progress through review and completion. Administrators manage accounts, company categories, and application-event visibility.

The application is called **Workboard**. Use ordinary product-facing copy.

## 2. Roles and visibility

- **EMPLOYEE**: sees tasks they created or are currently assigned to; creates and assigns tasks; starts/submits their assigned work; reviews tasks they created; comments on accessible tasks.
- **ADMIN**: can view and manage all tasks, approve/reject work, manage employees/invitations/categories, and browse application events. Bulk handover is future work.
- Every authorization decision is enforced by the NestJS API. Filtering on the client is never an access-control boundary.
- Employee onboarding uses admin-created email invitations. The public acceptance flow creates an active employee account after the invitee chooses a password; unrestricted public sign-up is disabled. Admin accounts originate from a local seed/setup process, not a public endpoint.

### Employee lifecycle

An accepted invitation creates an employee directly in `ACTIVE` status. Pending onboarding is represented by an `Invitation`, not a user row. An inactive employee cannot authenticate or use existing tokens. Historical attribution is preserved.

- Administrator invitation accepts employee name and work email; the API always assigns the `EMPLOYEE` role after acceptance and stores an Argon2id hash.
- Invitation email uses SMTP. Tokens are random, single-use, stored only as hashes, expire after 24 hours, and may be resent (rotating the old token) or revoked by an administrator. Passwords are never emailed.
- Password change and profile settings are future work; no such API or UI is currently exposed.
- Future improvement: admin can deactivate/reactivate employees; invitation resend/revoke are implemented.
- Authenticated employees can search an employee directory by name or work email; only active accounts can be selected as assignees.
- Do not include personal phone numbers, home addresses, or other unrelated data in the directory.

### Future: offboarding and bulk handover

- Before deactivation, show the employee's outstanding assigned tasks and outstanding review responsibilities.
- Admin can bulk reassign eligible `TODO` and `IN_PROGRESS` tasks to one or more active employees. Reassigning an in-progress task resets it to `TODO` and records an audit entry.
- The bulk operation is atomic within PostgreSQL: reject all selected changes if any selected task is ineligible, conflicting, or the replacement is inactive. Record individual audit entries with a shared `correlationId`.
- `IN_REVIEW` tasks cannot be transferred using the ordinary assignee-reassignment action; an admin must handle the review explicitly. The creator remains immutable, and an admin can approve/reject on behalf of an inactive creator.
- Block deactivation while the employee still owns eligible unfinished assignments; show any outstanding review items and require the admin to resolve or explicitly take responsibility for their handling. Recheck all prerequisites server-side at deactivation time.
- Do not reassign `DONE` or `CANCELLED` tasks. Never rewrite the original creator or historical authorship.
- No permanent account deletion in the MVP.

## 3. Task entity and rules

A task has UUID `id`, `title` (3–150 chars), required `description` (1–5000 chars), immutable `creatorId`, required `assigneeId`, `status`, `priority` (`LOW`, `MEDIUM`, `HIGH`), optional calendar `dueDate`, `version` (starts at 1), `deletedAt`, and timestamps. Use UUID foreign keys. The due date is a calendar date interpreted consistently in a documented business timezone; overdue is computed, not stored as a status.

- One required assignee; self-assignment is allowed.
- Creator/admin can edit task information, reassign during `TODO`/`IN_PROGRESS`, cancel, and soft-delete, subject to status rules.
- Task fields may not be edited after `CANCELLED`; cancelled tasks remain readable but are read-only. Deletion hides a task from normal endpoints and prevents further interactions.
- `DONE` tasks retain discussion; creator/admin must explicitly reopen to resume work.
- Task categories are company-wide and require 1–5 selections per task. Task-to-category is many-to-many through `TaskCategory` with composite key. Multi-category filtering uses **OR** semantics. Admins create/rename categories and may delete only unused categories. Seed useful categories such as Development, Design, Marketing, Operations, and Bug Fix.

### Workflow transitions

| Action | Transition | Who | Reason required |
| --- | --- | --- | --- |
| Start | TODO → IN_PROGRESS | Assignee, admin when acting as assignee only | No |
| Submit | IN_PROGRESS → IN_REVIEW | Assignee | No |
| Approve | IN_REVIEW → DONE | Creator or admin | No |
| Reject | IN_REVIEW → IN_PROGRESS | Creator or admin | Yes, 5–1000 chars |
| Reopen | DONE → IN_PROGRESS | Creator or admin | Yes, 5–1000 chars |
| Cancel | TODO / IN_PROGRESS / IN_REVIEW → CANCELLED | Creator or admin | Yes, 5–1000 chars |
| Reassign | TODO / IN_PROGRESS → TODO | Creator or admin | Optional; required in admin handover context if an organizational reason is needed |

`CANCELLED` is terminal; create a new task for future related work. A self-assigned creator can both submit and review. In `IN_REVIEW`, assignment changes require resolution of the review first.

### Comments and task timeline

- A participant with task access can post comments (1–2000 chars), including on `DONE` tasks.
- Only the comment's original author can edit it, within **15 minutes of creation**; subsequent edits never extend the window. Display `editedAt`/“Edited”. No comment deletion or exposed version-history UI in the MVP.
- `CANCELLED` tasks are read-only: no comment creation or editing; `deletedAt` tasks are inaccessible through ordinary task APIs.
- Task detail shows comments interleaved chronologically with relevant PostgreSQL audit entries. Audit entries represent decisions and data changes; comments represent conversation.

## 4. Task list and preferences

- Employee list scope: creator **or** assignee. Admin list scope: all company tasks. Soft-deleted tasks are excluded by default.
- Search case-insensitively across title, description, status display name, priority display name, assignee name/email, creator name/email, and category names. Search is independent of which table columns happen to be visible.
- Date fields use dedicated filters rather than ambiguous free-text matching.
- Filters: status, priority, category IDs (OR), assignee, creator, due/created dates, and overdue. Allowlisted task sorts include creation date, due date, priority, title, status, assignee, and creator. All filters, search, sort, pagination, total count, and authorization scope are applied **server-side**.
- Default pagination: page 1, 20 items; maximum 100 per page.
- Customizable task columns: title (always shown), status, priority, assignee, creator, categories, due date, created date. No arbitrary backend-driven column definitions.
- Predefined views: All Tasks, Assigned to Me, Created by Me, Awaiting My Review, Overdue; admins additionally have All Company Tasks. No named custom views in MVP.
- Store last-selected view, visible columns, filters, sorting, and page size in browser `localStorage`. Do **not** persist raw search text as a preference or store a query-history list. The active search/filter state is reflected in URL query parameters for refresh and linkability. Explicit URL parameters take precedence over saved preferences. Page resets to 1 on search/filter changes. Do not put secrets or sensitive text into URLs.
- Responsive list/table; sensible mobile card fallback, loading/empty/error states.

## 5. Audit and analytics

### PostgreSQL audit history (authoritative)

A generic, append-only **polymorphic** `AuditLog` tracks material changes to `TASK`, `USER`, `COMMENT`, `CATEGORY`, and `INVITATION` using `(entityType, entityId)`; it includes actor, action, before/after (redacted structured JSON), reason, timestamp, optional task context, and correlation ID. Task updates and related audit writes share a PostgreSQL transaction. Audit user changes, invitations, category administration, comment edits, workflow decisions, and handovers. Never log passwords, token values, hashes, or full request bodies.

### MongoDB analytics events (best effort)

- Backend: `task.created`, `task.updated`, `task.reassigned`, `task.submitted`, `task.approved`, `task.rejected`, `task.reopened`, `task.cancelled`, `task.deleted`, `comment.created`, and `comment.updated`. Employee lifecycle analytics are not currently emitted.
- Frontend: `task.viewed`, `task.searched`, `task.filtered`. Track meaningful interactions, not every click or keystroke. Debounce search events; one `task.viewed` per page visit.
- Every event has a unique `eventId`, `eventName`, `schemaVersion`, `source`, authenticated `actorId`, optional polymorphic entity reference, structured metadata (event-specific allowlist; up to ~4 KB), `occurredAt`, and server `receivedAt`.
- Do not track raw search queries, descriptions, passwords, tokens, IP addresses, device fingerprints, geolocation, or full profiles. For search analytics, use search length, matched count, filter types, and view name.
- Admin-only event explorer supports filter/search by event name, actor, source, entity and date, with pagination and detail view. MongoDB failure must not roll back a committed business operation; document missing-event risk and future transactional outbox option.

## 6. Security and session behavior

- NestJS authenticates and authorizes **every protected request**; account status is checked on requests so deactivation takes effect even with an otherwise unexpired JWT.
- JWT lifetime: **2 hours**, no refresh token for MVP. Token stored in HttpOnly cookie, `Secure` on HTTPS production deployments, suitable SameSite policy, appropriate expiry, and host-only scoping. Next.js uses a same-origin API/BFF proxy to NestJS. Enforce CSRF protections and origin checks on state-changing operations.
- Use Argon2id for password hashes; minimum password length **15**, permit long passphrases and avoid arbitrary composition rules. Do not expose user existence in login failures. Throttle authentication and invitation endpoints.
- Include `sessionVersion` on users and in authentication checks so password changes and administrative revocation can invalidate earlier JWTs. Sign and verify tokens with configured algorithms/issuer/audience where practical, never from client input.
- Current registration means **administrator-created invitation + employee-chosen password on acceptance**; unrestricted public self-registration is disabled.

## 7. MVP completion criteria

1. New checkout can start PostgreSQL, MongoDB, and Mailpit locally, run migrations and seed, and start both applications using documented commands.
2. Seed admin can invite an employee; an invitation appears in Mailpit; employee can set password, log in, and is assigned `EMPLOYEE`.
3. Employees can create tasks with 1–5 categories, assign an active colleague, list/search/filter/sort/paginate authorized tasks, and complete the review workflow.
4. Backend blocks unauthorized users, invalid transitions, inactive accounts, invalid comment edits, and conflicting task versions.
5. Comment and audit timeline is visible; task-related mutations create transactional PostgreSQL audit records.
6. Frontend and backend events can be verified in an admin-only MongoDB-backed event explorer.
7. Tests cover important authorization, transitions, concurrency, and frontend interactions. The README documents endpoints, setup, assumptions, and trade-offs. Swagger/OpenAPI documents the implemented API controllers.

## 8. Explicit non-goals / time-box priorities

No push notifications, file attachments, Kanban board, team/project hierarchy, real-time updates, custom saved views, full-text search service, permanent deletion, forgot-password service, production SMTP account, refresh token service, distributed transactions, or outbox worker in the MVP.

**Implementation priority:** setup, auth, RBAC, task CRUD, relational schema, Mongo event capture, runnable UI, tests, documentation, full workflow/audit/comments, employee invitations, server-backed list controls/preferences, and Swagger/OpenAPI documentation are implemented. Employee offboarding, bulk handover, profile/password settings, and production email operations remain future work. Document unimplemented decisions truthfully rather than presenting designs as shipped features.
