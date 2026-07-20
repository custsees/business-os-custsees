# Calendar + Crons

## The model: "one mirror, one pen"

The app **always reads** from a Supabase mirror (`calendar_events`). **Every write** goes
through a single server-side bridge that writes to **Google Calendar** (via the Google
Calendar API, `googleapis`) **and** upserts the mirror in the same move. Apple Calendar /
the iPhone widget subscribe to Google, so they inherit everything with no extra integration.

```
WRITE:  Agent/UI ──► POST /api/calendar/agent ──► Google Calendar API ──► Google Calendar
                          │
                          └──► upsert mirror `calendar_events` (Supabase)  ← the app ALWAYS reads here
READ:   Google ──► (sync) ──► mirror
```

Three read layers (fastest → freshest):
1. Local cache per surface (Tauri store / IndexedDB + offline queue) — instant.
2. Supabase mirror `calendar_events` — fast fallback; the source when no Google account is connected.
3. Google live server-side — the **Sync** button and **every write**.

## The bridge: `POST /api/calendar/agent`

File: `src/app/api/calendar/agent/route.ts`. Auth: `Authorization: Bearer
$OPENCLAW_GATEWAY_TOKEN` (500 if unset, 401 if mismatch).

- **`GET`** — quick read via querystring `?from&to&calendarId=...` (repeatable) → returns
  `{ events, sources, syncHealth }` from the mirror.
- **`POST`** — discriminated union by `action`:
  - `query_events { from, to, calendarIds? }`
  - `create_event { accountEmail, googleCalendarId, title, start, end, allDay?, description?,
    location?, attendees?, recurrence?(RRULE[]), reminders?, colorId?, visibility?,
    transparency?, sendUpdates?, withMeet?, taskId? }` → writes Google **and** mirror + logs
    an activity.
  - `update_event` — same, plus `eventId`, `targetCalendarId?`, `recurrenceScope?('single' |
    'future' | 'all')`, `originalStart?`.
  - `delete_event { accountEmail, googleCalendarId, eventId, recurrenceScope?, originalStart?,
    sendUpdates? }`.
  - `sync_events { from, to, calendarIds? }` → forces a live Google read, returns
    `syncHealth: { state: 'fresh', lastSyncedAt, message }`.

The "write Google + upsert mirror in one move" core lives in `src/lib/calendar/google-calendar.ts`
(calls the Google Calendar API directly, authenticated per-account via
`src/lib/calendar/google-oauth.ts`); read-only mirror access is in `src/lib/calendar/mirror.ts`.

## The CLI the "pen" uses

`integrations/calendar/agent-event.py` — the agent or a human invokes this. Config via env:

- `BUSINESS_OS_URL` — comma-separated bases (default `http://localhost:3218,http://localhost:3000`;
  tries the desktop Tauri app first, then the dev server).
- `OPENCLAW_GATEWAY_TOKEN` (required).
- `GOOGLE_CALENDAR_ACCOUNT` — optional default for `--account` in this script's own shell
  environment (the script doesn't read the app's config; pass `--account <email>` explicitly
  if you haven't set it, using one of the emails connected in Settings → Google Calendar).

Subcommands:

```bash
python3 integrations/calendar/agent-event.py create \
  --calendar <googleCalendarId> --title "..." --start <ISO> --end <ISO> \
  [--account <email>] [--description ...] [--location ...] [--all-day] [--task-id <uuid>] [--rrule ...]
python3 integrations/calendar/agent-event.py update --calendar <id> --event-id <id> [--title ...] [--start ...] ...
python3 integrations/calendar/agent-event.py delete --calendar <id> --event-id <id>
python3 integrations/calendar/agent-event.py query  --from <ISO> --to <ISO> [--calendar <id> ...]
python3 integrations/calendar/agent-event.py sync   [--from <ISO>] [--to <ISO>]   # default -7 / +45 days
```

> **HARD RULE:** never call the Google Calendar API directly from anywhere except
> `src/lib/calendar/google-calendar.ts` — a write that bypasses it leaves the mirror stale
> until the next sync. Quick reads that only touch the mirror or `/api/calendar/agent`'s
> `query_events`/`sync_events` actions are always safe.

`--task-id <uuid>` links the event to a board task: it writes `mc_task_id` as a Google
extended property **and** upserts a `task_calendar_links` row. The UI renders it as a task block.

## Setting up the Google Cloud OAuth client

One-time, per installation, done by whoever deploys this app (not by every family member —
see "Env vars" below for who actually connects an account).

1. Go to [console.cloud.google.com](https://console.cloud.google.com), create or select a project.
2. **APIs & Services → Library** → search **Google Calendar API** → **Enable**.
3. **APIs & Services → OAuth consent screen** → User type **External** → fill in app name +
   support/developer contact email → add scope `https://www.googleapis.com/auth/calendar` →
   Save. While the app is in **Testing** status, add every Google account that will connect
   as a **Test user**.
4. **APIs & Services → Credentials → Create Credentials → OAuth client ID** → Application
   type **Web application** (not Desktop — this one needs a redirect URI) → add an
   **Authorized redirect URI**: `<NEXT_PUBLIC_SITE_URL>/api/calendar/oauth/callback` →
   **Create** → copy the **Client ID** and **Client secret**.
5. Set `GOOGLE_OAUTH_CLIENT_ID` / `GOOGLE_OAUTH_CLIENT_SECRET` in `.env.local` (or the VPS's
   `.env`).
6. Owner or admin: **Settings → Google Calendar** → **Connect** → approve Google's consent
   screen. No CLI, no terminal.

## Env vars (calendar)

| Var | Purpose |
|---|---|
| `GOOGLE_OAUTH_CLIENT_ID` / `GOOGLE_OAUTH_CLIENT_SECRET` | this installation's Google Cloud OAuth **Web application** client (see above) |
| `OBJECTIVE_CALENDAR_ID` | optional "objective of the day" calendar |
| `OWNER_PROFILE_ID` | attribution for agentic writes |

The connected accounts themselves (1-2, "personal"/"business") live in the
`calendar_oauth_connections` table, populated by the **Connect** button in Settings
(owner/admin-only) — not in env vars.

**Gotcha:** while the Google OAuth consent screen is in "Testing" mode, a connection's
refresh token expires every 7 days (a Google platform policy, independent of this app).
Symptom: reads keep working (mirror), but writes start failing. Fix per-connection:
**Settings → Google Calendar → Disconnect**, then **Connect** again. Fix for good: move the
OAuth consent screen from "Testing" to "Production" in Cloud Console.

---

## Crons (the scheduler + the Cron Lens)

Your daemon owns a scheduler and exposes it over HTTP: the app can **monitor, trigger, and
manage** jobs through it, but the daemon is what actually ticks and runs them — the app never
schedules anything itself. The app's `/ops?view=cron` and the calendar's **Cron Lens** read
from this; the Cron Jobs tab is also where you create/edit/delete jobs (owner/admin) without
touching `crons.json` by hand.

### Scheduler HTTP surface (the daemon implements)

| Method | Purpose |
|---|---|
| `GET /schedule` | list jobs: `{ id, label?, prompt, schedule, next_run, last_run, last_result, status }` + `tz` — `next_run`/`last_run` are **ISO 8601 strings**, not epoch-seconds |
| `POST /schedule/:id/run` | run now |
| `POST /schedule/:id/pause` / `.../resume` | pause / resume |
| `POST /schedule` | create a job — body is the full job config (`id, schedule, prompt, label?, silent?, enabled?, model?, effort?, timeoutMs?, agentId?, telegram?`); `409` on a duplicate id, `400` on an invalid schedule/body |
| `PUT /schedule/:id` | edit a job — body is a partial patch; the id is immutable (a body with a different `id` is rejected with `400`) |
| `DELETE /schedule/:id` | delete a job — stops it and removes it from `crons.json`; does **not** erase its run history (ids stay queryable even after deletion) |

Create/edit/delete persist to `crons.json` (atomic write) and hot-reload just that job's
schedule — no daemon restart needed. Every mutation is validated with the same zod schema
`loadCronConfig` uses, so a bad edit is rejected with a clear error instead of silently
dropped at the next boot.

`tz` is the timezone the daemon interprets cron expressions in (`CRON_TZ` env on the daemon).
The Cron Lens projects upcoming runs using that `tz`.

### How cron runs show up in the app

When a cron runs, your daemon posts the result to `POST /api/openclaw/event` with
`source: 'cron'` (see `AGENT-SERVER.md`). That row lands in `conversations` (with `usage`),
and — unless `silent` — is injected into the "Automatizaciones" chat thread and pushed to the
owner's phone with a deep-link. This is what feeds the **Acciones** room of the Artificial
Brain and the **Cron History** panel.

### Telegram delivery (`telegram: true`)

A job with `telegram: true` in its config also gets its result (or error) pushed straight to
Telegram — to every chat id in `TELEGRAM_ALLOWED_USER_IDS` (same allowlist that already gates
who can talk to the bot; set `TELEGRAM_BOT_TOKEN`/`TELEGRAM_ALLOWED_USER_IDS` in `daemon/.env`
per `daemon/.env.example`, then message the bot `/chatid` to find your own id). This is
entirely daemon-side (`daemon/src/channels/telegram/bot.ts`'s
`broadcastToAllowed`) — the app is never involved, and it no-ops silently (just a log line) if
Telegram isn't configured for this installation, so it's always safe to leave the flag on.

The pushed text goes through the same markdown→Telegram-HTML formatter used for normal bot
replies (`**bold**`, `` `code` ``, single `*` → italic — no tables/nested lists), so write the
job's `prompt` with that in mind. See `crons.example.json`'s `telegram-daily-briefing` job for
a working example: a tasks/calendar/finances digest, `silent: true` so it doesn't also
duplicate into the Automatizaciones thread and web push (that's what the separate
`daily-briefing` job is for).

### The Cron Lens

A toggle in the Calendar header. When on, the grid stops showing the normal calendar and shows
**only agent activity over a full 24h**, with a side rail of color groups (rename inline),
per-job/per-group toggles, ordering, and "paused hidden" by default.

> **HARD RULE (scheduler migrations):** rows named `v*-migrated` (empty prompt) are **migration
> flags** — never delete them. Without the flag the daemon can re-run historical destructive
> migrations on boot. The Cron Lens filters them out of the UI.

### Mirror freshness

A dedicated cron (e.g. every 3h) runs a script that fires `sync_events` (−7 / +45 days) against
the desktop (`3218`) or dev (`3000`) server. It's silent; if both servers are down the mirror
stays stale until the next attempt. The Calendar UI also auto-refreshes if its local data is
older than ~6h, and the **Sync** button forces a live Google read.
