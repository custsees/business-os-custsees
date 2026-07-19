# PRP 02 — Turn routing + agent-aware sessions + per-agent model

> **Status: ✅ Done (2026-07-19).** All 5 design decisions shipped. One
> addition beyond the file list: `daemon/src/sessions/agent-pin.ts` (new) — a
> small persisted `chatKey → agentId` map (same idiom as `scheduler/state.ts`)
> backs both `/use` and Telegram's per-chat agent selection with ONE
> mechanism instead of two, since Telegram's "restart-safe /use" and web's
> "conversation stays pinned to an agent" turned out to be the same problem.
> Verified live (curl): per-agent `/model`/`/effort` isolation (changing one
> agent's model doesn't touch another's), `/agents` listing, `/use` validation
> + switch + restart-survival, and — via a small standalone script rather than
> a real turn (no `ANTHROPIC_API_KEY` in this environment) — the
> session-mismatch-triggers-fresh-session logic in `sessions/store.ts` and
> `crons.json`'s new `agentId` field parsing. See `daemon/README.md`'s "Turn
> routing per agent" section for the full as-built picture.

## Goal

Route each turn (web, Telegram, cron) to a **specific agent** from the registry,
isolate SDK sessions per (agent, conversation), and make model/effort **per-agent**
instead of a single daemon-global override.

## Context (verified)

- `chatKey = body.chatSessionId ?? 'mc-web'` for web; `tg:<telegramChatId>` for
  Telegram (`daemon/src/http/routes/chat.ts:23-25`, `daemon/src/sessions/store.ts:16`).
  The `sessionStore` maps `chatKey → sdkSessionId` and is the resume key
  (`engine.ts:139`, `186-188`).
- Model/effort are a **single global** (`currentModel`/`currentEffort` in
  `daemon/src/agent/commands.ts:33-56`), mutated by the inline `/model` `/effort`
  commands and read in `engine.ts:137-138`.
- The turn registry keys live turns by `chatKey`; interrupt keys by `sessionId`
  (`daemon/src/agent/turn-registry.ts`, `chat.ts:83-143`).
- Cron runs are ephemeral turns (`daemon/src/scheduler/run-job.ts`); jobs already
  have optional `model`/`effort`.

## Files to create / modify

```
daemon/src/agent/engine.ts            # resolve agentId → profile; use its prompt/model/effort
daemon/src/http/routes/chat.ts        # read agentId from body; carry into runTurn; validate against registry
daemon/src/sessions/store.ts          # SessionEntry gains agentId; reset resume on agent mismatch
daemon/src/agent/commands.ts          # /model /effort become per-agent overrides (see decision 4), + /agents /use
daemon/src/scheduler/types.ts         # CronJobConfig.agentId?
daemon/src/scheduler/run-job.ts       # pass agentId to the ephemeral turn
daemon/src/channels/telegram/handlers.ts  # map chat/command to an agent (see decision 3)
src/app/api/chat/stream/route.ts      # forward server-authorized agentId in the body
docs/AGENT-SERVER.md                  # document the agentId field on /chat/stream + GET /agents
```

## Design decisions

1. **`agentId` on the turn**: `TurnParams` and `/chat/stream` (+ `/chat`,
   `/chat/live`) accept `agentId`. Unknown/absent ⇒ the registry default. `runTurn`
   resolves the profile once and uses its `systemPrompt`, `model`, `effort`.
2. **Session isolation**: `chatKey` stays the conversation id (web `chatSessionId`
   is already unique per conversation, so two users never collide). Add `agentId`
   to `SessionEntry`; on resume, if the stored `agentId` ≠ the turn's agent, start
   a **fresh** SDK session (never resume one agent's session under another's
   persona/toolset). A conversation is bound to one agent for its lifetime.
3. **Channel routing**:
   - **Web**: the app sends `agentId` (chosen in the UI, authorized server-side —
     PRP 04). `chatKey` unchanged.
   - **Telegram**: `chatKey` becomes `tg:<chatId>:<agentId>` so one Telegram chat
     can address different agents via a `/use <agentId>` command (persist the
     selection per Telegram chat); default agent otherwise.
   - **Cron**: job's `agentId` (default agent if unset).
4. **Per-agent model/effort**: demote the global `currentModel`/`currentEffort` to
   an **overrides map keyed by agent id** (`Map<agentId,{model,effort}>`), seeded
   from each agent's config. Precedence for a turn: explicit turn `effort`/`model`
   → per-agent runtime override (`/model` while talking to that agent) → agent
   config → env default. Inline `/model`/`/effort` now mutate only the current
   agent's override. Add `/agents` (list) and `/use <id>` (switch agent for this
   conversation) inline commands.
5. **Attribution**: run-bus events (`reportStart`, `/api/openclaw/event`) and
   `/api/chat/complete` include `agentId` so `/ops`, `/conversations`, and the
   `agents` table can attribute the turn. (App-side wiring of the column is PRP 04.)

## Acceptance criteria

- POST `/chat/stream` with `agentId:"operator"` vs `agentId:"assistant"` on two
  different `chatSessionId`s yields two personas, two SDK sessions, correct resume
  on each.
- Resuming a conversation created under agent A while sending `agentId:B` starts a
  clean session (no persona bleed), logged as a reset.
- `/model haiku` while talking to agent A does **not** change agent B's model.
- A cron job with `agentId` runs under that agent; omitting it uses the default.
- Telegram `/use assistant` switches that chat to the assistant for subsequent
  messages; restart-safe.
- Removing `agents.json` ⇒ everything still routes to the single default agent.

## Verification

```bash
curl -N -H "Authorization: Bearer $TOK" -H 'content-type: application/json' \
  -d '{"message":"quién eres","chatSessionId":"c1","agentId":"assistant"}' \
  http://localhost:3099/chat/stream
# repeat with agentId:"operator", chatSessionId:"c2" → different persona + session
curl -H "Authorization: Bearer $TOK" http://localhost:3099/agents | jq
```
