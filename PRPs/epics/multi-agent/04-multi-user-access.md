# PRP 04 — Multi-user access: members chat with a scoped agent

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
