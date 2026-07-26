# PRP 07 — Cron run feedback + edit/create/delete

> **Status: ✅ Implemented (2026-07-19).** All 6 phases landed on
> `fix/cron-management`: the Invalid Date bug (5 call sites), owner/admin gating
> normalized across all cron routes, daemon-side create/edit/delete with atomic
> `crons.json` writes + hot reload, app-side proxy routes, and the edit/create UI
> with real "running" feedback. Verified end-to-end against the running daemon
> (create/update/reject-id-change/duplicate-409/invalid-schedule-400/delete all
> round-tripped correctly) plus `npm run typecheck` / `npm run i18n:lint` clean
> at every step. See git log on that branch for the phase-by-phase commits.

## Goal

Fix why cron jobs feel broken from `/ops?view=cron` today, and add the runtime
**edit/create/delete** capability that was never built in PRP 04 — so any owner/admin,
on any installation of this template, can manage scheduled agent jobs entirely from the
UI instead of hand-editing `daemon/crons.json` and restarting the daemon process.

## Why (root-cause analysis, verified against the running app)

Reported symptom: *"I'm not able to run or edit cron jobs."* Investigated by reading the
full app→daemon cron path and exercising it live (both servers running locally: app on
`:3000`, daemon on `:3099`). Three independent, confirmed issues — not one bug:

### 1. Editing a cron job has never been possible (missing feature, not a bug)

- `daemon/src/scheduler/scheduler.ts` loads `crons.json` **once**, in `start()`, into an
  in-memory `Map`. The `Scheduler` class has `list/has/runNow/pause/resume` — **no
  `update`/`create`/`remove`**.
- `daemon/src/http/routes/schedule.ts` registers exactly two routes: `GET /schedule` and
  `POST /schedule/:id/:action` with `VALID_ACTIONS = new Set(['run', 'pause', 'resume'])`.
  There is no `PUT`/`PATCH`/`DELETE`/`POST /schedule` anywhere in the daemon.
- The app mirrors this 1:1: `src/app/api/cron/route.ts` (`GET` only) and
  `src/app/api/cron/[id]/[action]/route.ts` (same `VALID_ACTIONS` set).
- `src/features/cron/components/CronJobCard.tsx` only renders **Run / Pause-Resume /
  Prompt-toggle** buttons — no edit form exists, and `src/features/cron/components/CronJobList.tsx`
  has no "add job" affordance.
- Confirmed this is deliberate v1 scoping, not drift: both `docs/CALENDAR-AND-CRONS.md`
  ("Scheduler HTTP surface") and `PRPs/completed/04-cron-scheduler.md` document **only**
  `run`/`pause`/`resume` as the contract. Nobody ever built the edit path.
- Today the *only* way to change a job's schedule/prompt/label is to hand-edit
  `daemon/crons.json` (undocumented in the UI) and fully restart the daemon — invisible
  and undiscoverable to a non-technical installer, exactly the audience this template is
  for (see `AGENTS.md`: *"whoever forks this next"*).

### 2. Every "Last run"/"Next run" timestamp renders as garbage (confirmed, generic, likely the dominant visible symptom)

Reproduced directly in Node against this installation's real daemon response:

```js
new Date("2026-07-20T14:00:00.000Z" * 1000)   // → Invalid Date
```

The daemon returns `next_run`/`last_run` as **ISO 8601 strings** (`scheduler.ts:36-53`,
`ScheduleTask` type, `daemon/src/scheduler/types.ts:26-34`). But the frontend `CronJob`
type declares both as `number` (`useCronJobs.ts:12-13`), and `CronJobCard.tsx`'s
`formatTimestamp`/`formatNextRun` (lines 30-40, 53-63) do `new Date(ts * 1000)` —
epoch-**seconds** convention. `"<iso string>" * 1000` coerces to `NaN` in JS, so every
job card's Last Run and Next Run cells show `Invalid Date` (or blank), on **every**
installation, unconditionally — not a transient/local issue. A user staring at garbled
timestamps, then clicking Run and watching those same fields stay garbled, has every
reason to conclude Run is broken even though the POST succeeds and the daemon really did
execute the job (see finding 3 below for the *actual* run mechanics, which are fine).
Fix: parse `next_run`/`last_run` as ISO strings directly (`new Date(ts)`, no `* 1000`),
and change the type to `string | null`.

Related, smaller: `CronJob` also declares `chat_id`, `thread_id`, `prompt: string`, and
`created_at: number` as fields (`useCronJobs.ts:6-17`) that **`ScheduleTask` never
returns** — the daemon's `/schedule` response has none of them. `chat_id`/`thread_id` are
dead (unused anywhere in the card). `job.prompt` being permanently `undefined` means the
"Prompt" button on every card (`CronJobCard.tsx:179-189, 203-210`) silently renders
nothing when clicked — a second dead-looking affordance next to the missing edit button.
Either drop these fields from `CronJob`, or (better, since we're adding create/edit in
this PRP anyway) have `GET /schedule` actually include `prompt` so the toggle works and
the edit form has something to prefill.

### 3. "Run" itself works end-to-end; the perceived breakage is a feedback gap (confirmed UI bug, not a backend bug)

Verified directly against the running daemon:

```
POST /schedule/daily-briefing/run  → 200 {"ok":true,...}
# ~20-26s later (daemon log): "cron run end", last_run updated correctly
```

So the backend executes correctly end-to-end. But the UI gives **zero feedback** that
anything happened:

- `CronJobCard`'s "Run now" button has no pending/disabled/spinner state
  (`src/features/cron/components/CronJobCard.tsx:165-171`).
- `useCronJobs.runAction` (`src/features/cron/hooks/useCronJobs.ts:121-150`) does a
  **single** `setTimeout(fetchJobs, 1000)` after firing the action — but a cron run is an
  actual agent turn that takes ~20-26 seconds (confirmed in daemon logs: `ms:22085`,
  `ms:24564`, `ms:25801`). The one-shot refetch fires while the job is still running, so
  the card visually never changes.
- The daemon **already computes and returns** a transient `status: 'running'` while a job
  executes (`scheduler.ts` `list()`: `isRunning(job.id) ? 'running' : ...`), and this is
  the **documented contract** — `PRPs/completed/04-cron-scheduler.md` line 14: `` status ∈
  active|paused|running ``. But the frontend type only declares
  `status: 'active' | 'paused'` (`useCronJobs.ts:15`), and `CronJobCard` only branches on
  `isPaused = job.status === 'paused'` — there is no rendering path for `'running'` at
  all, and there's no polling loop to ever catch that transient state even if there were.

Net effect: click Run → nothing visibly changes for ~20+ seconds → user concludes it's
broken. This will reproduce identically on every fork, not just this installation.

### 4. Smaller issues surfaced while reading this path (fix alongside, same files)

- **Inconsistent server-side role checks across the 3 cron API routes.**
  `src/app/api/cron/runs/route.ts` correctly gates to `owner`/`admin` via `getUserRole`.
  But `src/app/api/cron/route.ts` (list) and `src/app/api/cron/[id]/[action]/route.ts`
  (run/pause/resume) only check `if (!user)` — any authenticated role, including
  `member`, can `POST /api/cron/<id>/run` directly even though the UI hides `/ops` from
  non-owner/admin via `canAccessRoute`. Normalize all three to the same
  `getUserRole`-based gate while touching these files.
  (Checked and ruled out: desktop-app auth is **not** a gap here — `createClient()` in
  `src/lib/supabase/server.ts:40-61` already patches `auth.getUser()` to resolve to the
  synthetic desktop owner whenever `isDesktopAuthBypassFromHeaders()` is true, and
  `getUserRole()` special-cases that id to `'owner'` — every route that just calls
  `createClient()` + `getUser()` + `getUserRole()`, including all 3 cron routes, already
  works correctly on desktop. No separate per-route bypass needed.)
- **Dead permission entry.** `src/lib/permissions.ts` still lists `'/cron': ['owner']`
  (excludes admin) even though `/cron/page.tsx` is just `redirect('/ops?view=cron')` and
  `/ops` itself is gated `['owner', 'admin']`. Not currently reachable as a live bug
  (nothing links to `/cron` directly), but dead/inconsistent — delete it.

## Current state — verified ground truth

| Fact | Location |
|---|---|
| Scheduler has no mutation methods, only `list/has/runNow/pause/resume` | `daemon/src/scheduler/scheduler.ts` |
| Only 2 daemon routes exist for cron | `daemon/src/http/routes/schedule.ts:6-27` |
| `crons.json` schema (zod) — reuse for edit/create validation | `daemon/src/scheduler/types.ts:3-15` (`cronJobSchema`) |
| Config load is silent on invalid entries (`log.warn`, entry dropped, no caller feedback) | `daemon/src/scheduler/config.ts:19-21` |
| Runtime pause/last-run state persisted separately from config, survives restarts | `daemon/src/scheduler/state.ts` |
| Daemon HTTP auth: single shared bearer token, checked before routing | `daemon/src/http/server.ts:61-78` |
| App proxy pattern to copy (5s/10s timeout, offline-payload shape) | `src/app/api/cron/route.ts`, `src/app/api/cron/[id]/[action]/route.ts` |
| Frontend job type missing `'running'` | `src/features/cron/hooks/useCronJobs.ts:15` |
| One-shot 1000ms refetch after action, no polling | `src/features/cron/hooks/useCronJobs.ts:147` |
| ~~`next_run`/`last_run` ISO-vs-epoch-seconds mismatch → `Invalid Date` everywhere~~ **fixed** | was `daemon/src/scheduler/types.ts:26-34` vs `useCronJobs.ts:12-13` + `CronJobCard.tsx` (`ts * 1000`); also hit `CronRail.tsx`, `cronProjection.ts`, `src/app/api/brain/acciones/route.ts` |
| ~~`CronJob.prompt` typed as present but `ScheduleTask` never returned it~~ **fixed** — daemon now includes `prompt` | `daemon/src/scheduler/types.ts`, `scheduler.ts` |
| No edit/create UI anywhere | `src/features/cron/components/CronJobCard.tsx`, `CronJobList.tsx` |
| Role-check pattern to reuse for the new routes (`getUserRole` + owner/admin check) | `src/lib/auth-utils.ts` (`getUserRole`), used e.g. in `src/app/api/calendar/oauth/start/route.ts:17-20`, and already correctly applied in `src/app/api/cron/runs/route.ts` |
| Desktop-app auth already works transparently for cron (verified, not a gap) | `src/lib/supabase/server.ts:40-61` patches `auth.getUser()` to the synthetic desktop owner; `getUserRole()` special-cases that id to `'owner'` — no per-route bypass needed |
| Job ids are documented as immutable keys (history join key) | `PRPs/completed/04-cron-scheduler.md:21-22`, `src/app/api/cron/runs/route.ts` (`conversations.prompt === jobId`) |
| Dead `/cron` permission entry, real gate lives on `/ops` | `src/lib/permissions.ts:8` vs `:9` (`/ops`) |

## Fixed decisions

| Decision | Choice |
|---|---|
| Source of truth for job definitions | Stays `daemon/crons.json`, same pattern as `daemon/agents.json` (declarative, git-ignored per installation) — **not** a new Supabase table. Business data (tasks/calendar/finances) goes through Supabase per `AGENTS.md`; job *definitions* are installation config, same tier as the agent fleet config. |
| Job id mutability | Immutable after creation (existing rule, now enforced at the edit endpoint too — reject a body containing `id` on `PUT`). |
| Persistence mechanism | Daemon reads/patches/writes `crons.json` atomically (temp file + rename) on every create/update/delete, then hot-reloads just that job's `Cron` instance — no full daemon restart required. |
| Validation | Reuse the existing `cronJobSchema` (zod) for create/update; return `400` with the zod issues on failure instead of swallowing them into a log line. |
| Role gate | `owner`/`admin` only, enforced server-side in the app API routes (matches `/ops` page gating and fixes the current gap). |
| "Running" UX | Frontend type gains `'running'`; while any job is running, poll every ~3s instead of a single fixed-delay refetch; stop polling once no job is running. |

## Files to create / modify

**Daemon:**
```
daemon/src/scheduler/scheduler.ts     # add update(id, patch) / create(job) / remove(id); each persists + reschedules
daemon/src/scheduler/config.ts        # add writeCronConfig(jobs) — atomic write (tmp + rename), mirrors loadCronConfig
daemon/src/scheduler/types.ts         # ScheduleTask gains prompt (so the frontend can prefill/display it)
daemon/src/http/routes/schedule.ts    # add PUT /schedule/:id, POST /schedule (create), DELETE /schedule/:id
```

**App:**
```
src/app/api/cron/route.ts             # add POST (create); normalize to owner/admin role check (matching runs/route.ts)
src/app/api/cron/[id]/route.ts        # new: PUT (edit), DELETE — owner/admin gated
src/app/api/cron/[id]/[action]/route.ts  # normalize to owner/admin role check (existing run/pause/resume)
src/features/cron/hooks/useCronJobs.ts   # 'running' visual state + poll while any job running; create/update/remove callers
src/features/cron/components/CronJobCard.tsx   # 'running' visual state; disable Run while running; Edit button + inline form
src/features/cron/components/CronJobList.tsx   # "Add job" affordance
src/lib/permissions.ts                # delete dead '/cron' entry
src/messages/en.json, es.json         # new i18n strings (edit form labels, validation errors, running state)
```

**Docs (must land for this to be "seamless for the origin repo," not just this fork):**
```
docs/CALENDAR-AND-CRONS.md            # update "Scheduler HTTP surface" table: add PUT/POST/DELETE
PRPs/completed/04-cron-scheduler.md             # note the surface was extended; point to this PRP
PRPs/README.md                        # add row 07 to the execution/epics table
```

## Design decisions

1. **Atomic writes to `crons.json`.** Write to `crons.json.tmp` then `fs.renameSync` over
   the original — avoids truncation/corruption if the process dies mid-write (matches the
   existing `cron-state.json` write pattern in spirit, but needs the extra tmp-file step
   since this file, unlike state, is hand-editable and must never be left invalid).
2. **Hot reload, not restart.** `Scheduler.update()`/`create()` stop+recreate just that
   job's `Cron` instance (same technique `resume()` already uses when no instance exists);
   `remove()` stops and deletes it. No other job is disturbed, no daemon restart needed —
   this is the actual reason "no restart required" is achievable and worth calling out,
   since the current mental model (hand-edit + restart) is the whole reason this feels
   broken to a non-technical installer.
3. **`PUT /schedule/:id` body** = partial `cronJobSchema` minus `id` (reject if present,
   `400`). Only whitelisted fields (`label, schedule, prompt, silent, enabled, model,
   effort, timeoutMs, agentId`) are merged over the existing job; unknown fields rejected
   by zod's default strict-ish parsing (confirm `cronJobSchema` uses `.strict()` or add it
   here so a typo'd field fails loud instead of being silently ignored).
4. **`POST /schedule` body** = full `cronJobSchema`. Reject if `id` already exists (`409`,
   matches the existing "id duplicado" warning in `loadCronConfig`, now surfaced as a real
   error instead of a silent skip).
5. **`DELETE /schedule/:id`** stops the croner instance, removes from the in-memory map,
   removes from `crons.json`. Deliberately **does not** touch `cron-state.json` history or
   `conversations` rows with `prompt = id` — history for a deleted job id stays queryable
   (matches "ids are immutable, deletion ≠ history erasure").
6. **Frontend polling**: `useCronJobs` tracks `jobs.some(j => j.status === 'running')` and
   runs a `setInterval` refetch (~3s) only while true, clearing it once nothing is
   running — bounded, no infinite background polling when the tab is idle.
7. **Edit form** lives inline in `CronJobCard` (expand-in-place, same pattern already used
   for the Prompt/History toggles) rather than a modal — keeps it consistent with the
   existing card's disclosure pattern. Cron expression field: plain text input (no new
   cron-parsing dependency) with the existing `formatCron()` preview shown live if the
   dependency-free happy path (known example schedules) matches, otherwise show the raw
   expression — do not silently accept an invalid 5-field expression; validate with a
   minimal 5-token-count check client-side, real validation is the zod schema server-side.
8. **Upstream parity is the point of this PRP** — every file above lives in the shared
   template surface (`daemon/`, `src/`, `docs/`, `PRPs/`), nothing installation-specific.
   No `crons.json` content, no env values, nothing under `daemon/agents.json`/`.env*` is
   touched. This should be implemented as its own branch off `main`, pushed to the fork,
   and opened as a PR against `custsees/business-os-custsees` — same flow already used for
   the signup-role fix and the Google Calendar OAuth replacement — so every family/company
   using this template gets the fix, not just this installation.

## Acceptance criteria

- Every job card shows correct, human-readable Last Run / Next Run timestamps (no
  "Invalid Date") — verify against a job with a real `last_run` and one that has never run
  (`never`/dash state).
- The "Prompt" toggle on a job card actually shows the job's prompt text.
- A `member` session gets `403` (not silently succeeding) calling `GET /api/cron`,
  `POST /api/cron/:id/:action`, or the new `PUT/POST/DELETE` cron routes directly.
- Owner/admin can, from `/ops?view=cron`, without touching any file or restarting
  anything: create a new job, edit an existing job's schedule/prompt/label/silent/enabled,
  and delete a job — each taking effect immediately (verify `next_run` updates after an
  edit, verify a deleted job disappears from `GET /schedule` and stops firing).
- Editing a job never changes its `id`; attempting to send `id` in the `PUT` body is
  rejected with `400`.
- Creating a job with a duplicate `id` is rejected with `409`, not silently dropped.
- Clicking "Run now" immediately shows a running/pending state on that job's card; the UI
  reflects `status: 'running'` while the agent turn executes and updates to the new
  `last_run`/`last_result` within a few seconds of actual completion (not a fixed blind
  1000ms guess).
- A `member` account gets `403` calling any of `GET/POST /api/cron`,
  `PUT/DELETE /api/cron/:id`, `POST /api/cron/:id/:action` directly (not just hidden from
  the UI).
- `daemon/crons.json` stays valid JSON after every create/update/delete even if the
  daemon process is killed mid-write (verify by inspecting the tmp-file + rename step).
- Existing acceptance criteria from PRP 04 (silent jobs, pause survives restart, overlap
  guard, Automatizaciones thread injection, Cron Lens) remain unaffected — this PRP only
  adds mutation + feedback, it doesn't change run semantics.
- `npm run typecheck`, `npm run i18n:lint` clean.

## Verification

```bash
# Daemon direct (bypass app, using OPENCLAW_GATEWAY_TOKEN):
curl -X POST -H "Authorization: Bearer $TOK" -H "Content-Type: application/json" \
  -d '{"id":"test-job","schedule":"*/5 * * * *","prompt":"say hi","label":"Test"}' \
  http://localhost:3099/schedule
curl -H "Authorization: Bearer $TOK" http://localhost:3099/schedule   # confirm test-job present

curl -X PUT -H "Authorization: Bearer $TOK" -H "Content-Type: application/json" \
  -d '{"schedule":"*/10 * * * *"}' http://localhost:3099/schedule/test-job
curl -H "Authorization: Bearer $TOK" http://localhost:3099/schedule   # confirm next_run reflects new schedule

curl -X DELETE -H "Authorization: Bearer $TOK" http://localhost:3099/schedule/test-job
curl -H "Authorization: Bearer $TOK" http://localhost:3099/schedule   # confirm gone

# App layer (through a real browser session as owner/admin):
# /ops?view=cron → create, edit, run, delete a test job from the UI; confirm no restart needed.
# Log in as a member (or curl the API with a member session cookie) → confirm 403 on all cron mutation routes.
```

## Upstream contribution note

This fix must ship the same way the last two fixes did: branch off `main` in this fork
→ commit → push to `origin` (this fork) → `gh pr create --repo custsees/business-os-custsees
--base main --head pedrod2g:<branch>`. Nothing here is installation-specific, so it should
be a clean, generically-applicable PR — call out explicitly in the PR description that this
is a **pure addition** (new HTTP verbs, new UI affordances) with no breaking changes to the
existing `run`/`pause`/`resume` contract other endpoints rely on.
