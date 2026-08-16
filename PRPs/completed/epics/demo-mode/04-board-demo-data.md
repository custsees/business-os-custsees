# PRP 04: Board demo data

> **Epic:** Demo Mode (`demo-mode`)
> **Status:** Not started.
> **Dependencies:** PRP 01. Reads better after PRP 02 (hazard 6 concerns both).
> **Branch:** `feat/demo-mode-board`, from `main` after PRP 01.
> **Ships:** a demo Kanban — projects, tasks across every column, assignees,
> labels, due dates — that is fully draggable and editable, and that **cannot
> reach Supabase**.

---

## Goal

Make `/board` demonstrable, and prove the write path is sealed. This is the
epic's hardest PRP: the Board is the one surface with no API route to
intercept and the one surface whose local cache is shared with real data.

## Ground truth (verified 2026-08-15)

- `src/features/tasks/hooks/useTasks.ts` reads via `createClient()` — the
  **anon Supabase client, directly from the browser**. There is no
  `/api/tasks` in the route list. Server-side interception is impossible here;
  this is what forced the epic's client-side interception rule.
- It also imports from `@/lib/local-first`: `listLocalTasks`,
  `localTaskToTaskWithAssignees`, `onLocalFirstChanged`, `cacheSnapshot`,
  `getCachedSnapshot`.
- **`src/lib/local-first/browser-store.ts` maintains a sync queue.**
  `upsertLocalTask(task, queue = true)` enqueues by default, and `syncNow()`
  drains the queue to `/api/local-first/sync`. A demo task written through
  that path would be **uploaded to the real database** the next time sync
  runs. This is hazard 2, and it is the single most important thing this PRP
  must get right.
- `src/shared/stores/tasks-store.ts` holds board UI state and already owns an
  `mc:showBacklog` key (unrelated to Mission Control — noted in
  `mission-control-store.ts`'s own header comment). Do not add demo state
  there.
- `useProjects` (`src/features/projects/hooks/useProjects.ts`) is the parallel
  read for the colored project buckets; demo needs both.

## Detailed changes

### 1. The dataset — `src/features/tasks/data/demo/`

Bilingual JSON following `src/features/autonomy/data/copy.{es,en}.json`, not
`messages/*.json` (epic hazard 11). Content requirements:

- 4–5 projects with distinct colors and an open/closed mix, so `/board`'s
  project lifecycle is demonstrable.
- ~20 tasks spread across every column the board renders, including at least
  one blocked, one with a due date in the past, one with subtasks, and one
  with no project.
- Stable ids prefixed `demo-`, so a demo row is identifiable anywhere by
  inspection.
- Clock-relative dates (hazard 5) — computed as offsets from `Date.now()` at
  build time, never pinned. A board whose every task is overdue demos badly.
- Fictional names/companies only, carrying the provenance notice
  `src/features/mission-control/data/README.md` establishes.

### 2. Read interception

`useTasks` and `useProjects` each check `useDemoMode()` first. When on: return
the demo dataset merged with the demo-local store, and **never construct a
Supabase client or call `listLocalTasks`/`getCachedSnapshot`**. Early-return
before any real data path runs — do not fetch-then-discard.

### 3. Write interception — the sealed path

Every mutation the board can perform (create, drag/status change, edit, assign,
label, delete, project assignment) must, while demo is on, land in a
`persist`ed zustand store at `demoStoreKey('board')` and go **nowhere else**.

Specifically:

- No `supabase.from('tasks')` call.
- No `upsertLocalTask` call — not even with `queue = false`. The demo store is
  separate from the local-first cache, full stop. Mixing demo rows into a cache
  that also holds real rows is the corruption bug hazard 2 names, and
  `queue = false` only defers it (a later `cacheSnapshot` or a desktop sync
  path could still pick them up).
- No `emitLocalFirstChanged()`.

**Prove it, don't assert it.** Add a unit test that drives the demo write path
with `upsertLocalTask` and the Supabase client both stubbed to throw, and
asserts the mutation still succeeds. That test is the acceptance criterion for
this PRP; a manual click-through cannot establish it and this environment
cannot run one anyway.

### 4. Hazard 6 — what `RealBoardTasks` means now

Mission Control's `RealBoardTasks` section reads `useTasks`. Once this PRP
lands, that hook returns demo tasks while demo is on — so a section explicitly
labelled "Real tasks… separate from the fictional data above" would silently
start showing fiction.

Answer it explicitly rather than letting import order decide. **Recommendation:
it follows demo mode like everything else** — with demo on the whole page is
demo, which is coherent; the alternative (one section punching through to real
data while the rest is fictional) is the confusing option, and PRP 02 already
rewrites that subtitle. Whatever is chosen, comment it at the call site.

## Acceptance

- Demo on: `/board` shows the full demo dataset; dragging, editing, creating
  and deleting all work and survive a reload.
- Demo on, with the Supabase client and `upsertLocalTask` both stubbed to
  throw: every mutation still succeeds (unit test).
- Demo off: `/board` is identical to today, and **no demo row appears** — check
  the `tasks` table and the local-first cache, not just the UI.
- Turning demo off after editing demo tasks, then on again, restores the edits.
- `resetDemoSurface('board')` returns the board to the pristine dataset.
- No demo id ever appears in the local-first sync queue.
- `npx tsc --noEmit`, `npm run test -- --run`, `npm run i18n:lint`,
  `npm run build` clean.
