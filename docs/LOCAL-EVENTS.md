# Local events digest — a daily scout for nearby events

Every morning, a dedicated agent reads the webpages you've told it to watch (a
city/town events calendar, a library page, a community board, an industry meetup
page — whatever you point it at), extracts what's happening today or soon, filters
it for relevance to your preferences (location, interests, ages — all optional),
and pushes just the **new** events to Telegram. Config lives entirely in the app
(Capabilities → Integrations, owner/admin only) — nothing here assumes a specific
household shape or business type, so no code changes are needed to point this at a
different installation's sources, whether that's a family, a single person, or a
company. See `PRPs/completed/09-local-events-digest.md` for the full design rationale.

## Data model (3 tables)

Migration: `supabase/migrations/20260719020000_local_events.sql`.

| Table | What it holds |
|---|---|
| `local_event_sources` | The URLs to scrape. Each row: `url` (unique), `label`, `enabled` (toggle without deleting). |
| `local_event_preferences` | One row (fixed id): `location` (free text, e.g. "Austin, TX" — no geocoding, the model uses judgment against the page's own text), `interests` (text[]), `ages` (int[], optional — any ages worth filtering for, or none), `notes`. |
| `local_event_seen` | Dedup only. `fingerprint` = `sha256(source_url + '|' + lower(trim(title)) + '|' + event_date)`, unique. No description/tags/link columns — v1 has no page to browse events on, just the Telegram digest. |

RLS is enabled on all three with no client policies — read/write only via
`createServiceClient()`, same posture as `calendar_oauth_connections`.

## How it runs (agent, skill, cron — composed)

- **Skill**: `daemon/skills/local-events-scout/` bundles the extraction/
  filtering prompt (`SKILL.md`) with the tools it needs
  (`query_local_event_sources`, `store_local_events`, `WebFetch` — `skill.json`).
- **Agent**: `events-scout` in `agents.json` equips that skill and declares
  `"tools": []`, so its effective tool set is *exactly* what the skill grants —
  nothing else in the business (no tasks, no finances, no calendar writes). Model
  is `claude-sonnet-5` (extraction/summarization, not complex reasoning).
- **Cron**: `local-events-daily` (`daemon/crons.example.json`), `0 7 * * *`,
  `agentId: "events-scout"`, `telegram: true`, `silent: true` — a separate morning
  message from the 8am briefings (PRP 08's `telegram-daily-briefing`), not folded
  into it, so the two can be tuned independently.

## The dedup contract

`store_local_events` is the only write path into `local_event_seen`. The agent is
told to send **every** event it found relevant, even ones it thinks it already
reported — the tool itself checks fingerprints and returns only the subset that
wasn't already there. This matters because cron runs are ephemeral turns with no
memory across days; making the tool the source of truth for "have I said this
before" means the daily prompt never has to get that right on its own.

## Agent tool contract — `POST /api/local-events/agent`

Gateway-token auth (`Authorization: Bearer $OPENCLAW_GATEWAY_TOKEN`), same
action-discriminated shape as `/api/finanzas` / `/api/calendar/agent`:

- `{ "action": "query_config" }` → `{ sources: [{url, label}], preferences: {location, interests, ages, notes} }` (only `enabled` sources).
- `{ "action": "store_events", "events": [{sourceUrl, title, eventDate?, description?, location?, url?}] }` → `{ newEvents: [...] }` — only the events that weren't already fingerprinted.

## Capabilities-facing routes (owner/admin, session auth)

| Route | Purpose |
|---|---|
| `GET`/`POST /api/local-events/sources` | List / add a source |
| `PATCH`/`DELETE /api/local-events/sources/:id` | Toggle `enabled`/edit `label` / remove a source |
| `GET`/`PUT /api/local-events/preferences` | Read / update location, interests, kid ages, notes |

All three use `isOwnerOrAdmin()` (`src/lib/role-auth.ts`) — the same generalized
check `/api/cron/*` uses under its original name (`isCronOwnerOrAdmin`, now a
re-export).

## Setting it up

1. **Capabilities → Integrations → Local Events** (owner/admin): add one or more URLs (a label helps
   you recognize them later), set your location, interests, and any ages worth
   filtering for (optional).
2. Make sure `TELEGRAM_BOT_TOKEN` / `TELEGRAM_ALLOWED_USER_IDS` are configured
   (`daemon/.env`, see `docs/CALENDAR-AND-CRONS.md`'s Telegram section) — that's
   the delivery channel.
3. Copy the `local-events-daily` job from `daemon/crons.example.json` into your
   `crons.json` (or create it via `POST /schedule` — see `docs/CALENDAR-AND-CRONS.md`),
   and the `events-scout` agent from `agents.example.json` into your `agents.json`.
4. Trigger it once to confirm: `POST /schedule/local-events-daily/run` — check
   Telegram for the digest.

## Future phases (not built here)

- A browsable "Local Events" page — would need richer `local_event_seen` columns
  (description, tags, link) plus a new route.
- A `WebSearch` fallback for when configured URLs turn up nothing.
- Real geocoding/radius filtering instead of free-text location judgment.
- Per-member interests instead of one shared household preferences row.
