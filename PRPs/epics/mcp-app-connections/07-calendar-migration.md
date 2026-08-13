# PRP 06: Google Calendar Migration onto Composio

> **Epic:** MCP App Connections (`mcp-app-connections`)
> **Status:** Not started. **Separable — read the warning below before
> starting.**
> **Dependencies:** PRPs 01–06, all landed, plus **one real connection proven
> end-to-end in a live chat turn**. This PRP is the only one that can break a
> working surface, so it does not begin on unproven infrastructure — and PRP
> 06's health checks and run log are exactly what will tell you whether the
> Composio calendar path is actually reliable before you retire the native one.
> **Branch:** `feat/calendar-composio-migration`, off `main`. Commit by phase
> (read path → write path → sync → retire native OAuth → docs), PR to `main`.

---

## Warning before starting

This PRP exists because of the owner's decision 2 (2026-08-12), taken against
this epic's recommendation to keep Calendar native. Its cost is real and
should be re-confirmed before anyone starts:

- It retires a **working, verified, self-service** integration.
- It touches **10 API routes**, 2 daemon tools, `src/lib/calendar/`
  (`google-calendar.ts`, `mirror.ts`), the `calendar_events` /
  `calendar_accounts` mirror, the task↔event link table, the `/calendar`
  surface, and `integrations/calendar/agent-event.py`.
- It contradicts a standing rule in `AGENTS.md`: *"NEVER write to Google
  directly; this pen updates Google + the local mirror in one move."* That
  rule is not decoration — the mirror is what `/calendar` renders and what
  `query_events` reads. **The migration is only safe once something else
  keeps the mirror true.**

PRPs 01–05 deliver the complete feature the owner asked for. If this one is
deferred or split into its own epic, nothing is stranded. **Recommended:
land 01–05, live with both calendar paths for a while, then decide.** If it
proceeds, the sequencing below exists to keep the mirror correct at every
step.

## Ground truth

- **API routes** (`src/app/api/calendar/`): `route.ts`, `events/route.ts`,
  `events/[eventId]/route.ts`, `sources/route.ts`, `sync/route.ts`,
  `agent/route.ts`, and `oauth/{start,callback,status,disconnect}/route.ts`.
- **Libraries**: `src/lib/calendar/google-calendar.ts` (Google API calls) and
  `src/lib/calendar/mirror.ts` (mirror writes). Only these two plus
  `api/calendar/route.ts` and `agent-event.py` touch `calendar_events` —
  a grep-verified, encouragingly small blast radius for the data layer.
- **Schema** (`supabase/migrations/20260525_calendar_command_center.sql`):
  `calendar_accounts`, `calendar_events` (mirror; unique on
  `(google_event_id, account_type)` and on `(account_email,
  google_calendar_id, google_event_id)`), and a task↔event link table unique
  on `(task_id, account_email, google_calendar_id, google_event_id)`.
  **Those uniqueness constraints are the migration's real design
  constraint** — Composio's event identifiers must map onto them, or the
  dedup that keeps the calendar from doubling every event stops working.
- **Daemon tools**: `daemon/src/agent/tools/calendar.ts` — `queryEventsTool`
  (`:16`) and `createEventTool` (`:28`). Both go through the app, not Google.
- **UI**: `IntegrationsTab.tsx:116-180`'s `GoogleCalendarCard`, with its
  two-connection model (`personal` / `business`) via
  `useGoogleCalendarConnections`. **Composio's connection model is one
  connected account per toolkit per installation** (decision 3) — reconciling
  two named calendar connections against that is this PRP's first real design
  problem, not an afterthought. Composio does allow multiple accounts under
  `link()`; the mapping from `account_type` to a specific connected account
  must be explicit and stored.
- **The unregistered cron**: `AGENTS.md`'s known-gaps section records that the
  family-finance epic's calendar-sync cron **ships unregistered**, with
  acceptance "run twice, zero duplicate events," untestable without writing
  into the family's real Google Calendar. This PRP inherits that unfinished
  business — it cannot claim the sync path works without confronting it.

## Design

### Phase order (each phase independently shippable and revertible)

**Phase 1 — read path behind a flag.** Connect Google Calendar through the
catalog (PRPs 01–04) *alongside* the native connection. Add a resolution
switch (env or `installation_modules` row) that makes `queryEventsTool` and
`GET /api/calendar/events` read from Composio instead of Google. Both write
paths still go through the pen. **Nothing is retired.** Compare the two reads
over a real week and confirm they agree before proceeding.

**Phase 2 — write path.** Route `createEventTool` and `POST
/api/calendar/events` through Composio's calendar actions, then **write the
mirror in the same operation** — this is the pen's invariant, and it moves
into the app rather than disappearing. Until this phase is proven, the
`AGENTS.md` rule stands unchanged.

**Phase 3 — sync.** Replace `sync/route.ts`'s Google polling with Composio's
equivalent, preserving both uniqueness constraints. This is where the
inherited "run twice, zero duplicate events" acceptance must finally be run
for real, against a real calendar, by the owner.

**Phase 4 — retire native.** Only after 1–3 are proven: delete the four
`oauth/*` routes, `google-calendar.ts`'s Google-specific client,
`useGoogleCalendarConnections`, `GoogleCalendarCard`, and
`integrations/calendar/agent-event.py`. Update `AGENTS.md`'s operator table
(the pen row and the "NEVER write to Google directly" rule),
`docs/CALENDAR-AND-CRONS.md`, and `.env.example`'s Google OAuth variables.

**Keep `calendar_events` and `calendar_accounts`.** The mirror is not a Google
implementation detail — it is what `/calendar` renders, what `query_events`
reads, and what makes the surface work offline and in the desktop build. Only
its *filler* changes.

### The two-connection problem

`personal` / `business` must survive, since real users have both. Options, in
preference order:

1. **Two connected accounts under one toolkit**, with `account_type` stored on
   the connection row and used to pick the right one. Requires PRP 01's
   slug-as-primary-key assumption to relax for this toolkit — a real schema
   change, so decide it *before* Phase 1, not during Phase 4.
2. Two connection rows with suffixed ids (`googlecalendar_personal`,
   `googlecalendar_business`). Uglier, but no schema change.

Whichever is chosen, `calendar_events.account_type` and `account_email` must
keep resolving exactly as they do today — every unique index depends on them.

## Files to create / modify

| File | Change |
|---|---|
| `src/lib/calendar/composio-calendar.ts` | **create** — the new filler behind the same interface `google-calendar.ts` exposes |
| `src/lib/calendar/mirror.ts` | **modify** — unchanged contract, new caller |
| `src/app/api/calendar/{events,sync,agent}/**` | **modify** — resolution switch, then Composio |
| `src/app/api/calendar/oauth/**` | **delete** (Phase 4) |
| `integrations/calendar/agent-event.py` | **delete** (Phase 4) |
| `daemon/src/agent/tools/calendar.ts` | **modify** — unchanged tool surface |
| `src/features/calendar/hooks/useGoogleCalendarConnections.ts` | **delete** (Phase 4) |
| `IntegrationsTab.tsx` | **modify** — remove `GoogleCalendarCard` (Phase 4) |
| `supabase/migrations/2026081203****_calendar_composio.sql` | **create** — `account_type` on connections, if option 1 |
| `AGENTS.md`, `docs/CALENDAR-AND-CRONS.md`, `docs/CAPABILITIES.md`, `.env.example` | **modify** |

## Verification plan

**Automated**

- `npm run typecheck` (app + daemon), `npm test`, `npm test -w daemon`,
  `npm run build`, `npm run i18n:lint`
- A test asserts the mirror's dedup key is still produced correctly from
  Composio-shaped event data — the single highest-risk behaviour here
- After Phase 4: `grep -rn "agent-event.py\|calendar/oauth" . ` returns only
  historical PRP/doc references, no live code

**Manual — and this PRP genuinely cannot ship without these**

- Phase 1: a week of real events read identically through both paths
- Phase 2: an agent creates an event; it appears in Google **and** in the
  mirror, once
- Phase 3: **the sync runs twice and produces zero duplicate events** — the
  inherited acceptance criterion, against a real calendar
- `/calendar` renders identically before and after, both themes and locales
- Task↔event links survive the migration intact

**Cannot verify here:** all of it. This PRP has no meaningful
verification path in this environment — no Supabase, no Google account, no
Composio key, no browser. Unlike PRPs 01–05, where code reading and unit tests
substitute honestly, **the acceptance criteria here are inherently live** and
touch a real family's real calendar. Do not mark this PRP implemented on the
strength of a green typecheck.
