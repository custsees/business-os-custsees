-- Multi-agent epic PRP 04: multi-user access to /chat.
--
-- chat_sessions already has `profile_id` (the owning user) — no new "user_id"
-- column needed, it already does what that would. What's new:
--   1. chat_sessions.agent_id: which daemon persona (daemon/agents.json,
--      e.g. "operator"/"assistant" — a STRING id, not a uuid FK) is pinned to
--      this conversation. Deliberately NOT a FK to public.agents: that table
--      is the Kanban board's AI-teammate roster (status/level/avatar,
--      assignable to tasks) — a different concept from the daemon's chat
--      personas. conversations.agent_id (existing, uuid → public.agents) is
--      untouched; it predates this epic and serves that other concept.
--   2. RLS: chat_sessions/chat_messages had a blanket
--      "authenticated ⇒ full CRUD" policy (fine when only the owner used
--      /chat). Opening /chat to admin/member needs real isolation: a member
--      must only see their OWN conversations. Replaces those two policies
--      with ones scoped to profile_id = auth.uid(), with an owner carve-out
--      (decision: owners may optionally see everyone's).
--
-- Idempotent: safe to re-run (add column if not exists, drop+recreate named
-- policies).

alter table public.chat_sessions
  add column if not exists agent_id text;

-- Drop the blanket policies the base schema's op_tables loop created for
-- these two tables (chat_sessions_authenticated_all / chat_messages_authenticated_all)
-- and replace with per-owner scoping.
drop policy if exists chat_sessions_authenticated_all on public.chat_sessions;
drop policy if exists chat_messages_authenticated_all on public.chat_messages;

drop policy if exists chat_sessions_own_or_owner on public.chat_sessions;
create policy chat_sessions_own_or_owner on public.chat_sessions
  for all to authenticated
  using (
    profile_id = auth.uid()
    or profile_id is null -- filas legacy/sistema sin dueño (ej. la thread "Automatizaciones" si no hubo owner al crearla)
    or exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'owner')
  )
  with check (
    profile_id = auth.uid()
    or profile_id is null
    or exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'owner')
  );

drop policy if exists chat_messages_own_or_owner on public.chat_messages;
create policy chat_messages_own_or_owner on public.chat_messages
  for all to authenticated
  using (
    exists (
      select 1 from public.chat_sessions cs
      where cs.id = chat_messages.session_id
        and (
          cs.profile_id = auth.uid()
          or cs.profile_id is null
          or exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'owner')
        )
    )
  )
  with check (
    exists (
      select 1 from public.chat_sessions cs
      where cs.id = chat_messages.session_id
        and (
          cs.profile_id = auth.uid()
          or cs.profile_id is null
          or exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'owner')
        )
    )
  );
