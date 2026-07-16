# PRP 02 — Turn lifecycle: delivery guarantees, resume, interrupt, questions

## Goal

Server-owned turns. Kill the browser mid-turn and nothing is lost: the finished message
is persisted app-side and pushed to the phone. Reloading mid-turn reattaches to the live
stream. Interactive `AskUserQuestion` cards work round-trip. Every turn is visible in
`/conversations`.

## Context

- **Completion webhook** — after EVERY web chat turn the daemon POSTs
  `${MISSION_CONTROL_URL}/api/chat/complete` (Bearer token):
  `{ chatSessionId, userMessage, assistantMessage, turnId, clientAcked, audioUrl?, imageUrl?, assistantAudioUrl?, fileAttachments?, usage?, downgrade?, toolSummaries?, suggestions?, source: 'mobile'|'desktop' }`.
  The route (`src/app/api/chat/complete/route.ts`) dedupes atomically on the unique index
  `(metadata->>'turnId', role)`, skips Supabase persistence for `sdk:`-prefixed sessions
  (but still pushes), and pushes only when `source==='mobile' && !clientAcked`.
- **ACK protocol** — the client POSTs `/chat/ack {turnId}` after persisting its copy. The
  daemon waits `ACK_GRACE_MS` (8000) after `result`; if acked, `clientAcked: true` goes in
  the complete payload. The daemon **always** posts complete — the route dedupes.
- **Live resume** — `POST /chat/live {chatSessionId}`: if a turn is in flight for that
  chatKey, respond SSE starting with
  `resume_meta {turnId, userMessage, audioUrl?, imageUrl?, startedAt?}`, then replay the
  buffered frames, then tail live. Otherwise respond JSON `{live:false}` (the app
  distinguishes by Content-Type).
- **Interrupt** — `POST /chat/interrupt {sessionId}`: abort only that chatKey's turn.
  Require the id (a legacy empty body would kill everything — don't).
- **Questions** — the UI renders `ask_user_question {requestId, questions:[{question, header?, options:[{label, description?}], multiSelect?}]}` and answers via
  `POST /chat/answer {requestId, answers: Record<questionText, "label1, label2">}` —
  keyed by **question text**, comma-joined labels (`QuestionCard.tsx:45-53`).
  `question_resolved {requestId, outcome: answered|skipped|timeout}` closes the card.
- **Run bus** — per turn, POST `/api/openclaw/event` with `source:'business-os'`,
  `runId = turnId`: `start` (prompt), `end` (response, usage) or `error`. This feeds the
  `/conversations` page. **Never omit `source`** (that path creates Kanban tasks).

## Files to create / modify

```
daemon/src/agent/turn-registry.ts   # in-flight turns by chatKey: bounded frame buffer (~4MB) + subscriber fanout + acked flag + abort handle
daemon/src/agent/questions.ts       # pending AskUserQuestion registry: requestId → resolver + 5-min timeout
daemon/src/mc/client.ts             # Mission Control HTTP client (base URL, bearer, retry/backoff, timeout)
daemon/src/mc/complete.ts           # postChatComplete() with ACK-grace logic; logs response JSON (evidence)
daemon/src/mc/events.ts             # run bus: reportStart/End/Error(source, runId, …)
daemon/src/http/routes/chat.ts      # add POST /chat/live, /chat/ack, /chat/answer, /chat/interrupt
daemon/src/agent/engine.ts          # add canUseTool (AskUserQuestion interception), abort wiring, timeout
```

## Design decisions

1. **Registry is the source of truth for a turn.** Every SSE frame goes into the buffer
   and fans out to all subscribers (the original response + any `/chat/live` attachers).
   Buffer bounded ~4MB; on overflow drop oldest deltas but keep `init`/`resume_meta`
   fidelity.
2. **AskUserQuestion via `canUseTool`.** Keep `AskUserQuestion` OUT of `allowedTools` so
   the SDK permission flow prompts; in `canUseTool` emit `ask_user_question`, park the
   promise in `questions.ts`, resolve on `/chat/answer` with
   `{allow: true, updatedInput: <answers>}`; on timeout emit
   `question_resolved{outcome:'timeout'}` and continue. **Prototype this first** — if
   `canUseTool` mechanics don't carry answers cleanly, fall back to a PreToolUse hook.
3. **Complete is unconditional**, dedupe is the app's job (turnId index). Always send
   `turnId`.
4. **Interrupt** aborts the turn's `AbortController`, emits `interrupt` then `error` on
   the stream, still posts complete with whatever text accumulated.

## Acceptance criteria

- Start a long turn, kill the tab → daemon log shows `/api/chat/complete` response with `saved:true`; reopen `/chat` → the assistant message is there (and push received on a subscribed device).
- Reload mid-turn → `/chat/live` returns `resume_meta` + replay + live tail, visible in the UI.
- Completed turn with the client alive: complete response shows the dedupe path (already persisted), `pushed:false`.
- Ask "hazme una pregunta con opciones" → QuestionCard renders; answering continues the SAME stream; skip and timeout paths also work.
- ESC in the UI aborts only that session; a concurrent turn in another session is unaffected.
- Every turn appears as a row in `/conversations`.

## Verification

Run app + daemon; exercise each bullet manually in the UI. For the disconnect case use
two devices or DevTools offline. Check daemon structured logs for complete/ack evidence
lines keyed by `turnId`.
