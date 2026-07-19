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
`GET /agents`, `GET /sessions(/:id/messages)`, `POST /tts`, `POST /synthesize`,
`GET /schedule` + `POST /schedule/:id/{run|pause|resume}`, `GET /healthz`.

## What it calls back (daemon → app)

`/api/openclaw/event` (run bus), `/api/openclaw/action` (board), `/api/chat/complete`
(turn persistence), `/api/calendar/agent`, `/api/finanzas`, `/api/notifications/send`.

## Layout

```
src/
  index.ts            entrypoint (http + scheduler + telegram; SIGTERM graceful)
  config.ts log.ts    env (zod) + pino
  i18n.ts             daemon-authored copy (/model, /effort, interrupt) per locale
  http/               server + SSE + routes/*
  agent/              engine (SDK query), translate (SDK→SSE contract),
                      registry (agents.json, per-agent persona/model/effort),
                      turn-registry, questions, commands, system-prompt, tools/*
  sessions/           chatKey→sdkSessionId store + transcripts
  mc/                 mission-control client, complete, run-bus events
  scheduler/          croner + crons.json + persisted state
  channels/telegram/  grammY bot + handlers + markdown→HTML
  voice.ts media.ts   Groq STT / ElevenLabs TTS + Telegram downloads
  security*.ts        injection scan (log-only) + external-data preamble
test/                 golden tests (translate, security, format, registry)
```

## Tests

```bash
npm run typecheck -w daemon
npm test -w daemon        # translate + security + format + registry golden tests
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
`{ id, label?, schedule, prompt, silent?, enabled?, model?, effort?, timeoutMs?, agentId? }`.
`id` is the immutable history key (`conversations.prompt === id`). Runs post to
the app's run bus with `source:'cron'` and surface in `/ops`, the Automatizaciones
thread, and the brain's Acciones room. `agentId` picks which agent (below) runs the
job; omit it to use the registry default.

## Agent fleet (multi-agent epic, PRP 01)

By default the daemon runs exactly **one** agent, built from `AGENT_NAME` +
`AGENT_MODEL` + `AGENT_EFFORT` + optional `AGENT_MD` (unchanged from before this
PRP). To declare a **fleet** of named agents instead:

```bash
cp daemon/agents.example.json daemon/agents.json
# and write daemon/agents/<name>.md for each systemPromptFile it references
```

`agents.json`: `{ agents: [{ id, name, description?, systemPromptFile?, model?,
effort?, default, tools?, skills?, canDelegateTo? }] }`. Exactly one entry needs
`default: true`. `model`/`effort` fall back to `AGENT_MODEL`/`AGENT_EFFORT` when
omitted. `tools`/`skills`/`canDelegateTo` are accepted now but only enforced
starting the tools/skills/delegation PRP (currently ignored). Validation is
**fail-fast**: an invalid `agents.json` (duplicate ids, zero or two `default`s,
an unreadable `systemPromptFile`) logs every issue and exits — a misconfigured
fleet must not boot silently, unlike `crons.json`'s per-job skip-and-warn.

`GET /agents` lists the resolved fleet (`id, name, description, model, effort,
default`) — what `src/app/api/chat/agents/route.ts` will proxy once the app has
a picker (multi-user-access PRP).

## Turn routing per agent (multi-agent epic, PRP 02)

Every turn (web/Telegram/cron) now resolves to a specific agent from the
registry — `runTurn`'s `agentId` param, `POST /chat/stream`'s `agentId` body
field. Unknown/absent ⇒ the registry default; nothing breaks with no
`agents.json`.

- **Session isolation**: a conversation (`chatKey`) is bound to one agent for
  its life. `sessions/store.ts`'s `SessionEntry` now carries `agentId`; if a
  chatKey's stored agent differs from the turn's agent, the daemon starts a
  **fresh** SDK session instead of resuming (logged) — no persona/toolset
  bleed from switching agents mid-conversation.
- **Per-agent model/effort**: `/model` and `/effort` are overrides **per
  agent** (`commands.ts`'s `Map<agentId, {model, effort}>`, seeded from each
  agent's own config) — changing agent A's model never touches agent B's.
  `/effort default` resets to *that agent's* declared effort, not a global env
  value.
- **`/agents`** (list, marks the active one) and **`/use <id>`** (switch agent
  for this conversation) are new inline commands, available on every channel
  that reaches `tryInlineCommand` (web + Telegram). `/use` persists to
  `sessions/agent-pin.ts` (restart-safe, JSON file — same idiom as
  `scheduler/state.ts`), keyed by the chatKey **before** Telegram's
  agent-suffix compounding (next bullet) — so a web `chatSessionId` or a raw
  Telegram chat id both pin the same way.
- **Telegram**: one Telegram chat can talk to different agents. The pin above
  resolves which agent a raw chat id is currently addressing; the actual
  `chatKey` used for sessions is the **compound** `tg:<chatId>:<agentId>`, so
  each (chat, agent) pair gets its own isolated SDK session.
- **Cron**: `crons.json`'s `agentId` field picks the agent (default if unset).
- **Attribution**: run-bus events (`reportStart`/`reportEnd`/`reportError`,
  `/api/openclaw/event`) now carry `agentId` for every channel.
