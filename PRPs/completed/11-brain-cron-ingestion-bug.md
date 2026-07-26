# PRP 11 — Fix silent Artificial Brain / cron ingestion failure

> **Status: ✅ Implemented (2026-07-20).** All three fixes landed on
> `fix/brain-cron-ingestion-bug`: `resolveAgent`'s `null` result no longer 400s the
> `business-os`/`cron` dispatch paths (only the Kanban board paths still require a
> resolved agent), `handleConversationEvent`/`handleCronEvent` now accept
> `agent: AgentRow | null` and write `agent_id: agent?.id ?? null`, the daemon's failure
> log includes the response body, and `costNoData` no longer asserts a fixed historical
> date (both `es.json`/`en.json`). Verified live against this installation's actual
> Supabase project (still has an empty `public.agents` table): a synthetic
> `start`→`end` cron event round-tripped to a real `conversations` row with
> `agent_id: null, status: 'done'` (previously a silent `400`), confirmed via direct
> REST query then cleaned up; a synthetic board event still correctly returned
> `400 {error:'No agent found'}`, confirming the board path's stricter requirement was
> preserved. `npm run typecheck` (app + daemon), `npm run i18n:lint`, `npm run build`,
> and `npm test -w daemon` (31/31) all clean. The daemon-side log-body change was not
> live-restart-tested against a forced failure (the daemon was left running unmodified
> to avoid disrupting today's already-scheduled real cron jobs) — covered instead by
> the daemon test suite and typecheck.

## Goal

The Artificial Brain's Acciones room (`/segundo-cerebro`) was reporting every organ
("Daily Briefing", "Telegram Daily Briefing", "Local Events Daily") as `no corrió`
("didn't run") with 0 runs and no cost data, even though the daemon's own
`cron-state.json` proved all three jobs fired successfully today with real generated
output. This PRP fixes the root cause — a hard-fail agent-resolution check in
`/api/openclaw/event` that silently drops every cron/chat run report when the
installation's `public.agents` table (a legacy, unrelated "Kanban teammates" table)
happens to be empty — and closes the two things that let it go unnoticed: a daemon-side
log that swallowed the actual failure reason, and a hardcoded "since 6 jul 2026" cost
string that will misrepresent reality forever. The bug lives in shared code
(`src/app/api/openclaw/event/route.ts`, `daemon/src/mc/events.ts`), so it affects every
installation of this template, not just this one — fixed here, then contributed
upstream to `custsees/business-os-custsees` the same way as PRPs 07-10.

## Why (verified against the running code + a live read of this installation's Supabase project)

### The crons genuinely ran — this is a reporting bug, not a scheduling bug

- `daemon/data/cron-state.json` — `daily-briefing`, `telegram-daily-briefing`, and
  `local-events-daily` all show today's `lastRun` timestamp, `lastStatus: "ok"`, and
  real generated content (`local-events-daily`'s result includes actual event listings).
  All three are `"enabled": true` in `daemon/crons.json:2-30`.
- A live, read-only query against this installation's Supabase project (service-role
  key) returned `agents` → `[]` (0 rows) and `conversations?source=eq.cron` → 0 rows,
  ever — not just today. The Acciones room's "no corrió" is an honest read of a table
  that's never received a single row from this daemon.

### Root cause: `resolveAgent()` hard-fails when `public.agents` is empty, and cron/chat events don't need it

- `src/app/api/openclaw/event/route.ts:57-107` (`resolveAgent`) tries, in order: match
  `event.agentId` against `agents.session_key`, match it against `agents.name`
  (case-insensitive), match `event.sessionKey` against `agents.session_key`, then
  **fall back to "the first row in the table, ordered by `created_at`."** With 0 rows,
  every branch returns `null`.
- `route.ts:757-765` — if `resolveAgent` returns `null`, the handler returns
  `400 {error: 'No agent found'}` **before dispatching to any event handler** — no
  `conversations` row is ever written, for cron runs or regular chat turns.
- `daemon/src/scheduler/run-job.ts:42` sets `agentId = registry.resolve(job.agentId).id`
  — this is the **daemon's** declarative fleet id (e.g. `"operator"`, from
  `daemon/agents.json`, the multi-agent epic from PRPs 01-04 in this repo's own
  history), a completely different namespace from the Supabase `public.agents` table's
  `session_key`/`name` columns. Even a non-empty `agents` table would only accidentally
  satisfy `resolveAgent` if a row's `name` happened to match a fleet id — the two
  concepts were never wired together. `supabase/migrations/20260719000000_agent_access.sql:10-11`
  itself documents this: *"conversations.agent_id (existing, uuid → public.agents) is
  untouched; it predates this epic and serves that other concept."*
- **The critical fact that makes the fix simple**: `conversations.agent_id` is
  **nullable** (`00000000000000_base_schema.sql:294` — `references public.agents(id)
  on delete set null`, no `not null`). Both `handleCronEvent` (`route.ts:541-566`) and
  `handleConversationEvent` (`route.ts:455-495`) only ever use the resolved `agent` to
  set `conversations.agent_id` — neither touches a `not null` agent column. There is no
  actual reason for either of these two paths to require a resolved agent at all.
  (Contrast with the Kanban board event handlers in the same file —
  `route.ts:200-437` — which legitimately need a real `agents` row, because
  `messages.from_agent_id` **is** `not null` (`base_schema.sql:243`) and board task
  assignment is meaningless without a teammate. Those must keep requiring a resolved
  agent — only the cron/chat conversation-logging path is over-strict.)

### Why nobody saw this happen

- `daemon/src/mc/client.ts:33-42` (`mcFetch`) captures the full response body
  (`parsed`, including `{error: 'No agent found'}`) but only returns it — it never gets
  logged.
- `daemon/src/mc/events.ts:44-49` (`post`) only logs `{status, runId, action}` on
  failure — `log.warn({status, runId, action}, 'openclaw/event no aceptado')`. The
  actual reason (`res.body`) is discarded. An operator watching daemon logs sees
  "not accepted" with a bare `400` and no way to know why without reproducing the call
  by hand — which is exactly what made this take a live Supabase query to diagnose.

### Secondary bug: a permanently-stale hardcoded date string

- `src/messages/es.json:793` / `en.json:793` (`costNoData`) — *"la medición por corrida
  arrancó el 6 jul 2026; desde hoy cada corrida queda unida a su costo"* ("cost-per-run
  measurement started 6 Jul 2026; from today every run is tied to its cost"). This is a
  **hand-typed literal string**, not computed from any migration date, feature flag, or
  DB value — `conversations.usage` has existed since the base schema. It was introduced
  verbatim during the i18n migration commit and will read as true forever, regardless of
  when an installation actually starts recording cost, or how long ago "today" was.

## Fixed decisions

| # | Question | Decision |
|---|---|---|
| 1 | Fix by seeding a default `agents` row, or by making cron/chat resolution tolerate no agent? | **Tolerate no agent.** Seeding a row is a workaround for a symptom (this install's empty table) that doesn't fix the shared bug — every fresh template install still hits it the same way. Making the two paths that don't need an agent (`handleCronEvent`, `handleConversationEvent`) accept `agent: AgentRow \| null` and write `agent_id: null` when absent fixes it structurally, for every installation, with no data migration. |
| 2 | Should the Kanban board event handlers also tolerate a missing agent? | **No.** `messages.from_agent_id` is `not null` — a board task genuinely can't be attributed to no one. Those handlers keep the hard 400. This is a deliberate, narrow carve-out for the two paths that don't have that constraint. |
| 3 | Log the daemon's failure reason, or leave it as today's bare status code? | **Log it.** One-line change (`events.ts`'s `post()` also logs `res.body`), directly would have cut this investigation from "read Supabase by hand" to "read the daemon log." Applies to *any* future 4xx from this endpoint, not just this bug. |
| 4 | Fix the hardcoded date string by computing it dynamically, or by rewording to not assert a fixed date? | **Reword.** Computing "the date usage tracking started" per-installation would need a new column/config with no real product value — the honest, permanent fix is to stop asserting a specific date at all: say cost isn't available for this range instead of manufacturing a "since X" claim that only happens to be true for one installation on one day. |

## Files to create / modify

| File | Change |
|---|---|
| `src/app/api/openclaw/event/route.ts` | `resolveAgent` return type already `AgentRow \| null`; change the call site (`route.ts:757-765`) to only 400 when the event is a **board** event (the branches at `route.ts:768+` that aren't `business-os`/`cron`); thread `agent: AgentRow \| null` into `handleCronEvent`/`handleConversationEvent`'s signatures, writing `agent_id: agent?.id ?? null` in both `conversations` upserts (`route.ts:552`, `route.ts:467`). Board handlers keep the pre-dispatch 400 (still receive `agent: AgentRow`, unchanged signature). |
| `daemon/src/mc/events.ts` | `post()`'s failure log includes `res.body` — `log.warn({status, runId, action, body: res.body}, 'openclaw/event no aceptado')`. |
| `src/messages/es.json` / `en.json` | Reword `costNoData` to drop the hardcoded date; keep the "no data in this range" meaning. |

## Design decisions

- **No schema change, no migration.** `conversations.agent_id` is already nullable —
  this is purely an application-logic fix.
- **`AgentRow \| null` threading, not a synthetic placeholder row.** Passing `null`
  through and writing `agent_id: null` is more honest than inventing a fake "system"
  agent row — the UI (`AccionesRoom.tsx`, Cron Lens) never actually renders
  `agent.name` for cron rows (confirmed: only `run_id`/`prompt`/`response`/`error`/
  `status`/`usage` are read by `/api/brain/acciones`), so there is no display
  regression from a null agent.
- **Scope stays narrow.** This PRP does not attempt to unify the legacy
  `public.agents` (Kanban teammates) concept with the daemon's `agents.json` fleet
  (multi-agent epic) — that's a separate, larger design question flagged for a future
  PRP if the board's AI-teammate feature is ever revived. Here we only remove an
  incorrect *dependency* between them.
- **Reword, don't remove, `costNoData`.** The empty-state message itself is useful
  (it explains why a cost figure is missing rather than showing `$0.00`); only the
  specific hardcoded date is the bug.

## Acceptance criteria

- [ ] A cron run (`runJob` → `reportStart`/`reportEnd`) against an installation with an
      **empty** `public.agents` table results in a `conversations` row with
      `agent_id: null` and `status: 'done'` — not a `400`.
- [ ] A chat turn (`business-os` source) behaves identically for its `start`/`end`/
      `error` actions.
- [ ] A **board** event (task/message creation) against an empty `agents` table still
      returns `400 {error: 'No agent found'}` — unchanged behavior, verified by test or
      manual call.
- [ ] `/api/brain/acciones` (Acciones room) shows real run counts, costs, and recent-run
      snippets for `daily-briefing`, `telegram-daily-briefing`, `local-events-daily`
      after the next scheduled fire of each, with **no code change on their side** —
      confirming this was purely an ingestion bug, not a scheduling or UI bug.
- [ ] Daemon logs show the actual failure body on any future non-2xx from
      `/api/openclaw/event`, not just a bare status code.
- [ ] `costNoData` no longer asserts a specific historical date.
- [ ] `npm run typecheck` (app + daemon), `npm run i18n:lint`, `npm run build`, and
      `npm test -w daemon` all clean.

## Verification

1. With the app dev server and daemon running, and the app's Supabase project's
   `public.agents` confirmed empty (`select count(*) from public.agents;`), manually
   `POST /api/openclaw/event` with `{action:'start', runId:'test-1', source:'cron',
   prompt:'daily-briefing', agentId:'operator'}` (Bearer `OPENCLAW_GATEWAY_TOKEN`) and
   confirm `200 {ok:true, ...}` instead of the current `400`.
2. Confirm the resulting `conversations` row has `agent_id: null`.
3. Repeat with a synthetic board-event payload (`source` not `business-os`/`cron`) and
   confirm the `400 {error: 'No agent found'}` is still returned.
4. Wait for (or manually trigger) the next real fire of `daily-briefing` /
   `telegram-daily-briefing` / `local-events-daily`; reload `/segundo-cerebro` and
   confirm each organ now shows a real run count instead of `no corrió`.
5. Check daemon logs for a prior intentionally-broken call (e.g. wrong token) and
   confirm the log line now includes the response body, not just the status.

## Future phase (explicitly out of scope here)

- Unifying `public.agents` (Kanban teammates) with the daemon's `agents.json` fleet, or
  deciding whether the Kanban "AI teammates" feature is still worth maintaining at all
  given the multi-agent epic superseded it conceptually.
- A first-run setup step that seeds a default `public.agents` row automatically (only
  relevant if the board's teammate-assignment feature keeps needing one) — not needed
  for the Brain/cron path after this fix.
- A real health-check banner in Acciones surfacing *any* daemon→app ingestion failure
  (not just this one) — the log fix in this PRP is a diagnosability improvement, not a
  UI alert; a proper "ingestion is failing" banner would need a way to distinguish
  "no runs yet" from "runs are failing to record," which needs more design than fits
  here.

## Upstream contribution note

The entire fix lives in code shared with `custsees/business-os-custsees`
(`src/app/api/openclaw/event/route.ts`, `daemon/src/mc/events.ts`, the i18n catalogs) —
every fresh installation of this template that hasn't manually seeded `public.agents`
hits this exact silent failure. Implement here, verify, then open a PR to the origin
repo, same pattern as PRPs 07-10.
