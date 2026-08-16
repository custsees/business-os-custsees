# PRP 05: Calendar demo data

> **Epic:** Demo Mode (`demo-mode`)
> **Status:** Not started.
> **Dependencies:** PRP 01.
> **Branch:** `feat/demo-mode-calendar`, from `main` after PRP 01.
> **Ships:** a demo week that follows the real clock — meetings, focus blocks,
> all-day events, multiple calendars — without touching Google or the mirror.

---

## Goal

Make `/calendar` demonstrable on any date, forever. This PRP is where hazard 5
(fixture time bases) actually bites: a calendar pinned to a fixed date is an
empty calendar the day after that date passes.

## Ground truth (verified 2026-08-15)

- The calendar reads `/api/calendar/events` and `/api/calendar/sources`;
  connection state comes from `/api/calendar/oauth/status`.
  `useCalendarCommandCenter.ts`, `useCronCalendarLayer.ts` and
  `useGoogleCalendarConnections.ts` are the three hooks.
- `useCronCalendarLayer` overlays scheduled cron runs onto the grid — a second,
  independent data source on the same surface.
- Writes go through `/api/calendar/events` and, for the agent, the
  single-pen script `integrations/calendar/agent-event.py`. **`docs/
  CALENDAR-AND-CRONS.md` is emphatic that nothing writes to Google directly.**
  Demo mode must not become a second pen.
- `src/lib/local-first/browser-store.ts` also caches events
  (`listLocalEvents` / `upsertLocalEvent`, same queue-by-default signature as
  tasks) — the same sealing requirement PRP 04 established applies here.

## Detailed changes

### 1. The dataset — `src/features/calendar/data/demo/`

Bilingual JSON, same convention as PRP 04. Content requirements:

- **Clock-relative, generated at read time**, not pinned. Express every event
  as an offset from "the Monday of the current week" so the demo always lands
  on the visible grid — in any month, any year, at any zoom level the calendar
  offers.
- Two or three distinct calendars (work / personal / family) so the source
  colouring and the `/api/calendar/sources` filter are demonstrable.
- A realistic mix: back-to-back mornings, a protected focus block, one all-day
  event, one multi-day event, one recurring-looking series, and at least one
  event with attendees.
- Fictional names and `example.com` addresses only, per the provenance rule.

### 2. Interception

Each of the three hooks checks `useDemoMode()` and early-returns the demo
dataset instead of fetching. `useGoogleCalendarConnections` should report a
fictional *connected* account while demo is on — a demo calendar that also
shows "not connected" chrome demos the wrong thing.

`useCronCalendarLayer` gets a small set of demo cron runs so the overlay is
visible too; without it, a demonstrably empty layer reads as a broken feature.

### 3. Writes

Same sealed contract as PRP 04: creating, moving or deleting an event while
demo is on lands in a `persist`ed store at `demoStoreKey('calendar')` and
reaches neither `/api/calendar/events` nor `upsertLocalEvent`. Prove it with
the same stub-and-throw unit test.

## Hazards specific to this PRP

- **Do not become a second pen.** `docs/CALENDAR-AND-CRONS.md` says one script
  owns Google writes. Nothing in this PRP may issue a Google call, even in
  demo mode — which the client-side interception rule already guarantees, but
  state it in the code comment so a future edit doesn't quietly break it.
- The demo *connected account* must be unmistakably fictional in the UI (name
  and address both), or someone will believe their real calendar is linked.
- Timezone: the calendar renders in the browser's zone. Generate demo events
  in local time, not UTC, or they drift by hours for anyone outside the
  author's zone.

## Acceptance

- Demo on: the current week is populated on any real date — verify by faking
  the system clock forward a year in a unit test over the generator, not by
  eye.
- Demo on: source filters, the cron overlay, and event detail all work.
- Demo on: creating/moving/deleting an event succeeds with
  `/api/calendar/events` and `upsertLocalEvent` both stubbed to throw.
- Demo off: `/calendar` is identical to today; no demo event exists in the
  mirror, in Google, or in the local-first cache.
- `resetDemoSurface('calendar')` restores the pristine week.
- `npx tsc --noEmit`, `npm run test -- --run`, `npm run i18n:lint`,
  `npm run build` clean.
