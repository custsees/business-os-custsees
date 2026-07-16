# Business OS Daemon (the "brain")

The agent daemon that Business OS proxies to. Implements the ClaudeClaw-compatible
contract in [`../docs/AGENT-SERVER.md`](../docs/AGENT-SERVER.md): chat streaming,
the cron scheduler, the Telegram channel, voice I/O, and the agent tools that
operate the board / calendar / finances. Engine: **Claude Agent SDK**
(`@anthropic-ai/claude-agent-sdk`).

Build blueprints (one per work package) live in [`../PRPs/`](../PRPs/).

## Run locally

```bash
npm install                      # from repo root (workspace hoists daemon deps)
cp daemon/.env.example daemon/.env
#   set OPENCLAW_GATEWAY_TOKEN (same as the app) + ANTHROPIC_API_KEY
npm run dev -w daemon            # daemon on :3099
npm run dev                      # app on :3000 — point CLAUDECLAW_URL at :3099
```

The daemon authenticates every request (both directions) with
`OPENCLAW_GATEWAY_TOKEN`. Without `ANTHROPIC_API_KEY` it falls back to any local
`ant auth login` profile.

## What it serves (app → daemon)

`POST /chat/stream` (SSE), `/chat`, `/newchat`, `/chat/live`, `/chat/ack`,
`/chat/answer`, `/chat/interrupt`, `GET /model|/models|/efforts`,
`GET /sessions(/:id/messages)`, `POST /tts`, `POST /synthesize`,
`GET /schedule` + `POST /schedule/:id/{run|pause|resume}`, `GET /healthz`.

## What it calls back (daemon → app)

`/api/openclaw/event` (run bus), `/api/openclaw/action` (board), `/api/chat/complete`
(turn persistence), `/api/calendar/agent`, `/api/finanzas`, `/api/notifications/send`.

## Layout

```
src/
  index.ts            entrypoint (http + scheduler + telegram; SIGTERM graceful)
  config.ts log.ts    env (zod) + pino
  http/               server + SSE + routes/*
  agent/              engine (SDK query), translate (SDK→SSE contract),
                      turn-registry, questions, commands, system-prompt, tools/*
  sessions/           chatKey→sdkSessionId store + transcripts
  mc/                 mission-control client, complete, run-bus events
  scheduler/          croner + crons.json + persisted state
  channels/telegram/  grammY bot + handlers + markdown→HTML
  voice.ts media.ts   Groq STT / ElevenLabs TTS + Telegram downloads
  security*.ts        injection scan (log-only) + external-data preamble
test/                 golden tests (translate, security, format)
```

## Tests

```bash
npm run typecheck -w daemon
npm test -w daemon        # translate + security + format golden tests
```

## Security layer

Ported from the reference `agent-server` in the v1 repo (`custsees/business-os`):

- **`security-preamble.ts`** — `SECURITY_PREAMBLE` (explicit rules injected into
  the system prompt) + `wrapExternal()`, which fences third-party content in the
  `<<<DATA>>>` / `<<<END_DATA>>>` markers the preamble refers to. Use it for any
  external data handed to the model (web content, API bodies, documents).
- **`security.ts`**
  - `validateInput()` — caps input at 50K chars and scans for injection
    patterns. **Non-blocking** (logs, never drops). Applied to every turn.
  - `validateUrl()` — **blocking** anti-SSRF guard: rejects `file:`/`data:`/
    `javascript:` and localhost / private / link-local addresses. Runs before
    *any* download (attached images, media), because the daemon sits on the
    compose network and can reach the app.
  - `redactSecrets()` — redacts credential-shaped strings from agent output
    before it's persisted (`/api/chat/complete`, run bus → Supabase).

The real boundary is the preamble + no destructive tools by default
(`ALLOW_CODING_TOOLS=false`); the scan is visibility, not a WAF.

## Cron jobs

`cp daemon/crons.example.json daemon/crons.json` and edit. Jobs:
`{ id, label?, schedule, prompt, silent?, enabled?, model?, effort?, timeoutMs? }`.
`id` is the immutable history key (`conversations.prompt === id`). Runs post to
the app's run bus with `source:'cron'` and surface in `/ops`, the Automatizaciones
thread, and the brain's Acciones room.
