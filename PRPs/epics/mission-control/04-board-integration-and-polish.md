# PRP 04: Real board integration + accessibility / responsive pass

> **Epic:** Mission Control (`mission-control`)
> **Status:** Not started.
> **Dependencies:** PRP 03 (and therefore PRP 02)
> **Branch:** `feat/mission-control-board-integration`, from current `main`.
> **Ships:** real in-progress board tasks on the page, the one-way "Send to
> board" handoff, and the accessibility / 390px / no-regression pass the brief
> asks for.

---

## Goal

Connect Mission Control to the real board in the two directions the epic
allows: **read** genuinely in-progress tasks grouped by project, and **write**
one task at a time through an explicit, user-initiated handoff.

## Ground truth (verified 2026-08-15)

- `tasks` table columns (`src/types/database.ts:520`): `id`,
  `sequence_number`, `title`, `description`, `status`, `priority`, `tags[]`,
  `due_at`, `project_id`, `parent_task_id`, `position`, … Join tables
  `task_assignees`, `task_labels`.
- `TaskStatus = 'backlog' | 'todo' | 'in_progress' | 'done' | 'archived'`
  (`database.ts:496`). Kanban columns are
  `VISIBLE_STATUSES = ['backlog','todo','in_progress','done']`
  (`KanbanBoard.tsx:39`).
- `projects` table: `id`, `name`, `color`, `position`, `status`
  (`'active' | 'closed'`). `tasks.project_id` is nullable.
- **`/api/tasks` is session-authed, owner/admin** — `requireTaskUser()` uses
  the Supabase SSR cookie session + `hasRole(user.id,'owner','admin')`,
  returning 401/403, then queries with the *service* client.
  - `GET` → `{ tasks: [...] }`, limit 1000.
  - `POST` body: `{ title (required, trimmed), description?, status?
    (default 'backlog'), priority? (default 0), due_at?, assignee_id?,
    label_ids?: string[], project_id? }` → `{ task }`.
  - `PATCH` body: `{ id, status?, project_id? }` **only** — no title or
    description edit path exists.
- `src/features/tasks/hooks/useTasks.ts` + `src/lib/local-first/`
  (`listLocalTasks`, `cacheSnapshot`, `getCachedSnapshot`,
  `onLocalFirstChanged`) already own real-task fetching and caching. Reuse;
  do not add a second fetch path.
- **Pre-existing, do not "fix" here:** `src/app/api/tasks/route.ts:114`
  accepts a `'review'` status that exists in neither `TaskStatus` nor the
  board. **Do not add it to the mapping** in §2 — mapping to it would write a
  row no board column renders.
- **Do not copy `KanbanBoard.tsx:181`'s pattern** — it writes
  `supabase.from('tasks').update(...)` straight from the client. `AGENTS.md`
  requires owner-scoped writes to go through an API route, because the Tauri
  desktop build has no browser session. Mission Control uses
  `POST`/`PATCH /api/tasks`.

## Detailed changes

### 1. Real in-progress tasks, grouped by project

A section distinct from PRP 03's fixture board — separate heading, visually
separated — reading real tasks with `status === 'in_progress'`, grouped by
project (`projects.name` + `color`), with a group for `project_id: null`.

Two rules that keep the page honest:
- **Never merge the two task sets into one list.** They have different status
  vocabularies, different time bases (fixture `FIXTURE_NOW` vs. the real
  clock, per PRP 02 §2), and one is fictional. Adjacent sections, clearly
  labelled, is the whole design.
- **Degrade quietly.** No Supabase configured, an empty board, or a failed
  fetch renders an empty state, never an error that makes the fixture half
  look broken. This page must still open on a fresh clone.

Read through `useTasks`/`local-first`, filtering client-side, rather than
adding a query parameter to `/api/tasks`.

### 2. "Send to board" — the one-way handoff

An explicit per-task action (card + detail panel), never automatic.

**Status mapping** — epic hazard 3. The two vocabularies only share
`todo`/`backlog`/`done`:

| Mission Control | → board | Note |
|---|---|---|
| `todo` | `todo` | direct |
| `backlog` | `backlog` | direct |
| `done` | `done` | direct |
| `urgent` | `todo` | **no board equivalent** — the UI must say the urgency isn't carried, not silently drop it |
| `blocked` | `todo` | **no board equivalent** — same; `waitingOn` goes into the description so it isn't lost |

Never map to `in_progress` (that would claim work started), `archived`, or
`'review'` (see ground truth).

`POST /api/tasks` with `title`, a `description` that preserves the source,
person, `waitingOn`, and the fixture `url`, plus the mapped `status`, and
`due_at` from `dueAt`. On success: record the returned task id on the Mission
Control task, switch the action to a link to `/board`, and never offer to send
the same task twice. On 403, say the role is insufficient rather than failing
silently.

The sent task **stays** in Mission Control — this is a copy-forward, not a
move, so Reset still behaves exactly as PRP 03 defined. Say so in the
confirmation.

### 3. Accessibility, responsive, and regression pass

The brief's explicit closing requirements, verified here rather than assumed
across PRPs 02–03:

- Every interactive element keyboard-reachable in a sensible order, with a
  visible focus ring that clears contrast on **all six** palette × mode
  combinations from PRP 01.
- Real headings (`h1`/`h2`) per section, landmarks, `aria-live` on the
  Refresh/Reset result, no color-only status encoding (icon or text too).
- `prefers-reduced-motion` respected by anything that animates.
- 390px and desktop both verified; no horizontal body scroll at any width.
- **The rest of the app still works** — `/board`, `/deck`, `/chat`,
  `/capabilities`, `/guide`, `/settings`, `/autonomia`, `/finanzas`.

## i18n keys

```
missionControl.boardTasks.title
missionControl.boardTasks.subtitle
missionControl.boardTasks.noProject
missionControl.boardTasks.empty
missionControl.boardTasks.unavailable
missionControl.send.<button|confirmTitle|confirmBody|confirm|cancel>
missionControl.send.statusNotCarried      ("Urgent and Blocked aren't board statuses — this arrives as To do.")
missionControl.send.sent
missionControl.send.viewOnBoard
missionControl.send.failedRole
```

## Verification Plan

### Automated
```bash
npm run typecheck
npm run i18n:lint
npm run test      # status-mapping unit tests: every fixture status maps to a
                  # real TaskStatus; none maps to in_progress/archived/'review'
npm run build
```

### Manual (requires a browser + a configured Supabase — not run in this environment)
1. In-progress board tasks appear grouped by project, with an ungrouped bucket.
2. With Supabase unreachable, the section empty-states and the fixture half
   still renders.
3. Send an `urgent` task → a real board row appears in **To do**, the UI having
   said the urgency wouldn't carry; description retains source/person/link.
4. Send a `blocked` task → `waitingOn` is preserved in the description.
5. The sent task remains in Mission Control; the action becomes a board link
   and can't be re-sent.
6. Reset still restores 17 fixture tasks and does not delete the board rows
   that were sent.
7. Full keyboard pass, both viewports, all six palette × mode combinations.
8. Every other route still works.

## Deliberately out of scope for this PRP

- Two-way sync, or reflecting a board-side status change back into Mission
  Control (epic "Out of scope").
- Widening `/api/tasks` to members, or fixing the `'review'` status.
- Sending more than one task at a time.
