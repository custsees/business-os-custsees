# EPIC: Mission Control (`mission-control`)

> **Status: done.** Scoped 2026-08-15 from an owner-supplied brief plus source
> materials in a separate repo (`C:\repos\master-dev-workshop\`), with all
> eight open decisions confirmed via AskUserQuestion (see Fixed decisions).
> Shipped in PRs #115-#118. This status block and the folder's location
> (moved from `PRPs/epics/` to `PRPs/completed/epics/` here) were stale until
> the `demo-mode` epic's scoping pass caught it 2026-08-16 — see that epic's
> own README for the finding and `docs/DEMO-MODE.md` for what Mission
> Control's fixtures look like now that they're demo-mode-gated (PRP 02 of
> that epic) rather than always-on.

## Goal

Add a **Mission Control** page to this app: a responsive personal-workday
dashboard that answers "what do I need to deal with today?" in one screen —
top priorities, messages awaiting a reply, today's schedule, what's blocked on
someone else, and what's due — over fictional, deterministic fixture data,
alongside the real board's in-progress tasks.

This is a page inside the existing app, not a new app: same Next.js routing,
the same `nav-item`/`solid-card`/token-driven styling, the same i18n
contract, the same permissions module. It also brings the app a **three-palette
theming system**, derived from the supplied moodboard and applied app-wide.

## Source materials (read-only, outside this repo)

- `C:\repos\master-dev-workshop\fixtures\mission-control-fixtures\` —
  `slack.json` (5 messages), `gmail.json` (4 messages), `calendar.json` (5
  events), `tasks.json` (17 tasks), plus a `README.md` stating every record is
  fabricated for a public workshop. All four share
  `referenceDate: 2026-08-11T09:30:00-05:00` and `timeZone: America/Chicago`;
  ids are stable so a refresh can't duplicate.
- `C:\repos\master-dev-workshop\assets\mission-control-moodboard.png` — art
  direction only.

These are **copied into** `src/features/mission-control/data/` (statically
imported, the same way `src/features/autonomy/data/catalog.json` is), not
read across repos at runtime. No network, no credentials, no real accounts.

## Scope

1. [01-palette-system.md](01-palette-system.md) — three app-wide palettes
   (`acrylic`, `chartreuse`, `tissue`), each with light and dark variants, on a
   new `[data-palette]` axis, plus the Settings picker. Independent of Mission
   Control; ships and is valuable on its own.
2. [02-foundation-and-glance.md](02-foundation-and-glance.md) — fixtures,
   types, adapters, the persisted store, the route + nav + permissions, and the
   Day-at-a-glance bento. Ships a real, read-only page.
3. [03-task-board-and-filters.md](03-task-board-and-filters.md) — the fixture
   task board, source filters, task detail, manual task creation, status
   updates, and the Refresh / Reset controls.
4. [04-board-integration-and-polish.md](04-board-integration-and-polish.md) —
   real board tasks read into the page, the per-task "Send to board" handoff,
   and the accessibility / 390px / regression pass.

## Fixed decisions

Confirmed with the owner 2026-08-15, eight questions:

1. **Data source: fixtures + real board tasks.** The messages, schedule, and
   the dashboard's own task set come from the fixtures; a distinct section
   reads genuinely in-progress tasks from the real `tasks` table, grouped by
   project. The two are never blended into one list — see Hazard 3.
2. **Board handoff: an explicit per-task "Send to board" action.** Mission
   Control tasks live in Mission Control. Promoting one writes a real row via
   `POST /api/tasks` and links to it. Creating a manual task does *not*
   silently write to the board, which would contradict decision 6's Reset
   semantics.
3. **Palettes are app-wide** (not Mission-Control-only).
4. **Art direction: follow the moodboard as shipped, not the brief's wording.**
   The brief says "warm palette"; the image is warm-*ground* (bone/cream paper
   with visible tooth) carrying **vivid, high-chroma accents** — cobalt,
   electric blue, acid lime/chartreuse, hot pink, coral red, violet, butter
   yellow — in glossy acrylic, crumpled tissue, felt, halftone and checkerboard
   materials, composed as a bento of paper tiles. The three palettes each take
   one accent family from it. Nothing in the image is muted or earth-toned;
   that phrase in the brief is not followed.
5. **Each palette has light AND dark variants** — 3 × 2. **This supersedes the
   more general "palettes replace light/dark" answer given a question earlier
   in the same session**: palette becomes a *new, orthogonal* axis and the
   existing light/dark/system toggle survives untouched. Recorded explicitly
   because the two answers read as contradictory out of context; the specific
   one wins.
6. **Persistence: `localStorage` via zustand `persist`**, following the one
   existing precedent (`src/features/draw/stores/draw-store.ts`). Manual tasks
   and status changes survive reload; Reset is a local state wipe that never
   touches Supabase.
7. **Nav: pinned at the top alongside Chat**, above the Command / Measure /
   Operate groups — this is a "start your day here" surface, not something you
   navigate down to.
8. **Role gate: owner/admin**, matching `/api/tasks`'s own gate. Same posture
   as `/deck` and `/capabilities`; a member never sees a half-broken page.

## Known hazards, named up front

1. **The `mc:` localStorage prefix is already taken.** `src/shared/stores/
   tasks-store.ts` uses `mc:showBacklog` (`BACKLOG_PREF_KEY`) — "mc" there
   means *mission control* in the older, app-wide sense, not this page. Mission
   Control's own store must namespace differently
   (`business-os-mission-control` matches the theme context's
   `business-os-theme` convention better anyway). Grep before choosing a key.
2. **The fixtures' reference date is not today.** Everything is pinned to
   `2026-08-11T09:30:00-05:00`. Rendered against the real clock, "today's
   schedule" is empty and every deadline is overdue — the page would look
   broken on arrival. PRP 02 must decide and document one approach (proposed:
   treat the fixture `referenceDate` as "now" for all fixture-derived
   relative time, clearly and non-apologetically, since the data is openly
   fictional) and apply it consistently.
3. **Two incompatible status vocabularies.** The fixtures use
   `urgent | todo | blocked | backlog | done`; the real board uses
   `backlog | todo | in_progress | done | archived`
   (`TaskStatus`, `src/types/database.ts:496`). Only `todo`/`backlog`/`done`
   overlap. "Send to board" needs an explicit, tested mapping — `urgent` and
   `blocked` have no board equivalent and must not be silently dropped to
   `backlog` without saying so in the UI.
4. **~80 tokens in `:root`, only ~54 overridden in `.dark`.** A new palette
   that redeclares only the 54 will inherit the other ~26 from `:root`
   (`--gold*`, `--brand*`, `--success/--error/--warning`, every `--dept-*`,
   all `--ease-*`/`--duration-*`). Some of those are *deliberately*
   theme-static identity colors (the department hues, semantic status colors)
   and must stay static across palettes too; others (`--gold`, `--brand`) are
   brand accents a palette legitimately wants to change. PRP 01 must classify
   all ~80 explicitly rather than discovering the split by trial.
5. **`/api/tasks` PATCH accepts a `'review'` status that exists nowhere** in
   `TaskStatus` or the Kanban columns (`src/app/api/tasks/route.ts:114`) —
   pre-existing, unrelated to this epic, noted so nobody "fixes" it here or
   copies it into the new mapping.
6. **Board drag-and-drop bypasses the API.** `KanbanBoard.tsx:181` writes
   `supabase.from('tasks').update(...)` directly from the client. Mission
   Control must go through `POST /api/tasks` / `PATCH /api/tasks` instead —
   the desktop (Tauri) build has no browser session, per `AGENTS.md`.

## Deliberately out of scope

- Any real Slack / Gmail / Google Calendar connection. The fixtures are the
  only data source for those three, permanently, in this epic.
- Two-way sync between Mission Control and the board. The handoff is one-way
  and explicit (decision 2).
- Changing `/api/tasks`'s role gate, or the `'review'` status inconsistency
  (hazard 5).
- Replacing or removing the light/dark toggle (decision 5).
- A `mission-control` entry in `installation_modules`. The page is
  fixture-backed and owner/admin-gated; a module toggle can be added later if
  a real installation wants it hidden, but nothing in this epic needs one.
