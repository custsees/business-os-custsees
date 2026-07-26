# PRP 04 — Cron scheduler + `/schedule` surface

> **Surface extended by [07-cron-management.md](07-cron-management.md)** (2026-07-19):
> `POST /schedule` (create), `PUT /schedule/:id` (edit), `DELETE /schedule/:id` were added
> on top of the `run|pause|resume` actions below, plus a fix for a `next_run`/`last_run`
> ISO-string-vs-epoch-seconds bug that made every job's timestamps show as Invalid Date.
> Everything in this PRP's Context/Design sections is still accurate as the base contract.

## Goal

Declarative scheduled jobs run inside the daemon in `CRON_TZ`, execute as ephemeral agent
runs, and surface everywhere the app expects: `/ops?view=cron` monitor, calendar "Cron
Lens", the **Automatizaciones** chat thread, phone push, cron history, and the brain's
Acciones room (with cost).

## Context

- The **daemon owns the scheduler**; the app only monitors over HTTP:
  - `GET /schedule` → `{ tasks: [{id, schedule, next_run, last_run, last_result?, status}], tz }`
    (`status ∈ active|paused|running`; app proxy: `src/app/api/cron/route.ts`, 5s timeout).
  - `POST /schedule/:id/{run|pause|resume}` (app proxy 10s timeout).
- Run results reach the app via `POST /api/openclaw/event` with **`source:'cron'`** and
  **`prompt: <jobId>`** — `prompt` is the join key for history
  (`src/app/api/cron/runs/route.ts` maps `conversations.prompt → job_id`). Include
  `response`, `usage{costUsd,…}`, `silent`. Non-silent runs with real output get injected
  into the Automatizaciones thread + pushed with a deep link (app-side logic).
- Job ids are **immutable keys** — renaming an id orphans its history; `label` is the
  display name.
- Timezone: daemon interprets cron expressions in `CRON_TZ`; the app projects with
  `DAEMON_TZ`/`NEXT_PUBLIC_DAEMON_TZ` (defaults `America/Mexico_City`) — keep them equal.

## Files to create / modify

```
daemon/crons.example.json           # documented example jobs (e.g. daily-briefing)
daemon/src/scheduler/types.ts       # CronJobConfig / CronJobState
daemon/src/scheduler/config.ts      # load + zod-validate crons.json (CRON_CONFIG path)
daemon/src/scheduler/state.ts       # DATA_DIR/cron-state.json: {paused, lastRun, lastStatus, lastResult} per job
daemon/src/scheduler/scheduler.ts   # croner instances with timezone option; overlap guard
daemon/src/scheduler/run-job.ts     # ephemeral agent run + run-bus events
daemon/src/http/routes/schedule.ts  # GET /schedule + POST /schedule/:id/{run,pause,resume}
daemon/src/index.ts                 # wire scheduler start/stop
daemon/package.json                 # add croner
```

## Design decisions

1. **Job schema** (`crons.json`):
   `{ id, label?, schedule, prompt, silent?, enabled?, model?, effort?, timeoutMs? }`.
   Declarative config file (mounted read-only in Docker); mutable runtime state
   (pause/last-run) lives separately in `cron-state.json` so config redeploys don't reset
   it and pauses survive restarts.
2. **Runs are ephemeral SDK sessions** (no session persistence) using the same engine +
   tools from PRP 03. The job prompt is the trusted instruction; any external data the
   job fetches flows through `security-preamble.wrapExternal` (PRP 03).
3. **Events**: `start` → `end {response, usage}` / `error`, always
   `source:'cron'`, `prompt: jobId`, `silent` passed through. `runId = <jobId>-<ts>`.
4. **Overlap guard**: a job still running skips its next fire (log a warn).
5. **`/schedule`** merges config + croner `nextRun()` + persisted state; `tz` = `CRON_TZ`.
6. `run` action executes immediately regardless of pause; `pause`/`resume` flip persisted
   state and stop/start the croner instance.

## Acceptance criteria

- With `crons.example.json` copied to `crons.json`: `/ops?view=cron` lists the jobs with correct `next_run` in the configured timezone; Cron Lens projects them on the calendar.
- "Run now" from `/ops` → job executes; result lands in the **Automatizaciones** thread; push received; Cron History shows the run; the brain's Acciones room shows the run with its cost.
- A `silent: true` job produces only a `conversations` row — no chat injection, no push; an error in it DOES push.
- Pause a job → daemon restart → still paused, doesn't fire.
- Replying in the Automatizaciones thread has conversational continuity with recent cron output (the app injects `context` — verify it reaches the daemon prompt).

## Verification

```bash
cp daemon/crons.example.json daemon/crons.json   # includes a * * * * * test job commented
curl -H "Authorization: Bearer $TOK" http://localhost:3099/schedule
curl -X POST -H "Authorization: Bearer $TOK" http://localhost:3099/schedule/daily-briefing/run
# then check /ops?view=cron, Automatizaciones thread, /api/cron/runs?jobId=daily-briefing
```
