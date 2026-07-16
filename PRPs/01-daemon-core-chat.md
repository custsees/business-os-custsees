# PRP 01 — Daemon skeleton + agent engine + `/chat/stream` core

## Goal

A daemon that boots on `:3099` and makes the app's chat work end-to-end: streaming text
and thinking, model/effort pickers populated, SDK session history browsable. **No agent
tools yet** — the agent can only think and answer.

## Context

The app proxies every chat route to `${CLAUDECLAW_URL}` with
`Authorization: Bearer ${OPENCLAW_GATEWAY_TOKEN}` (see `docs/AGENT-SERVER.md`). The UI
parses a fixed SSE union — copy it verbatim from `src/features/chat/hooks/useChat.ts:132-163`
into the daemon as the emit contract. Key request body (`POST /chat/stream`):

```jsonc
{ "message": "…", "source": "web|live?", "turnId": "?", "effort": "?",
  "chatSessionId": "?", "sdkSessionId": "?", "audioUrl": "?", "imageUrl": "?", "context": "?" }
```

SSE rules: frames `data: {json}\n\n`; end `data: [DONE]\n\n`; keepalive = SSE comment
every ~15s; `usage` **before** `result`; on empty `result.text` the client falls back to
accumulated deltas.

V1-minimum event set: `init`, `text_delta`, `thinking_start/delta/stop`,
`tool_start/tool_input_delta/tool_done`, `todos_update`, `status`, `usage`, `result`,
`model_changed`, `effort_changed`, `error`. (`task_*`, `tool_summary`, `compact` are
progressive enhancements — emit when cheaply available.)

Sessions endpoints (shapes from `src/features/chat/hooks/useChatHistory.ts:82-92,202-213`):

- `GET /sessions?limit=N` → `{ sessions: [{ sessionId, summary, lastModified(ms), fileSize, customTitle?, firstPrompt?, linkedChatSessionId: string|null }] }`
- `GET /sessions/:id/messages` → `{ messages: [raw transcript entries { type, uuid?, timestamp?, message?: { role?, content?: string|blocks[] } }] }`

The Agent SDK's `listSessions()` / `getSessionMessages()` map nearly 1:1; the daemon adds
`fileSize` (fs.stat of the transcript) and `linkedChatSessionId` (from its own store).

Model/effort endpoints: `GET /model` → `{model}`; `GET /models` →
`{ models: [{value, displayName, description, supportsEffort?}], current }`;
`GET /efforts` → `{ efforts: [{value, displayName, description}], current }`
(`'default'` sentinel = reset). Inline commands `/model <name>` and `/effort <level>`
must be answered by the daemon itself with `model_changed`/`effort_changed` + `result`
SSE events, **zero Anthropic API calls**.

## Files to create

```
package.json                      # root: add "workspaces": ["daemon"]
daemon/package.json               # deps: @anthropic-ai/claude-agent-sdk, zod, pino, dotenv (croner/grammy come later)
daemon/tsconfig.json              # strict, NodeNext, ES2022
daemon/.env.example               # see PRP 06 / plan for full var list
daemon/src/index.ts               # entrypoint: load config → start http server; SIGTERM graceful stop
daemon/src/config.ts              # zod-validated env, fail fast on missing OPENCLAW_GATEWAY_TOKEN / ANTHROPIC_API_KEY
daemon/src/log.ts                 # pino JSON (pretty in dev); correlation fields {chatKey, turnId}
daemon/src/http/server.ts         # node http server + bearer middleware + unauthed GET /healthz
daemon/src/http/sse.ts            # SSE writer: frame(obj), 15s comment keepalive, done() writes [DONE]
daemon/src/http/routes/chat.ts    # POST /chat/stream, /chat, /newchat (live/ack/answer/interrupt in PRP 02)
daemon/src/http/routes/sessions.ts
daemon/src/http/routes/models.ts  # GET /model /models /efforts
daemon/src/agent/engine.ts        # runTurn(): SDK query() wrapper
daemon/src/agent/translate.ts     # SDK stream → app SSE events — THE contract file
daemon/src/agent/commands.ts      # inline /model /effort + MODELS/EFFORTS catalogs
daemon/src/agent/system-prompt.ts # persona (reads optional AGENT_MD path)
daemon/src/sessions/store.ts      # DATA_DIR/sessions.json: chatKey → {sdkSessionId}; chatKey = chatSessionId | 'tg:<id>' | 'mc-web'
daemon/src/sessions/transcripts.ts
daemon/test/translate.test.ts     # golden tests: SDK fixture stream → expected SSE frames
```

## Design decisions

1. **One `query()` per turn.** Options: `resume: sdkSessionId` from the store (capture the
   new session id from the SDK `system:init`/`result` message and persist);
   `includePartialMessages: true`; `systemPrompt` from `system-prompt.ts`; per-turn
   `AbortController` capped at `AGENT_TIMEOUT_MS` (600000).
2. **`translate.ts` is the single emitter.** Mapping: SDK system init → `init{sessionId}`;
   `content_block_start` (text/thinking/tool_use) → `status`/`thinking_start`/`tool_start`;
   deltas → `text_delta`/`thinking_delta`/`tool_input_delta`; `content_block_stop` on a tool
   → `tool_done`; a `TodoWrite` tool input → `todos_update`; SDK result message →
   `usage{costUsd: total_cost_usd, inputTokens, outputTokens, durationMs, numTurns, model}`
   **then** `result{text}` then `[DONE]`; abort → `interrupt` + `error`.
3. **Model/effort are daemon-global overrides** (matches the picker UX — one active model).
   Catalog: `claude-opus-4-8` (default), `claude-fable-5`, `claude-sonnet-5`,
   `claude-haiku-4-5`; efforts `low|medium|high|xhigh|max` + `default` reset.
4. **`context` param** is prefixed to the prompt as `[Context: …]\n\n` — the app strips
   exactly that prefix when rendering history (`useChatHistory.ts:232`).
5. **`imageUrl`**: download and pass as an image content block via an AsyncIterable prompt.
6. **`POST /chat` + `/newchat`**: thin non-streaming wrappers; `newchat` clears the chatKey
   mapping so the next turn starts a fresh SDK session.
7. Transcripts persist under `DATA_DIR` (pin `cwd` for `query()`), so sessions survive
   restarts — full container story in PRP 06.

## Acceptance criteria

- `curl -N -H "Authorization: Bearer $TOK" -H 'content-type: application/json' -d '{"message":"hola"}' http://localhost:3099/chat/stream` → `init`, `text_delta`…, `usage`, `result`, `[DONE]`. Missing/wrong token → 401. Keepalive comments appear on long turns.
- Sending `/model` as message → `model_changed` + `result`, with **no** Anthropic API call (assert via log).
- App + daemon running together: chat streams text and thinking in the real UI; model/effort pickers populate and switch; a second message resumes the same SDK session (transcript grows); the session appears in the sidebar after reload and opening it renders history.
- `npx tsc --noEmit` clean in `daemon/`; golden translate tests pass.

## Verification

```bash
npm install                       # root, hoists workspace
npm run dev -w daemon             # or: cd daemon && npm run dev
curl -N -H "Authorization: Bearer $OPENCLAW_GATEWAY_TOKEN" \
  -H 'content-type: application/json' \
  -d '{"message":"hola, ¿quién eres?"}' http://localhost:3099/chat/stream
npm run dev                       # app on :3000, chat at /chat
npm run typecheck                 # app must stay clean too
```
