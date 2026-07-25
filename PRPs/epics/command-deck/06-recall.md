# PRP-06 — Recall: search my whole history

> **Status: DONE (2026-07-26).** Shipped on `deck-06-recall` → fork main →
> origin PR #23. Deviations, both simplifications enabled by an existing
> primitive the draft hadn't accounted for:
> - **Ask mode needed no new daemon route.** The daemon already has
>   `POST /synthesize` — a one-shot, ephemeral, non-session-persisted turn
>   (`ephemeral: true` in `engine.ts`, used today by the Artificial Brain's
>   synthesis panel). Ephemeral only skips session persistence; the resolved
>   agent's full `effectiveAllowedTools` — including the new `search_history`
>   — still applies. `/api/deck/ask` just proxies to it with a
>   search-first-then-answer instruction wrapped around the question, mirroring
>   `/api/cerebro/synthesize`'s SSE passthrough pattern exactly.
> - **No citation deep-links into Sessions.** `search_history`/Keyword mode
>   search the `conversations` table (the complete run log: web/cron/telegram);
>   the Sessions view (PRP-05) is keyed by the daemon's SDK `sdkSessionId`.
>   These are two honestly-different lenses over history with no shared key —
>   forcing a link between them would fabricate a connection the data doesn't
>   have. Ask mode's answer is the model's own prose (which already cites
>   dates/content); a "searching history…" indicator shows when the tool
>   fires, but tool *results* aren't independently re-rendered as clickable
>   citations (the daemon's SSE translator has no `tool_result` event to hook).
> - Migration ships as **two** files: the generated `fts` column (already
>   planned) plus a small `search_conversations()` SQL function for
>   `ts_rank`/`ts_headline` (PostgREST can't express those in an ad-hoc
>   `.select()` string) — both applied to the live Supabase project and
>   smoke-tested directly via `.rpc()` before wiring the route.

## Goal

A **Recall** view with two modes on one search bar:

1. **Keyword** — instant full-text search over every conversation (prompt +
   response), with filters (agent, source, date) and hit-highlighted results
   that open the PRP-05 transcript viewer.
2. **Ask** — a plain-language question ("when did we decide the calendar
   mirror fallback?") answered by an agent that searches the history and
   returns the answer **with the matching session(s) linked**.

## Why

- All chat history lives in `conversations` (prompt/response text, agent,
  timestamps) — Postgres full-text search covers keyword mode with one
  migration, no new search infra.
- Ask-mode is exactly what the daemon architecture is for: give an agent a
  `search_history` tool and let it iterate — same pattern as every other
  business-os tool (`daemon/src/agent/tools/`), and the answer streams through
  the existing chat plumbing.

## Fixed decisions

| Topic | Decision |
|---|---|
| FTS migration | New append-only migration: `alter table conversations add column if not exists fts tsvector generated always as (to_tsvector('spanish', coalesce(prompt,'') \|\| ' ' \|\| coalesce(response,''))) stored;` + GIN index. `'spanish'` config (the installation's dominant language) still tokenizes English acceptably; config choice documented. Keyword route also does a plain `ilike` fallback for exact fragments FTS stems away. |
| Keyword API | `GET /api/deck/recall?q=…&agent=…&from=…&to=…` (owner/admin, service client): FTS ranked + `ts_headline` snippets, paginated. |
| Ask mode | New daemon tool `search_history` (`daemon/src/agent/tools/recall.ts`): calls the app's recall API (same server-to-server bearer pattern as every tool), returns ranked matches (runId, date, agent, snippet). Registered in `BUSINESS_OS_TOOL_IDS`; granted to the default/operator agent. Ask-mode UI sends the question through the existing `/chat` streaming path with the operator agent, rendered inline in Recall; result links open transcripts. **No new LLM plumbing — it's a normal agent turn.** |
| Scope guard | Recall searches THIS installation's Supabase only. Member role: no access (deck is owner/admin — consistent with per-user conversation isolation from the multi-agent epic; a member-scoped recall is Future work). |
| Cost honesty | Ask mode shows "searching history…" progress and is clearly a chat turn (uses tokens); keyword mode is free and instant — the UI makes keyword the default. |

## Tasks

- [ ] Migration `…_conversations_fts.sql` (idempotent, append-only).
- [ ] `GET /api/deck/recall` route + types (rank, snippet, filters,
      pagination).
- [ ] `daemon/src/agent/tools/recall.ts` (`search_history`) + registration +
      grant to operator agent; daemon test with mocked app API.
- [ ] `RecallView.tsx`: single input, mode toggle (Keyword / Ask), filter
      chips, result list with highlighted snippets → TranscriptSheet.
- [ ] Ask-mode panel reusing the chat streaming client (`useChat`-equivalent
      hook) pinned to the operator agent, with linked-session rendering.
- [ ] i18n, themes, mobile; empty/no-results states with example queries.

## Acceptance

- Keyword search for a known phrase from a past session (e.g. "briefing")
  returns ranked hits with snippets; opening one shows the full transcript.
- Spanish and English queries both return sensible results.
- Ask mode: a real question about past work returns an answer citing ≥1
  correct session, and the link opens it.
- `search_history` denied to agents not granted it (spot-check with a scoped
  agent).
- Migration applies cleanly on the live project (`supabase db push`) and on a
  virgin shadow db; typecheck/i18n-lint/build/daemon tests clean.

## Upstream

PR to origin after phase QA.
