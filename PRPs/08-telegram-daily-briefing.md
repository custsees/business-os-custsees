# PRP 08 — Daily briefing delivered to Telegram

> **Status: ✅ Implemented (2026-07-20).** All 5 phases landed on
> `feat/telegram-daily-briefing`: the `telegram` cron field, `TelegramChannel.broadcastToAllowed`,
> the `run-job.ts` wiring, the `telegram-daily-briefing` example job, and doc updates.
> Verified live against the real daemon and Telegram bot — created a test job via the
> `POST /schedule` endpoint (PRP 07), triggered it twice, confirmed the daemon log showed
> `"broadcastToAllowed: enviado"` with the correct chat id both times, then deleted the test
> job. `npm run typecheck` (daemon workspace) clean throughout.

## Goal

Every day, push a short categorized digest (tasks / today's calendar / finances — a
Gmail-digest-style summary of your own business-os data, not your inbox) to Telegram, so
you get it where you already read messages instead of having to open the app. Ship as a
capability any installation of this template can turn on with zero app-side changes —
everything lives in the daemon, which already owns both the scheduler and the Telegram
channel.

**Scope, decided with the user** (see the two `AskUserQuestion` answers this PRP was
written from):

1. **Content source: business-os data only, not Gmail.** The app has Google **Calendar**
   OAuth (`src/lib/calendar/google-oauth.ts:5`, `scope: ['https://www.googleapis.com/auth/calendar']`)
   but **no Gmail integration exists anywhere** in this repo (confirmed by a full-repo
   search — the only "Gmail" hits are a leftover SSE-noise regex string and an unused
   `CRON_JOB_LABELS['gmail-cleanup']` entry, neither of which touch Gmail's API). Building
   real Gmail-content summarization would mean a new OAuth scope, a new `googleapis` Gmail
   client, and a new tool — a materially bigger feature. Out of scope here; noted below as
   a possible future PRP.
2. **New, separate cron job — does not modify the existing `daily-briefing` job.** The
   existing job (`daemon/crons.json` / `daemon/crons.example.json:3-9`) already delivers to
   the "Automatizaciones" chat thread + web push; leaving it untouched means installations
   that update this template aren't opted into Telegram delivery just by having that job
   configured, and the two channels can be tuned (timing, format, content depth)
   independently.

## Why this design (verified against the running code)

### Cron → delivery pipeline today (traced end to end)

- `daemon/src/scheduler/run-job.ts:20-57` (`runJob`) runs the turn, then on success calls
  `reportEnd({ runId, source: 'cron', prompt: job.id, response: result.text, usage, silent: job.silent, agentId })`
  (line 46); on failure, `reportError(...)` (line 52).
- `daemon/src/mc/events.ts:27-37` (`reportEnd`) POSTs to `/api/openclaw/event`.
- `src/app/api/openclaw/event/route.ts:773-777` routes `source: 'cron'` events to
  `handleCronEvent` (lines 541-612), which does exactly three things, **none of which is
  Telegram**:
  1. Upserts a `conversations` row (lines 550-566) — unconditional, even when `silent`.
  2. If there's output/error **and `!event.silent`** (line 579): injects into the
     "Automatizaciones" `chat_sessions`/`chat_messages` (lines 585-604).
  3. Same condition: `sendCronPush(...)` — VAPID web push to `profiles` with
     `role === 'owner'` (line 610, implementation at lines 642-711).
- **There is no code path from any cron run into Telegram today.** Confirmed by reading
  `docs/AGENT-SERVER.md` in full — Telegram is never mentioned; it's documented only as an
  internal daemon directory in `daemon/README.md:41` (`channels/telegram/`).

### Telegram channel today: reactive-only, no proactive-send capability

- `daemon/src/channels/telegram/bot.ts:11-32` (`TelegramChannel`) — `start()` builds a
  grammY `Bot` and stores it in a **private** field (`private bot: Bot | null = null`,
  line 13); nothing exposes it for use outside this class. `daemon/src/index.ts` only calls
  `.start()`/`.stop()`.
- Every outbound message in `daemon/src/channels/telegram/handlers.ts` goes through
  `ctx.reply(...)`/`ctx.replyWithVoice(...)`, where `ctx` only exists while handling an
  **inbound** Telegram update (e.g. `respond()`, lines 65-96). `bot.api.sendMessage(chatId, text)`
  — the grammY primitive that *would* support a proactive push — is not used anywhere in
  this codebase today.
- **Chat targeting**: `TELEGRAM_ALLOWED_USER_IDS` (`daemon/src/config.ts:24`, optional CSV
  env var) is parsed into an allowlist `Set<string>` (`handlers.ts:17-22`) used to gate
  *inbound* messages (`isAllowed()`, lines 49-53). There's no separate "registered chat id
  for proactive sends" store — but since these are private 1:1 bot chats, Telegram's
  `chat.id` **equals** the user's id, so this same allowlist doubles cleanly as the
  broadcast target list for a proactive send. No new env var needed.
- `daemon/src/channels/telegram/format.ts:7-20` (`toTelegramChunks`) already handles
  markdown→Telegram-HTML conversion and 4096-char chunking — directly reusable for a
  proactive push, not just replies.

### Agent: no new agent needed

- `CronJobConfig.agentId` is already optional (`daemon/src/scheduler/types.ts:14`); a cron
  job with no `agentId` runs under the registry default (`daemon/agents.json`'s `operator`,
  `default: true`), which — having no `tools` array declared — gets the **full** tool set
  (`daemon/src/agent/registry.ts` `computeEffectiveAllowedTools`, unscoped ⇒
  `BUSINESS_OS_TOOL_NAMES ∪ BUILTIN_TOOL_IDS`). `query_tasks`, `query_events`,
  `query_finances` are all in `BUSINESS_OS_TOOL_IDS` (`daemon/src/agent/tools/index.ts:32-37`)
  — the same three tools the existing `daily-briefing` job already calls successfully. No
  `agents.json` change is required to ship this.
  - Optional future polish: a dedicated read-only agent (mirroring `assistant`'s pattern —
    `agents.json`'s second entry, `tools: ["query_tasks","query_events","notify_owner",...]`)
    would let you tune persona/model/effort for just this job without affecting `operator`.
    Not needed for v1; the existing default agent already has everything this job calls.

## Fixed decisions

| Decision | Choice |
|---|---|
| Content source | business-os data (`query_tasks`, `query_events`, `query_finances`) — no Gmail. |
| Job structure | New cron job `telegram-daily-briefing`, `daemon/crons.example.json`; existing `daily-briefing` untouched. |
| Delivery target | Broadcast to every id in `TELEGRAM_ALLOWED_USER_IDS` (reuses the existing allowlist — no new env var). No-ops gracefully if Telegram isn't configured for that installation. |
| Delivery mechanism | **Unconditional post-turn push from `run-job.ts`**, not a tool the agent has to remember to call. A daily digest that silently stops arriving because the model didn't invoke a tool is a worse failure mode than one extra hard-coded line in the runner. Sent on both success and error (an error notice beats a missing digest). |
| Duplicate-delivery avoidance | New job runs with `silent: true` — still writes a `conversations` row (Cron History / Acciones room keep working), but skips the Automatizaciones chat injection + web push, since Telegram is this job's whole point. |
| Schema change | One new optional boolean on `cronJobSchema`: `telegram` (mirrors the existing `silent` boolean — same shape, same "small config surface" convention this schema already uses). |
| Agent | Reuse the existing default agent (`operator`). No `agents.json` change required. |
| App-side changes | **None.** Telegram is entirely daemon-internal (confirmed: no app route references it, `docs/AGENT-SERVER.md` never mentions it) — this ships as a daemon-only PRP. |

## Files to create / modify

```
daemon/src/scheduler/types.ts          # cronJobSchema += telegram?: boolean (default false)
daemon/src/channels/telegram/bot.ts    # TelegramChannel gains broadcastToAllowed(text: string): Promise<void>
daemon/src/scheduler/run-job.ts        # after success/error, if job.telegram: best-effort call telegramChannel.broadcastToAllowed(...)
daemon/crons.example.json              # add the telegram-daily-briefing job (documented default, commented if useful)
docs/CALENDAR-AND-CRONS.md             # cron docs: document the `telegram` job field + TELEGRAM_ALLOWED_USER_IDS reuse
daemon/README.md                       # if it documents crons.json fields, add `telegram` there too
```

No changes anywhere under `src/app/` — verified above that this is fully daemon-contained.

## Design decisions

1. **`TelegramChannel.broadcastToAllowed(text)`** — new method on the existing singleton
   class (`daemon/src/channels/telegram/bot.ts`), not a new module: it needs `this.bot`
   (private today; stays private, just gets a new public method). No-ops with a `log.info`
   if `this.bot` is null (bot never started, e.g. no `TELEGRAM_BOT_TOKEN`) or the allowlist
   is empty — same graceful-degradation shape used everywhere else in this codebase
   (missing config → soft skip + log, never a thrown error that could break the cron run's
   other reporting). Internally: for each id in the parsed `TELEGRAM_ALLOWED_USER_IDS` set,
   `toTelegramChunks(text)` then `this.bot.api.sendMessage(id, chunk, { parse_mode: 'HTML' })`
   per chunk, each call independently try/caught and logged (one blocked/kicked user must
   never stop delivery to the rest).
2. **`run-job.ts` integration point**: after the existing `reportEnd`/`reportError` calls
   (lines 46 and 52 respectively), add:
   ```ts
   if (job.telegram) {
     const text = result.errored
       ? `⚠️ *${job.label ?? job.id}* falló:\n\n${result.text || 'error'}`
       : result.text
     void telegramChannel.broadcastToAllowed(text).catch((err) => log.warn({ err, jobId: job.id }, 'telegram broadcast falló'))
   }
   ```
   Fire-and-forget (`void ... .catch(...)`), matching the existing non-blocking style of
   `reportStart`/`reportEnd` calls in this same function — a Telegram outage must never
   delay or fail the cron run itself.
3. **Prompt for `telegram-daily-briefing`** (starting point for `crons.example.json`,
   installer tunes to taste): explicitly ask for Telegram-flavored formatting since the
   response is sent through `toTelegramChunks`' markdown→HTML conversion (supports `**bold**`,
   `` `code` ``, and single `*` → `<i>`, per `format.ts:34-38` — no tables, no nested lists):
   ```
   Prepara el briefing diario para Telegram. Usa **negritas** para los títulos de sección,
   sé breve (máx. ~15 líneas):
   1. 📋 Tareas — pendientes/en progreso (query_tasks)
   2. 📅 Hoy — eventos del calendario de hoy (query_events)
   3. 💰 Finanzas — resumen de 30 días (query_finances): burn, ingresos, runway si aplica
   Si una sección no tiene nada relevante, omítela en vez de decir "nada que reportar".
   ```
   Schedule: same `0 8 * * *` as `daily-briefing` by default (installer can stagger if they
   want two separate mornings-run cadences), `silent: true`, `telegram: true`.
4. **Not a generic "channels" array.** Considered `channels: ('telegram'|'push'|'chat')[]`
   instead of a single boolean, for future extensibility. Rejected for v1: the existing
   schema's only precedent (`silent`) is a single boolean, this job doesn't need multi-channel
   fan-out (that's what running a second job is for, per the "new job not a flag" decision
   above), and an unused generalization is exactly the kind of premature abstraction to
   avoid. Revisit only if a real second channel (e.g. SMS) shows up.
5. **No new Supabase table, no new app API route.** This is the whole reason the "no Gmail"
   and "daemon-only" scoping matters — it keeps this PRP shippable as a pure daemon change,
   consistent with `AGENTS.md`'s "the daemon is stateless about business data" divergence
   note (nothing here touches business data — it reads via existing tools and pushes text).

## Acceptance criteria

- With `TELEGRAM_BOT_TOKEN` + `TELEGRAM_ALLOWED_USER_IDS` configured and the
  `telegram-daily-briefing` job present in `crons.json`: triggering it (`POST
  /schedule/telegram-daily-briefing/run`, or waiting for `0 8 * * *`) results in a Telegram
  message arriving in each allowed chat within the run's normal duration (~20-30s), formatted
  with bold section headers, not raw markdown asterisks.
- The existing `daily-briefing` job's behavior (Automatizaciones injection + web push) is
  completely unchanged — verify no regression by running it and confirming chat/push still
  fire exactly as before.
- `telegram-daily-briefing`'s runs still show up in **Cron History** (`/ops?view=cron`) and
  the Acciones room, despite `silent: true` — because (a) `conversations` upsert in
  `handleCronEvent` is unconditional (confirmed above).
- If the agent turn errors, an error notice still arrives in Telegram (not silence).
- With `TELEGRAM_BOT_TOKEN` unset (Telegram channel never started) or
  `TELEGRAM_ALLOWED_USER_IDS` empty: the job still runs and writes history; no crash, no
  unhandled rejection, just a logged no-op for the broadcast step.
- `npm run typecheck` (daemon workspace) clean.

## Verification

```bash
# After implementing, with the daemon running and Telegram configured:
TOKEN=$OPENCLAW_GATEWAY_TOKEN
curl -X POST -H "Authorization: Bearer $TOKEN" \
  http://localhost:3099/schedule/telegram-daily-briefing/run
# → check your Telegram chat for the message within ~30s
# → GET /schedule and confirm last_run/last_result updated for that job
# → check /ops?view=cron Cron History panel shows the run despite silent:true
# → confirm daily-briefing's own last_run/Automatizaciones thread are untouched by this run
```

## Future phase (explicitly out of scope here)

**Real Gmail content in the digest.** Would need: a new OAuth scope
(`https://www.googleapis.com/auth/gmail.readonly`) added alongside the existing Calendar
scope (same OAuth client, same consent-screen flow from the Calendar OAuth PRP — Gmail just
adds a scope, doesn't need a new client), a Gmail API client in
`src/lib/gmail/` (mirroring `src/lib/calendar/google-calendar.ts`'s pattern), and a new
`query_gmail`-style tool. Meaningfully bigger scope (reading and reasoning over real email
content raises its own security/redaction questions — this content coming from Gmail should
almost certainly be wrapped via `security-preamble.wrapExternal`, same as any other external
data source per PRP 03) — deliberately deferred rather than bolted onto this PRP.

## Upstream contribution note

Same flow as the last two fixes: branch off `main` in the fork → commit → push → PR against
`custsees/business-os-custsees`. This is purely additive (new optional cron field, new
daemon method, one new example job) — no existing behavior changes for installations that
don't opt in by adding a `telegram: true` job.
