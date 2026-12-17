# Workboard — Frontend Design Specification v1

**Status:** Approved visual direction and color system, 2026-12-17. The follow-on migration brief selects terracotta focus rings in place of the earlier blue focus token. Implementation has been verified; manual visual review remains pending.

## 1. Creative direction

**Expressive Productivity** with **Terracotta & Cream**. Friendly, confidently crafted, and useful in an internal company environment. Personality comes from typography, deliberate shape, meaningful interaction feedback, and a distinctive warm accent—not decoration. Light theme only for v1; CSS semantic tokens should keep future dark mode possible.

The product must not resemble a generic AI-generated SaaS dashboard. No purple/violet brand accent, hero gradients, glass effects, decorative illustrations, oversized empty-state art, fake metrics, ornamental charts, stacks of floating cards, gratuitous pill controls, or marketing slogans. Never add fake feature-complete UI that is not backed by working functionality.

## 2. Design principles

1. **Work first:** The task list, current work, review decisions, and collaboration are the primary UI. Dashboard metrics are optional and must be actionable.
2. **Warm, not childish:** Friendly but never cartoonish; neutral surfaces dominate.
3. **Content over chrome:** Good typography, alignment, useful density, restrained borders and shadows.
4. **Semantic clarity:** A status and priority must be distinguishable via text and optionally icon, never color alone.
5. **Accessible by default:** Real keyboard support, focus visibility, contrast, reduced motion, predictable errors.
6. **Implementation honesty:** Only demonstrate and label real functionality. Avoid fabricated analytics and placeholder buttons.

## 3. Foundation

- Typography: **DM Sans**, bundled locally with sensible system fallbacks. Use weight 400 regular, 500 medium, 600 semibold, 700 only sparingly.
- Page title: 28 px / 34 px, weight 600; section title 18–20 px / 26–28 px, weight 600; body 14 px / 21 px, weight 400; table title 14 px / 20 px, weight 500; supporting label 12–13 px / 18 px. Maintain zoom/readability; avoid text below 12 px for operational content.
- Spacing tokens: 4, 8, 12, 16, 20, 24, 32, 40 px; prefer 8px rhythm with 4px micro-adjustments.
- Shape: balanced; input/button radius 10px; menu/panel 12px; dialog 14px; badge 6–8px; avoid unintentional pill styling.
- Density: **comfortable**. Table row target 48–52px, standard input/button 38–40px with touch-friendly hit targets on mobile, 24px between major sections. Don't add a second text line in every table row without a demonstrated need.
- Surfaces: mostly flat. Content area unboxed or white; row dividers rather than individual task cards on desktop; subtle sidebar contrast; minimal elevation only for dialogs, floating menus, and high-level overlays.
- Interaction: 120–180ms transitions for hover/popover/dialog where helpful; no animated tables, bouncing elements, or layout shift. `prefers-reduced-motion` disables nonessential motion.

## 4. Light color tokens

### Brand and neutrals

| Token | Hex | Usage |
| --- | --- | --- |
| `--wb-brand` | `#B64F36` | Primary buttons, links, primary selected/active actions |
| `--wb-brand-hover` | `#9E412E` | Primary hover/pressed; dark brand text on pale accents |
| `--wb-brand-tint` | `#F7E7DF` | Navigation highlight, selected row, subtle branded feedback |
| `--wb-canvas` | `#FAF8F5` | Main surrounding canvas |
| `--wb-surface` | `#FFFFFF` | Primary content surfaces, table backgrounds, forms |
| `--wb-sidebar` | `#F5F0EA` | Navigation background |
| `--wb-text` | `#292724` | Main text and titles |
| `--wb-muted-text` | `#706A62` | Supporting text on canvas/sidebar |
| `--wb-border` | `#E8E1D9` | Low emphasis dividers (not the sole indicator of an input boundary) |
| `--wb-overlay` | `#292724` | Modal backdrop color with translucent opacity |
| `--wb-focus` | `#9E412E` | Terracotta keyboard focus ring with clear contrast against neutral surfaces |

**Important:** Initial inspiration terracotta `#C45D42` is NOT safe as a white-text button background for normal text (4.21:1). Use `#B64F36` for filled interactive controls instead (5.05:1 white text). For branded text on `--wb-brand-tint`, use `--wb-brand-hover` (5.37:1). Avoid white text on any unverified accent shade.

### Workflow semantic pairs

These pairs are **foreground / background**, with badges containing explicit labels (plus icons if useful).

| Meaning | Foreground | Background | Label |
| --- | --- | --- | --- |
| TODO | `#59616C` | `#F0F1F2` | To do |
| IN_PROGRESS | `#2860AA` | `#E7F0FD` | In progress |
| IN_REVIEW | `#94600E` | `#FFF3DA` | In review |
| DONE | `#216D48` | `#E5F4EB` | Done |
| CANCELLED | `#9C3341` | `#FCEBED` | Cancelled |

Priority styles: LOW = neutral (`#59616C` / `#F0F1F2`), MEDIUM = amber (`#94600E` / `#FFF3DA`), HIGH = red (`#9C3341` / `#FCEBED`). Priorities and statuses must appear as separately labeled columns/fields and not be inferred only from colors. High priority being red does **not** mean the task is cancelled.

Action behavior: positive/success feedback uses DONE green, destructive action uses CANCELLED red, informational feedback uses blue, caution/review uses amber. Branding must not replace these semantics. Overdue uses a clear text label and, if needed, red styling—do not confuse with HIGH priority.

### Verified contrast pairs (WCAG relative luminance calculation)

| Foreground on background | Ratio | Normal text AA |
| --- | ---: | --- |
| White on brand `#B64F36` | 5.05:1 | Pass |
| Brand `#B64F36` on canvas `#FAF8F5` | 4.76:1 | Pass |
| Dark brand `#9E412E` on tint `#F7E7DF` | 5.37:1 | Pass |
| Text `#292724` on canvas `#FAF8F5` | 14.05:1 | Pass |
| Muted `#706A62` on canvas `#FAF8F5` | 5.04:1 | Pass |
| Muted `#706A62` on sidebar `#F5F0EA` | 4.72:1 | Pass |
| TODO pair | 5.54:1 | Pass |
| IN_PROGRESS pair | 5.47:1 | Pass |
| IN_REVIEW pair | 4.85:1 | Pass |
| DONE pair | 5.52:1 | Pass |
| CANCELLED pair | 6.16:1 | Pass |

These checks cover the listed opaque pairs, **not** complete UI accessibility certification. Every additional state, control boundary, focus indicator, hover shade, disabled state, and composited layer still needs real inspection and automated/manual testing. WCAG 2.2 AA normal text contrast target >=4.5:1, large text >=3:1, and visual UI component/indicator contrast commonly >=3:1 against adjacent colors where applicable. Low-contrast separators may be decorative, but form controls cannot rely only on them for identification. Use sufficient focus ring thickness/offset and visible labels.

## 5. Layout and navigation

### Application shell

- Desktop: left sidebar 232–248px, collapsible to icons if useful; main content has 24–32px padding and may grow to ~1440px. Navigation label is **Workboard**; role-aware groups.
- Mobile: top bar with menu and new-task access; sidebar becomes an accessible drawer; primary task list uses cards only if columns cannot remain readable. The goal is usability, not exact desktop imitation.
- Primary navigation: **Tasks**, **Reviews** (awaiting my review), **Employees** (directory/admin management), **Categories** (admin), **Events** (admin), **Settings**. An Overview page is optional, not a dependency of a good task workflow.
- Only expose role-appropriate routes and actions in UI, while all access restrictions remain enforced in the API.

### Task list — PRIMARY WORKSPACE

- Title “Tasks” and single clear **New task** action.
- Under the heading, a view selector: All tasks, Assigned to me, Created by me, Awaiting review, Overdue; admin may have All company tasks.
- Alongside it: prominent search, a structured filter dialog whose fields follow visible columns, sorting, and a column-visibility popover. Show applied filters as removable chips. Don't insert large KPI cards above the table.
- The Status filter contains To do, In progress, In review, Done, Cancelled, and a virtual Overdue option. Overdue means an unfinished task with a due date before today's calendar date in the configured business timezone (Asia/Makassar in this prototype); it is computed from task status and due date and is never persisted as a workflow/database status. Multiple status selections use OR semantics, while separate filter fields combine with AND. Due date From/To remain independent filters. The Overdue predefined view uses this same computed rule.
- Desktop columns: Title (mandatory), Status, Priority, Assignee, Creator, Categories, Due date; optional Created date. Respect column-visibility preferences. Stable width and truncation with accessible full content.
- Task-row hover and keyboard focus should clearly indicate clickability; row opens task detail. Buttons/menus within rows must not inadvertently trigger row navigation.
- Server pagination with meaningful loading, empty, no-search-results, error, and 409-conflict recovery UX. No fabricated search matches or frontend-only filtering of paginated data.
- Sort directly from sortable table headers: each click cycles ascending, descending, then default; only one column is active. Task, status, priority, assignee, creator, due date, and created date are sortable; categories are not. Due dates with no value remain last in either direction. Default is `createdAt DESC, id DESC` for stable pagination. Sort direction is reflected in the URL and local preferences, resets pagination to page 1, and persists through filter, search, and column visibility changes. Use button semantics and `aria-sort`; show restrained directional indicators.
- Future API requirement: accept an allowlisted sort field and direction in `GET /tasks`; apply sorting after authorization and filters, use null-last due-date ordering in both directions, and include a deterministic ID tie-breaker. The prototype sorts its in-memory sample data only.
- Keep search/filter state in URL and selected user preferences in local storage per product spec; never store auth tokens there.

### Task detail — SECONDARY PRIMARY SCREEN

- Desktop two-column composition: wide content/discussion timeline (roughly 65–70%) plus narrower metadata/action area (~30–35%); mobile stacks with workflow action near top.
- Task title, description, creator, assignee, categories, priority, status, due date, audit/activity, comments.
- Workflow primary action derives from role/status: assignee starts or submits; creator/admin approves or rejects; creator/admin can reopen or cancel where permitted. Avoid presenting every transition as equal-sized competing buttons.
- Rejection/reopen/cancellation require clearly labeled reason input in a dialog. Confirm destructive decisions and preserve user input on failures.
- Timeline visually distinguishes **conversation** (comment avatar/body) from **immutable activity** (subtle event row). Avoid a giant card per event.
- Display editable-comment state and 15-minute window gracefully; no comment edit affordance after deadline.

### Forms/admin

- Create/edit task: clear required fields, searchable assignee picker restricted to active users, 1–5 category multi-select, optional due date, priority, description, inline validation. Default values should be reasonable and never silently change user intent.
- Admin employee/invitation/category/event views reuse the same shell/table/form patterns. Don't invent specialized illustration or analytics-heavy layouts for admin.
- Login/invitation acceptance: quiet, focused form with brand identity; no hero image, fake testimonials, marketing copy, or decorative dashboards.

## 6. UI components and tokens

Use existing project Tailwind and a small accessible component library (shadcn/ui if consistent with the codebase); Lucide icons. Add only needed components. Use CSS variables/semantic classes rather than scattered raw hex literals. Optional TanStack Table where its actual features justify the dependency. Keep button variants: primary, secondary, outline, ghost, destructive. Never override semantic danger/warning with terracotta.

Interactions:
- Buttons, menus, dialogs, search inputs, dropdowns: visible hover, active, disabled, focus-visible, loading states.
- Errors: actionable wording near field or section; avoid blaming users, avoid dumping stack traces.
- Mutations: authoritative state refresh/update; success confirmation where useful, no toast spam.
- Concurrent change: explain conflict, offer reload/refetch, don't silently overwrite.
- Modal: focus trap and restoration; Escape behavior appropriate to destructive state; preserve unsaved values.
- Tables: keyboard-operable menus, accessible sort descriptions, labels for icon-only actions.

## 7. Anti-pattern review checklist

Reject implementation if it has:
- gradients, glassmorphism, glow, colorful metric cards, promotional filler, or generic “Welcome back” hero;
- violet/purple brand styling, excessive orange tint, 16px+ radius everywhere, giant shadows, default pill buttons;
- visually decorated but nonfunctional controls, fabricated sample analytics represented as actual data;
- overly sparse task list that hides key work, or 7 unrelated boxes surrounding a simple form;
- placeholder search that does not query the backend, task action buttons that bypass the workflow, or unauthorized options;
- text that fails contrast, inaccessible menus/dialogs, keyboard traps, hover-only functionality, or missing loading/error/empty states.

## 8. Delivery method and checkpoints

1. **Shell + task list**: implement design tokens, font, navigation, primary task list, responsive behavior, loading/error/empty states. Request manual screenshot inspection in browser before expanding styling broadly.
2. **Task form + detail**: reuse tokens, implement create/edit, workflow controls, comment/audit timeline and 409 conflict experience.
3. **Auth/admin pages**: reuse shell and forms. Verify smaller screens and role-dependent UI.
4. **Final QA**: run lint/typecheck/tests/build, inspect keyboard and contrast, manual browser smoke tests, fix layout drift. No fabricated test success.

For each UI milestone, summarize implemented surfaces, decisions/trade-offs, verification, screenshot/manual checks requested from user, schedule risk, and proposed Conventional Commits. Follow repository-local instructions on staging, committing and pushing: no Git write operations without explicit user approval. Keep personal AGENTS/progress files excluded locally per the user’s repository-hygiene preference. Product design documentation may be tracked as `docs/frontend-design.md` if user approves.

## 9. Guidance for Codex

Read this file and the product/architecture specs before frontend implementation. Treat this as an approved design contract; do not choose a new accent, font, theme, visual personality, or dashboard template without an explicit critical-decision review. If existing app code conflicts, explain options and make the smallest safe implementation change. Prefer delivering a **working task list** with excellent information architecture over decorative dashboard UI. Ask the user to inspect the rendered app and provide screenshots after the shell/task list milestone; use manual verification when it saves time/tokens, but run automated checks yourself where feasible. Do not stage, commit, or push without approval.
