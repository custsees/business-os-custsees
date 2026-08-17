# PRP 02: Mission Control migration

> **Epic:** Demo Mode (`demo-mode`)
> **Status:** Not started.
> **Dependencies:** PRP 01.
> **Branch:** `feat/demo-mode-mission-control`, from `main` after PRP 01.
> **Ships:** the epic's one deliberate regression. Mission Control's fixtures
> stop loading unconditionally and start obeying the switch. With demo off —
> the new default — the page shows only real board tasks.

---

## Goal

Turn the app's one permanently-fictional page into a page that tells the truth
by default, without making it feel broken when it's empty.

## The regression, stated plainly

Today `/mission-control` always shows a full workday: 17 tasks across every
column, 5 Slack messages, 4 emails, 5 calendar events. After this PRP, the
first load shows the "In progress on the board" section and nothing else — and
on a fresh installation that section is empty too.

The owner chose this knowingly (epic decision 2, "todo OFF por defecto"). This
PRP's real work is not the gating — that part is small — it is making the
resulting empty page good.

## Ground truth (verified 2026-08-15)

- `src/features/mission-control/stores/mission-control-store.ts` seeds
  `tasks: fixtureTasksAsMissionTasks()` as its **initial state**, and persists
  to `business-os-mission-control` via zustand `persist` with
  `partialize: (s) => ({ tasks: s.tasks })`. `refresh()` and `reset()` both
  re-derive from the fixtures.
- `src/features/mission-control/data/index.ts` exports `FIXTURE_NOW`
  (`2026-08-11T09:30:00-05:00`) and documents, in a comment, why fixture-derived
  "now" is that constant and never `new Date()` — rendering fixtures against
  the real clock opens the page with an empty schedule and every deadline
  overdue. **This pinning is deliberate. Do not change it** (hazard 5).
- All three skins' `MissionControlShell.tsx` read `hasHydrated` and gate
  `workingTasks` on it, then render `<RealBoardTasks />` last. `RealBoardTasks`
  uses `useTasks`/`useProjects` against the real clock and real data — the two
  time bases never share a list, by design.
- `missionControl.fixtureNotice` currently reads "This page runs on a fixed
  fictional workday (2026-08-11) — not today's real date." It is rendered by
  all three shells as `.mc-standfirst`.
- `momentum.ts` derives ring 1's denominator from `fixtureTasksAsMissionTasks()`
  unconditionally — the immutable seed, matched by id against the live list.
  With demo off there are no fixture tasks in the list, so all three rings read
  0/N rather than degrading to `null`. Decide and document what the rings show
  in that state; do not leave it accidental.
- `merge.test.ts`, `selectors.test.ts`, `board-handoff.test.ts` and
  `momentum.test.ts` all import fixture data directly and test pure functions on
  explicit inputs (hazard 8).

## Detailed changes

### 1. Gate the store's seed

The store can no longer seed from fixtures at module scope — demo state isn't
known then. Seed to `[]` and hydrate from fixtures in an effect (or a store
action) once `useDemoMode()` resolves. `hasHydrated` already exists for exactly
this class of "don't render until we know" problem; extend rather than
duplicate it.

Flipping demo **on** seeds fixtures if the persisted store is empty; flipping
**off** stops rendering them but does not destroy the persisted edits (PRP 01's
reset contract).

### 2. Own the empty state

With demo off and no in-progress board tasks, the page must say something
useful. It gets:

- A short empty state explaining that Mission Control shows today's real work,
  and that a demo workday is available in **Settings → Demo** (the epic's
  "signpost, not a second control").
- `RealBoardTasks` promoted from a trailing section to the page's primary
  content when demo is off. Its existing `boardTasks.subtitle` ("Real tasks,
  grouped by project — separate from the fictional data above") is now wrong —
  there is nothing above. Rewrite it, in both locales.

Do this in all three skins. Their shells already diverge; the empty state
should follow each skin's own visual language rather than being one shared
component dropped into three trees.

### 3. Rewrite `fixtureNotice`

It currently states the page's permanent condition. It becomes conditional
copy shown only while demo is on, and should read as disclosure rather than
apology. Render `<DemoBadge />` alongside it.

### 4. Momentum rings

Decide explicitly (and comment the decision, as `momentum.ts` already does for
its seed-vs-live trade-off): with demo off the rings either hide entirely or
read against real board tasks. **Hiding is the recommendation** — the rings
were designed around fixture semantics ("started urgent" comes from the
immutable seed), and pointing them at real data without that seed would be a
different feature wearing the same UI.

Whatever is chosen, `momentum.test.ts` gains a case for it.

## Hazards specific to this PRP

- **Do not un-pin `FIXTURE_NOW`.** It is load-bearing and documented.
- **Do not break the four existing suites.** They test pure functions on
  explicit inputs, so they should pass unchanged — but confirm it, the way
  `mission-control-skins` confirmed its own shared-core boundary rather than
  assuming.
- The store's persisted shape must not change incompatibly. If it does, bump
  `version` and write a `migrate` — a user with 17 fixture tasks in
  localStorage today must not end up with a corrupt store.

## Acceptance

- Demo off (default): no fixture task, message or event renders anywhere on the
  page, in any of the three skins.
- Demo on: the page is byte-for-byte the experience it is today, including the
  pinned 2026-08-11 clock and working Refresh/Reset.
- Toggling demo off and back on restores the user's own edited demo state, not
  a pristine reset.
- An existing user with a populated `business-os-mission-control` key does not
  see a crash or a corrupt board on first load after this ships.
- The empty state links to Settings and reads well in both locales.
- `momentum.test.ts` covers the demo-off case.
- `npx tsc --noEmit`, `npm run test -- --run`, `npm run i18n:lint`,
  `npm run build` clean; the other three MC suites pass unchanged.
