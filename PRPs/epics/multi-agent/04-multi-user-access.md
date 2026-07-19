# PRP 04 — Multi-user access: members chat with a scoped agent

> **Status: ✅ Done (2026-07-19).** All 6 design decisions shipped, with a few
> as-built deviations worth knowing:
> - **No new `user_id` column.** `chat_sessions.profile_id` already existed
>   and already does exactly what "user_id" would — adding a parallel column
>   would've been redundant schema debt. The migration only adds
>   `chat_sessions.agent_id` (new).
> - **`agent_id` is `text`, not a uuid FK to `public.agents`.** That table is
>   the *Kanban board's* AI-teammate roster (status/level/avatar, assignable
>   to tasks) — a different, pre-existing concept from the daemon's
>   `agents.json` chat personas. `conversations.agent_id` (existing, uuid FK)
>   is untouched; this PRP doesn't try to unify the two "agent" concepts.
> - **RLS gap found and closed while implementing this**: `chat_sessions`/
>   `chat_messages` had a blanket `authenticated ⇒ full CRUD` policy (harmless
>   while only the owner used `/chat`). The migration replaces it with
>   `profile_id = auth.uid()`-scoped policies (owner carve-out included).
> - **A related IDOR was found and fixed in the same pass** (not originally
>   scoped, but a direct consequence of opening `/chat` to more roles):
>   `/api/chat/stream`'s "inject recent cron context" branch read ANY
>   client-supplied `chatSessionId` via the service client (bypasses RLS) —
>   a member could have passed another user's session id and had its content
>   read back as "context". Now verifies ownership first.
> - **`agent-access.ts`'s policy is a static, hand-edited table** (not
>   database-backed) — `{owner/admin: 'all', member: ['assistant']}` — a
>   deployment operator edits it to match their own `agents.json` fleet, same
>   spirit as `.env.example`.
> - **AgentPicker is a standalone component**, not wired into `ChatPanel.tsx`'s
>   own state beyond the shared `agent-store.ts` — it's a new, isolated
>   addition to an already very large component. It now mirrors
>   `ModelPicker.tsx`'s keyboard-navigation machinery (↑↓/Enter/Esc,
>   scroll-into-view, preselect-current) rather than only supporting Esc, a
>   follow-up polish pass done post-epic (2026-07-19).
> - Selecting an agent updates a small Zustand store (`agent-store.ts`,
>   mirroring `model-store.ts`) that `sendMessage` reads on every REAL turn —
>   it does **not** use the `/use <id>` inline-command indirection `/model`/
>   `/effort` use, since (per this PRP's own decision #2) the server
>   re-resolves and enforces `agentId` on every request regardless.
> - Not manually browser-tested end-to-end (no real Supabase project or
>   daemon+`ANTHROPIC_API_KEY` wired together in this environment) — verified
>   via `npm run typecheck`/`build`/`i18n:lint` (all clean) and a standalone
>   script exercising `agent-access.ts`'s exact resolution logic against the
>   "member forges `agentId:\"operator\"`" scenario this PRP's acceptance
>   criteria calls out explicitly.

## Goal

Let `member`/`admin` users (family / company) sign up and chat with an agent from
the app, each with their **own** conversations, while owner-only modules and the
full operator toolset stay protected. Add the app-side **agent picker** and turn
attribution. Product stays single-tenant.

## Context (verified)

- `/chat`, `/conversations`, `/segundo-cerebro`, `/finanzas` are **owner-only**
  today (`src/lib/permissions.ts:6-16`). Members currently land on `/board`.
- Login is allowlist-gated; `OWNER_EMAIL` → owner, `ADMIN_EMAILS` → admin,
  `ALLOWED_EMAILS` → member (`handle_new_user` + signup action;
  `supabase/migrations/00000000000000_base_schema.sql`, `src/actions/auth.ts`).
- The chat proxy forwards the browser turn to the daemon
  (`src/app/api/chat/stream/route.ts`); the daemon trusts the app via the shared
  `OPENCLAW_GATEWAY_TOKEN`.
- `chat_sessions`/`chat_messages`/`conversations`/`agents` tables exist; the daemon
  now accepts `agentId` (PRP 02) and scopes tools per agent (PRP 03).

## Files to create / modify

```
src/lib/permissions.ts                # open /chat + /conversations to member/admin
supabase/migrations/<new>_agent_access.sql  # chat_sessions.user_id + agent_id; conversations.agent_id; RLS "own rows"; profile.locale reserved
src/app/api/chat/stream/route.ts      # derive allowed agentId from the session role; inject it (never trust client)
src/lib/agent-access.ts               # role → allowed agent ids + default agent (server-only policy)
src/features/chat/components/AgentPicker.tsx   # header dropdown of agents the user may use
src/features/chat/hooks/useAgents.ts  # GET /api/chat/agents (proxies daemon GET /agents, filtered by role)
src/app/api/chat/agents/route.ts      # role-filtered agent list for the UI
src/features/chat/hooks/useChat.ts    # send agentId; scope session list to the current user
docs/AGENT-SERVER.md                  # note: app is the authority on which agent a user may invoke
```

## Design decisions

1. **Route access**: `/chat` and `/conversations` open to `['owner','admin','member']`.
   `/finanzas`, `/segundo-cerebro`, `/cron`, `/ops`, `/draw3` stay as-is (owner/admin).
   Members get chat, board, calendar, settings.
2. **The app is the trust boundary**: the daemon will run whatever `agentId` it's
   handed. So `/api/chat/stream` **derives** the allowed agent from the
   authenticated session's role via `agent-access.ts` and overwrites any
   client-supplied `agentId` that isn't permitted. A member can only ever invoke
   agents on their allow-list (e.g. the read/ask "assistant"); the owner can invoke
   all. This is the enforcement point — never rely on the client.
3. **Per-user sessions & isolation**: add `user_id` to `chat_sessions`/`conversations`;
   RLS + query scoping so each user sees only their own conversations
   (`/conversations`, session history). Because `chatKey = chatSessionId` is already
   unique per conversation (PRP 02), two users' daemon SDK sessions never collide —
   this PRP just enforces visibility app-side. Owners may optionally view all
   (admin surface) — keep that behind the owner role.
4. **Attribution**: persist `agent_id` on `conversations`/`chat_sessions` and pass
   the acting `user_id`/role to the daemon as turn `context` metadata so run-bus
   events attribute both the user and the agent. `/ops` and `/conversations` show
   "who asked which agent".
5. **Scope, not tenancy**: this is **not** data partitioning — members can still
   read shared operational data the app already exposes to their role (board,
   calendar). What's protected is (a) owner-only routes, (b) the operator toolset
   (members' agent can query + notify, not mutate finances/tasks unless you widen
   their agent's `tools`). Adjust per household/company by editing `agent-access.ts`
   + the member agent's `tools`.
6. **Agent picker UX**: a header dropdown listing the agents the current user may
   use (from `/api/chat/agents`); selection is sent as `agentId` and pinned to the
   conversation. Single-agent deployments (no `agents.json`) hide the picker.

## Acceptance criteria

- A `member` signs up (email in `ALLOWED_EMAILS`), reaches `/chat`, and talks to the
  scoped assistant; they **cannot** open `/finanzas` or `/segundo-cerebro`.
- The member's assistant answers/queries but cannot mutate finances/tasks (tool
  scope from PRP 03 holds end-to-end through the app).
- A member sees only their own conversations; the owner sees theirs (and, if
  enabled, all).
- A member forging `agentId:"operator"` in the request still gets their scoped
  agent (app overrides it) — verify the override server-side.
- With no `agents.json`, members chat with the single default agent; picker hidden;
  everything else unchanged.
- New migration is idempotent and additive (`IF NOT EXISTS`, guarded policies).

## Verification

```bash
npm run typecheck && npm run build
# as a member session: attempt a forged agentId and an owner-only route
curl -i -X POST /api/chat/stream -d '{"message":"hola","agentId":"operator"}'   # served by member's agent
curl -i /finanzas   # redirected away (not owner)
```

## Security note

Opening chat to more people widens the indirect-prompt-injection surface (members
paste external text into turns). The daemon's `SECURITY_PREAMBLE` + `wrapExternal`
+ non-blocking injection scan already cover the model boundary; the **real**
guardrail for members is the **scoped toolset** (they can't trigger destructive or
owner-only actions). Keep member agents read/ask by default and widen deliberately.
