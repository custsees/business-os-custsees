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
                      registry + registry-core (agents.json, per-agent
                      persona/model/effort/tools), skills (skill bundles),
                      delegation-context (AsyncLocalStorage chain guard),
                      turn-registry, questions, commands, system-prompt,
                      tools/* (incl. delegate_to_agent)
  sessions/           chatKey→sdkSessionId store, agent-pin (/use), transcripts
  mc/                 mission-control client, complete, run-bus events
  scheduler/          croner + crons.json + persisted state
  channels/telegram/  grammY bot + handlers + markdown→HTML
  voice.ts media.ts   Groq STT / ElevenLabs TTS + Telegram downloads
  security*.ts        injection scan (log-only) + external-data preamble
skills/               shipped skill bundles (finance-analyst), committed —
                      not per-deployment config like agents.json/crons.json
test/                 golden tests (translate, security, format, registry, skills)
```

## Tests

```bash
npm run typecheck -w daemon
npm test -w daemon        # translate + security + format + registry + skills golden tests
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
`{ id, label?, schedule, prompt, silent?, enabled?, model?, effort?, timeoutMs?, agentId?, telegram? }`.
`id` is the immutable history key (`conversations.prompt === id`). Runs post to
the app's run bus with `source:'cron'` and surface in `/ops`, the Automatizaciones
thread, and the brain's Acciones room. `agentId` picks which agent (below) runs the
job; omit it to use the registry default. `telegram: true` also pushes the run's
result/error straight to every id in `TELEGRAM_ALLOWED_USER_IDS` — daemon-side only,
no-ops if Telegram isn't configured (see `daemon/src/channels/telegram/bot.ts`'s
`broadcastToAllowed`).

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
omitted. `tools`/`skills`/`canDelegateTo` are scoping — see "Tool scoping,
skills, delegation" below. Validation is **fail-fast**: an invalid `agents.json`
(duplicate ids, zero or two `default`s, an unreadable `systemPromptFile` or
`skills` entry) logs every issue and exits — a misconfigured fleet must not
boot silently, unlike `crons.json`'s per-job skip-and-warn.

`GET /agents` lists the resolved fleet (`id, name, description, model, effort,
default`) — what `src/app/api/chat/agents/route.ts` proxies (role-filtered) for
the chat picker.

### Editing the fleet from the app (PRP 10)

`GET /agents/config` and `PUT /agents/:id` are a **separate, richer** surface —
never proxied through `/api/chat/agents`, only through the app's owner/admin-gated
`GET`/`PUT /api/settings/agents(/:id)` (Settings → Agents tab):

- `GET /agents/config` — full detail per agent (`tools`, `skills`,
  `canDelegateTo`, `effectiveAllowedTools` as a read-only preview, resolved
  `persona` text) plus a `capabilities` catalog (`tools`/`skills`/`agentIds`
  the UI can offer) and the same `models`/`efforts` catalogs `GET
  /models`/`GET /efforts` already expose.
- `PUT /agents/:id` — partial patch (`name, description, model, effort,
  default, tools, skills, canDelegateTo`). `tools`/`skills` accept
  `string[] | null` — an array replaces, `null` explicitly clears the field
  (back to unrestricted/no-skills), omitted leaves it unchanged; a bare
  `default: false` is rejected (400) — there's no direct "unset the default,"
  only "assign it to another agent," which atomically clears the previous one.
  Persona/system-prompt text is **not** patchable here — still a file edit
  (`daemon/agents/<name>.md` or the equipped skill's `SKILL.md`).
- Every successful `PUT` calls `registry.reload()` — **agents.json now
  hot-reloads**, same as `crons.json` already did. Before this PRP, an
  `agents.json` edit (by hand or otherwise) required a full daemon restart to
  take effect; that gap is closed.
- Mutations patch the **raw file** (`agents-config.ts`'s
  `readRawAgentsConfig`/`writeAgentsConfig`), never the resolved in-memory
  `AgentProfile` list — the resolved shape doesn't retain `systemPromptFile`
  (only the already-read `personaFragment`), so reconstructing from it would
  silently drop that reference on every edit.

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

## Tool scoping, skills, delegation (multi-agent epic, PRP 03)

Each agent's `allowedTools` is scoped, not a single daemon-wide set:

- **`tools`** (agents.json, per agent): a bare-id allowlist (`create_task`,
  `query_finances`, `WebSearch`, …). **Absent ⇒ the full default set** (every
  business-os tool + `WebSearch`/`WebFetch`/`Read`/`TodoWrite`) — unchanged
  behavior for any agent that doesn't opt into scoping.
- **`skills`** (agents.json, per agent): named bundles under
  `daemon/skills/<name>/` — `skill.json` (`{name, description?, tools[],
  mcpServers?}`) + `SKILL.md` (a prompt fragment appended to the agent's
  persona). A skill's `tools` get UNIONED into the agent's effective set; its
  `SKILL.md` guidance gets appended to the composed system prompt. Authored
  once, equipped by many agents. `cp` isn't needed — skills ship committed
  (unlike `agents.json`/`crons.json`, which are per-deployment); see
  `daemon/skills/finance-analyst/` for the shipped example.
- **The ceiling**: whatever `tools ∪ skills' tools` resolves to is always
  intersected with the daemon-wide allowlist (`tools/index.ts`'s
  `DAEMON_ALLOWLIST_IDS`) — an agent's declared scope can only **narrow**, it
  can never grant a tool the daemon itself doesn't expose. `Bash`/`Edit`/`Write`
  are never in that ceiling at all — `ALLOW_CODING_TOOLS` is the only lever for
  those, daemon-wide, same as before this PRP.
- **`delegate_to_agent`** (a real MCP tool, `tools/delegate.ts`) lets one agent
  hand a subtask to another and get its answer back, as an ephemeral sub-turn.
  **Always opt-in**: an agent only gets this tool if its `canDelegateTo` is
  non-empty, regardless of its `tools` scope — it's a separate axis, not
  something `tools: [...]` can grant. Guards (`agent/delegation-context.ts`,
  `AsyncLocalStorage` so concurrent turns never share state): the target must
  be listed in the caller's `canDelegateTo`; A→B→A cycles are rejected; depth
  caps at 2 hops. Delegated sub-turns report to the run bus with both `agentId`
  (the callee) and `delegatedBy` (the caller) — `src/types/openclaw.ts` accepts
  the field, but persisting/showing the delegation tree in `/ops` is follow-up
  work, not part of this (daemon-only) PRP.

Resolution happens once at registry load (`registry.ts`'s
`computeEffectiveAllowedTools`), not per-turn — `agent.effectiveAllowedTools`
is a plain `string[]`, already MCP-qualified, ready for the SDK's
`allowedTools`.
