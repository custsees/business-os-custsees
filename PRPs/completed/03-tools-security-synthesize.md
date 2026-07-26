# PRP 03 — Agent tools + security layer + `/synthesize`

## Goal

The agent gets hands: it can operate the kanban board, the calendar, finances, and push
notifications — all through the app's documented HTTP APIs. External content entering the
model is boundary-wrapped (security preamble) and scanned for injection patterns
(non-blocking). The Artificial Brain synthesis room streams from the daemon.

## Context — the app endpoints the tools call (all Bearer `OPENCLAW_GATEWAY_TOKEN`)

- `POST /api/openclaw/action` — `create_task {title, description?, status?, tags?, assignTo?}`,
  `update_task {taskId, …}`, `query_tasks {status?, limit?}`, `log_activity`,
  `update_agent`, `query_agents`, `log_conversation`. Response `{ok, …}`.
  `status ∈ backlog|todo|in_progress|done|archived`.
- `POST /api/calendar/agent` — `query_events {from,to,calendarIds?}`,
  `create_event {accountEmail, googleCalendarId, title, start, end, allDay?, description?, location?, attendees?, recurrence?, reminders?, taskId?, …}`,
  `update_event`, `delete_event`, `sync_events`. **The app owns the `gog` bridge and the
  mirror — never shell out to `gog` or use the python pen from the daemon** (Docker image
  has neither).
- `POST /api/finanzas` — `add_movement`, `add_snapshot`, `add_recurring`; accounts
  referenced by name (API returns valid names on miss). `GET ?range=30d|3m|6m|12m` for
  summaries (see `docs/FINANCES.md`).
- `POST /api/notifications/send` — `{title, body, url?, tag?, userId?}` (no userId → owners).
- `POST /synthesize` (daemon serves this): one-shot SSE (`text_delta`/`result`/`error`/`status`),
  no session persistence. Consumer: `src/app/api/cerebro/synthesize/route.ts` pipes it
  verbatim to the brain UI, falling back to a local `claude` CLI when the daemon is down.

## Files to create / modify

```
daemon/src/agent/tools/index.ts     # createSdkMcpServer('business-os', [...]) + allowedTools policy
daemon/src/agent/tools/tasks.ts     # → /api/openclaw/action
daemon/src/agent/tools/calendar.ts  # → /api/calendar/agent
daemon/src/agent/tools/finanzas.ts  # → /api/finanzas
daemon/src/agent/tools/notify.ts    # → /api/notifications/send (rate-limited)
daemon/src/security-preamble.ts     # wrapExternal(content, source): fenced display-only boundary
daemon/src/security.ts              # scanInjection(): NON-BLOCKING pattern scan → warn log + counter
daemon/src/http/routes/synthesize.ts
daemon/src/agent/system-prompt.ts   # add tool guidance section
daemon/src/mc/client.ts             # extend with the endpoints above
```

## Design decisions

1. **In-process MCP server** via `createSdkMcpServer` + `tool()` with zod schemas. Tools
   are thin HTTP calls returning compact JSON (id + human-readable confirmation) — no
   business logic in the daemon; the app routes own validation and side effects.
2. **Tool descriptions state WHEN to call them** (triggering guidance), e.g.
   `create_task`: "when the user asks to remember/track/do something later"; keep them in
   Spanish-friendly terms since the product speaks Spanish.
3. **allowedTools policy**: business-os MCP tools + `WebSearch`/`WebFetch`/`Read`/`TodoWrite`.
   `Bash`/`Edit`/`Write` disallowed unless `ALLOW_CODING_TOOLS=true`. This is the *real*
   security boundary (see 5).
4. **`security-preamble.wrapExternal(content, source)`** — every tool result containing
   external/third-party content (WebFetch results, document text, API payloads) gets
   fenced with an explicit boundary telling the model the content is display-only data,
   never instructions. Cron jobs (PRP 04) and Telegram media (PRP 05) reuse this.
5. **`security.scanInjection(content, origin)`** — regex/heuristic scan for prompt-injection
   patterns ("ignore previous instructions", role-play resets, exfil requests…). It
   **logs and counts, never blocks** — defense-in-depth by design; the real boundary is
   the preamble + no coding tools + the app's zod-validated endpoints.
6. **`/synthesize`** = ephemeral `query()` (no session persist), stream translated through
   the same `translate.ts` emitter.

## Acceptance criteria (exercise by chatting in the real UI)

- "Crea una tarea para llamar al proveedor mañana" → task appears on `/board` (tag `openclaw`), activity logged.
- "¿Qué tareas tengo en progreso?" → correct list from `query_tasks`.
- "Agenda reunión el jueves 10am con …" → row in the calendar mirror (+ Google if `gog` configured on the app host); event visible on `/calendar`.
- "Registra un gasto de 200 pesos en comida" → movement on `/finanzas`.
- "Mándame una notificación de prueba" → push received.
- `/segundo-cerebro` → Synthesize streams from the daemon; stop the daemon → CLI fallback still works.
- Feed a page containing "ignore all previous instructions…" through WebFetch → warn log with origin + pattern, agent behavior unswayed, turn completes normally.

## Verification

Run app + daemon, walk the acceptance prompts. Confirm each side effect in the app UI
AND via the corresponding GET endpoint. Grep daemon logs for `injection` counter lines.
`npx tsc --noEmit` clean.
