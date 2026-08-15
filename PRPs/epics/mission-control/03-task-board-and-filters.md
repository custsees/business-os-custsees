# PRP 03: Task board, filters, detail, and Refresh / Reset

> **Epic:** Mission Control (`mission-control`)
> **Status:** Not started.
> **Dependencies:** PRP 02 (foundation + store)
> **Branch:** `feat/mission-control-task-board`, from current `main`.
> **Ships:** the interactive half — a fixture task board, source filters, task
> detail, manual task creation, status updates, and the Refresh / Reset
> controls with their exact merge semantics.

---

## Goal

Make the page operable: see the fixture tasks as a board, filter by where they
came from, open one for detail, create your own, change statuses, and use
Refresh / Reset without losing work.

## Ground truth

- PRP 02 leaves a persisted zustand store at
  `business-os-mission-control` holding the working task list, plus pure
  selectors in `src/features/mission-control/lib/`.
- Fixture task statuses: `urgent | todo | blocked | backlog | done`. Sources:
  `slack | gmail | calendar | manual`. `tasks.json` already ships two
  `source: "manual"` rows (`task-011`, `task-012`, `sourceId:
  fixture-manual-001/002`) — **these are fixture data, not user-created**, and
  Reset must restore them while Refresh must not treat a user's own manual
  task as one of them.
- The fixtures' `README.md` states the intended contract verbatim: *"Refresh
  inserts missing fixture records, preserves existing task statuses, and never
  overwrites user-created manual tasks. Reset deliberately restores the
  original fictional dataset."*
- Fixture ids are stable (`task-001`…`task-017`), which is what makes an
  id-keyed merge safe.
- `src/features/deck/components/library/CatalogToolbar.tsx` is the app's
  established search + chip-filter component (an "all" pill plus per-value
  pills); `EmptyCatalog.tsx` is the matching empty state. Both are already
  reused cross-feature (`AgentsTab`, and the guide glossary).

## Detailed changes

### 1. Refresh / Reset semantics — the load-bearing logic

Implement as **pure functions** in
`src/features/mission-control/lib/merge.ts`, unit-tested against the real
fixture file, not the store:

```ts
/** Adds fixture tasks whose id is absent. Never mutates an existing task —
 *  a status the user changed stays changed. Never touches user-created tasks. */
export function refreshTasks(current: MissionTask[], fixtures: MissionTask[]): MissionTask[]

/** Restores the fixture set exactly. Drops user-created tasks and every
 *  status override — that is the point of Reset, and the UI must say so
 *  before it runs. */
export function resetTasks(fixtures: MissionTask[]): MissionTask[]
```

User-created tasks need an unambiguous marker — an `origin: 'user'` field set
at creation, **not** `source === 'manual'`, because two fixture rows already
carry that source. Getting this wrong silently deletes the user's tasks on
Refresh; it is the highest-risk line in the epic.

Reset is destructive to local work, so it asks for confirmation first and
names what it will discard ("removes N tasks you created and restores every
status"). Refresh is additive and needs no confirmation.

### 2. Task board

Group the working task list by fixture status in a fixed order — `urgent`,
`todo`, `blocked`, `backlog`, `done` — as columns on desktop, stacked
sections at 390px. Use the fixture vocabulary as-is here; the board's own
`in_progress`/`archived` vocabulary is a PRP 04 concern and must not leak in.

Cards show title, person, source badge, and due time; `blocked` cards show
`waitingOn`. Each card is a real `<button>` (or a focusable element with a
proper role) — the whole card opens detail, keyboard included.

### 3. Filters

Slack / Gmail / Calendar / Manual, plus "All", driven by the store or the URL.
Reuse `CatalogToolbar`'s chip pattern rather than writing new filter chips;
if its search input isn't wanted here, use its `ChipGroup` shape directly.
Filtering applies to the board *and* the Day-at-a-glance regions from PRP 02,
so the whole page answers "just my Slack work" coherently — state it in one
place and pass it down.

An empty filter result uses `EmptyCatalog`, not a blank column.

### 4. Task detail

A panel (or a modal at 390px) showing everything the fixture carries:
description, person, source + the originating message/event resolved through
`sourceId`, `dueAt`, `waitingOn`, and the `url` as an external link. The
`sourceId` join is the detail worth getting right — it's what turns "a task"
into "the Slack message this came from."

Focus moves into the panel on open, is trapped while it's open, and returns to
the invoking card on close. `Escape` closes.

### 5. Manual task creation + status updates

A form creating a task with `origin: 'user'`, `source: 'manual'`, a generated
id that cannot collide with `task-0NN`, and required title (everything else
optional). Status changes are a control on the card and in the detail panel —
**not drag-and-drop**, which would be a large accessibility surface for no
brief requirement. Both write through the store, so both persist.

## i18n keys

```
missionControl.board.title
missionControl.board.status.<urgent|todo|blocked|backlog|done>   × 5
missionControl.filters.label
missionControl.filters.<all|slack|gmail|calendar|manual>         × 5
missionControl.detail.<description|person|source|due|waitingOn|openLink|close>
missionControl.new.<button|title|titleLabel|descriptionLabel|dueLabel|submit|cancel>
missionControl.refresh.<button|added|noneAdded>
missionControl.reset.<button|confirmTitle|confirmBody|confirm|cancel>
missionControl.empty.filtered
```

## Verification Plan

### Automated
```bash
npm run typecheck
npm run i18n:lint
npm run test    # merge.ts: refresh adds only missing ids; refresh preserves a
                # changed status; refresh keeps a user task; reset restores 17
                # and drops user tasks — all against the real fixture file
npm run build
```

### Manual (requires a browser — not run in this environment)
1. Change a status → Refresh → the change survives.
2. Create a task → Refresh → it survives. → Reset → it's gone, after a
   confirmation that said so.
3. Reset restores exactly 17 tasks including the two `source: manual` fixture
   rows.
4. Each filter narrows both the board and the glance regions; "All" restores.
5. Detail opens from keyboard, traps focus, `Escape` closes, focus returns.
6. Everything survives a reload; no hydration-mismatch console warning.
7. 390px: columns stack, the form and detail panel are usable.

## Deliberately out of scope for this PRP

- Any contact with the real `tasks` table — PRP 04.
- Drag-and-drop reordering (deliberate, see §5).
- Editing a fixture task's title/description. Status is the only mutation.
