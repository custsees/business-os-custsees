# PRP 02: Mission Control foundation + Day-at-a-glance

> **Epic:** Mission Control (`mission-control`)
> **Status:** Not started.
> **Dependencies:** none (PRP 01 is independent; either order works)
> **Branch:** `feat/mission-control-foundation`, from current `main`.
> **Ships:** `/mission-control` as a real, read-only page — fixtures copied in,
> typed, persisted, routed, nav-linked, role-gated, rendering the
> Day-at-a-glance bento. Interactive task work is PRP 03.

---

## Goal

Stand up the page and its data spine, then deliver the half of the brief that
answers "what needs me today?" — top priorities, messages requiring a
response, today's schedule, waiting-on-someone, and deadlines.

## Ground truth (verified 2026-08-15)

- Fixtures at `C:\repos\master-dev-workshop\fixtures\mission-control-fixtures\`:
  `tasks.json` (17 tasks; `status` ∈ `urgent|todo|blocked|backlog|done`,
  `source` ∈ `slack|gmail|calendar|manual`, each with `id`, `title`,
  `description`, `person`, `dueAt`, `sourceId`, `url`, optional `waitingOn`),
  `slack.json` (5 messages: `channel`, `author`, `sentAt`, `text`,
  `needsResponse`), `gmail.json` (4: `from`, `subject`, `preview`,
  `receivedAt`, `needsResponse`), `calendar.json` (5 events: `title`,
  `startsAt`, `endsAt`, `attendees[]`, `location`). All four carry
  `fictional: true`, a `notice`, `referenceDate: 2026-08-11T09:30:00-05:00`,
  `timeZone: America/Chicago`. `task.sourceId` is a real foreign key back into
  the message/event ids.
- Static JSON in a feature folder is established:
  `src/features/autonomy/data/*.json`, plain `import x from './x.json'`,
  re-exported through a typed `data/index.ts`, **statically bundled, never
  fetched**.
- zustand `persist` has exactly one precedent:
  `src/features/draw/stores/draw-store.ts`.
- **`mc:` is already taken** — `src/shared/stores/tasks-store.ts` uses
  `mc:showBacklog` (`BACKLOG_PREF_KEY`). Do not reuse that prefix.
- `src/lib/permissions.ts` holds `ROUTE_PERMISSIONS`; `owner` short-circuits
  to `true` at the top of `canAccessRoute`.
- `src/shared/components/SidebarNav.tsx` (post nav-regroup) has `PINNED_LINK`
  as a single object above the Command / Measure / Operate groups, plus an
  `isVisible()` helper and a shared `renderLink()`.
- `src/features/tasks/hooks/useTasks.ts` + `src/lib/local-first/` already own
  real-task fetching and caching — read before inventing anything for PRP 04.

## Detailed changes

### 1. Fixtures in-repo — `src/features/mission-control/data/`

Copy all four JSON files plus the source `README.md` verbatim (the README's
"every record is fabricated" statement travels with the data — it's the
provenance record). Add `index.ts` with typed accessors, mirroring
`autonomy/data/index.ts`:

```ts
import slack from './slack.json'
import gmail from './gmail.json'
import calendar from './calendar.json'
import tasks from './tasks.json'

/** All fixture data shares this instant. See FIXTURE_NOW below. */
export const FIXTURE_REFERENCE_DATE = '2026-08-11T09:30:00-05:00'
export const FIXTURE_TIME_ZONE = 'America/Chicago'
```

Types live in `src/features/mission-control/types/index.ts` — ids-and-shape
in TS, no prose (the fixtures' own English strings are content, not UI
chrome; see §6).

### 2. The reference-date decision — write it down

Epic hazard 2: fixtures are pinned to `2026-08-11`, which is not today.
Rendered against the real clock the page looks broken on arrival — an empty
schedule and 17 overdue items.

**Decision: `FIXTURE_NOW = new Date(FIXTURE_REFERENCE_DATE)` is "now" for
every fixture-derived calculation** — "today's schedule", overdue styling,
relative times. Implement it as one exported constant used everywhere, never
`new Date()`, so the page is deterministic and identical on every machine and
every day. Real board tasks in PRP 04 use the real clock; the two are visually
separated sections, so the mixed time bases never appear in one list.

Render a small, non-apologetic marker in the page header noting the data is a
fixed fictional day (one translated line, not a banner or a warning icon).

### 3. Store — `src/features/mission-control/stores/mission-control-store.ts`

zustand + `persist`, modeled on `draw-store.ts`.

```ts
// NOT `mc:` — src/shared/stores/tasks-store.ts already owns `mc:showBacklog`.
const STORAGE_KEY = 'business-os-mission-control'
```

State: the working task list (fixture tasks + manual tasks), plus status
overrides. `persist` with a `version` and an explicit `partialize` so future
shape changes don't corrupt a stored blob. Hydrate post-mount and guard the
first render, the same way `KanbanBoard.tsx:201-205` avoids an SSR hydration
mismatch — this is the known failure mode for persisted zustand in this app.

Selectors this PRP needs (pure, unit-testable, in `lib/`, not the store):
`topPriorities()`, `needsResponse()`, `todaysSchedule()`, `waitingOn()`,
`upcomingDeadlines()`.

### 4. Route, permissions, nav

- `src/app/(main)/mission-control/page.tsx` — thin wrapper rendering
  `<MissionControlShell />` from the feature, `export const metadata =
  { title: 'Mission Control' }`.
- `src/lib/permissions.ts` — `'/mission-control': ['owner', 'admin']`
  (epic decision 8), with a comment saying it matches `/api/tasks`'s own gate.
- `src/shared/components/SidebarNav.tsx` — Mission Control joins Chat above
  the groups (epic decision 7). `PINNED_LINK` is currently a single object;
  widen it to `PINNED_LINKS: readonly NavLink[]` and map over it. Chat stays
  first. Icon: `Compass` or `LayoutDashboard` from lucide-react — not `Radar`
  (that's Deck's).

### 5. Day-at-a-glance — the bento

Art direction is the moodboard (epic decision 4): warm paper ground, vivid
accents, generous spacing, soft rounded tiles of **unequal size**, composed as
a bento — not a uniform card grid. Build it from existing tokens and
`solid-card`/`deck-card` primitives extended with palette accents; do not
introduce a parallel styling system.

Five regions, each one clear heading and minimal chrome:

| Region | Source | Content |
|---|---|---|
| Top priorities | tasks `status: urgent` | title, person, due time |
| Needs a response | slack + gmail `needsResponse: true` | author/from, channel/subject, preview |
| Today's schedule | calendar events on the fixture day | time range, title, location, attendees |
| Waiting on | tasks `status: blocked` | title + `waitingOn` person |
| Deadlines | tasks with `dueAt`, not done, ascending | title, relative due |

One tile is the visual anchor (largest, strongest accent) — top priorities.
Everything else stays quiet. Grid collapses to a single column at 390px.

### 6. i18n boundary — state it explicitly

**UI chrome is translated; fixture content is not.** Headings, labels,
empty states, buttons, `aria-label`s all go through `next-intl` in both
locales. The fixtures' own English strings (task titles, message text, event
names) render as-is — they're fictional *data*, not interface copy, exactly
like a real Slack message wouldn't be machine-translated. Note this in the
feature's README-comment so nobody "fixes" it later, and confirm
`npm run i18n:lint` accepts it without an allowlist entry.

## i18n keys

```
missionControl.title
missionControl.subtitle
missionControl.fixtureNotice
missionControl.sections.priorities
missionControl.sections.needsResponse
missionControl.sections.schedule
missionControl.sections.waitingOn
missionControl.sections.deadlines
missionControl.empty.<section>          × 5
missionControl.waitingOnPerson          ("Waiting on {person}")
nav.missionControl
```

## Verification Plan

### Automated
```bash
npm run typecheck
npm run i18n:lint
npm run test        # new unit tests for the five selectors, against real fixture data
npm run build
```

### Manual (requires a browser — not run in this environment)
1. `/mission-control` renders all five regions with real fixture content.
2. Schedule shows the fixture day's 4 events, not an empty state.
3. 390px: single column, no horizontal scroll, nothing clipped.
4. A `member` session is redirected, not shown a broken page.
5. Reload preserves nothing yet (no writes in this PRP) and doesn't warn about
   a hydration mismatch in the console.
6. Every other route still works — `/board`, `/deck`, `/chat`, `/settings`.

## Deliberately out of scope for this PRP

- Filters, task board, task detail, manual creation, status changes,
  Refresh/Reset — PRP 03.
- Reading or writing real board tasks — PRP 04.
