# PRP 02: App-Side Rename — `agents` → `board_teammates`

> **Epic:** Board Teammates Rename (`board-teammates-rename`)
> **Status:** Proposed
> **Dependencies:** 01 (the table must already be renamed before app code
> can query the new name)

---

## Goal

Update every app-side reference to the old `agents` table name to
`board_teammates`, rename the hand-maintained `Agent` TS interface to
`BoardTeammate` (the fourth "agent" collision, found during this epic's
research — see the epic README's decision 6), and rename `role` references
to `title` (decision 5) everywhere the field is read or displayed.

## Ground truth (verified against the real files, 2026-08-05)

8 files reference `.from('agents')` or an `agent_id`-shaped field tied to
this table: `src/types/database.ts`, `src/lib/calendar/api-auth.ts`,
`src/features/tasks/components/TaskDetailPanel.tsx`,
`src/features/search/hooks/useSearch.ts`,
`src/app/api/openclaw/action/route.ts`,
`src/app/api/openclaw/event/route.ts`,
`src/app/api/local-first/pull/route.ts`, `src/app/api/deck/recall/route.ts`.
This list was found with a broad grep (`\.from\(['"]agents['"]\)|agent_id`)
— confirm each hit is actually this table before editing; `agent_id`-named
local variables unrelated to `public.agents` are possible false positives,
the same caveat the taxonomy epic's PRP 02 hit with `skills` i18n keys.

`src/app/api/openclaw/event/route.ts` in particular already has documented
history here: `PRPs/completed/11-brain-cron-ingestion-bug.md` fixed a bug
where this exact route's agent-resolution logic hard-failed when
`public.agents` was empty, even though `conversations.agent_id` is nullable
and never needed a resolved Kanban teammate for cron/chat logging. Read that
PRP before touching this file — the rename must not reintroduce the same
failure mode.

No generated Supabase types file exists in this repo (checked: no
`database.types.ts`/`supabase.types.ts`) — `src/types/database.ts` is
hand-maintained, so this rename is a manual edit here, not a regeneration
step. (Switching to `supabase gen types` was considered and deliberately
kept out of this epic — epic README decision 8 — but note it here since it's
the direct reason this PRP's edits are manual instead of free.)

`src/types/database.ts` carries the `agents` table **twice**: the
Supabase-generated-style `Database['public']['Tables']['agents']` block
(`Row`/`Insert`/`Update`, `role: string` at minimum in `Row`, around line
51–68) and a standalone flat convenience type, `export interface Agent { id,
name, role, status, level, avatar, ... }` (around line 502–518). Both need
the table key/type name updated (`agents` → `board_teammates`,
`Agent` → `BoardTeammate`) and both need `role` → `title` in their field
lists. Anywhere else in the codebase that imports `Agent` from this file
needs the same rename applied to the import.

`role` is read/displayed in exactly one place found so far:
`src/features/tasks/components/TaskDetailPanel.tsx:772`
(`<span ...>{agent.role}</span>`, inside the `@mention` autocomplete list) —
becomes `{teammate.title}` (or whatever the renamed local variable ends up
being called).

## Detailed changes

### 1. Table name string literals

- Every `.from('agents')` (or template-literal equivalent) →
  `.from('board_teammates')`.

### 2. Hand-maintained types

- `src/types/database.ts`: rename both representations of this table
  (per the ground-truth note above) — the `Database` type's `agents` key
  and the standalone `export interface Agent` — to `board_teammates` /
  `BoardTeammate` respectively, including `role` → `title` in each field
  list. Update every other file that imports `Agent` from here.

### 3. Per-file audit

- `TaskDetailPanel.tsx`, `useSearch.ts`: confirm these reference the Kanban
  teammate concept (assignee picker, search results including teammates)
  and not `agent_fleet_config` or the daemon's agent registry — both "agent"
  concepts can plausibly appear near task/search code, which is exactly the
  confusion this whole taxonomy effort exists to remove. `TaskDetailPanel.tsx`
  specifically needs its `agent.role` display (line 772) updated to the
  renamed field.
- `openclaw/action/route.ts`, `openclaw/event/route.ts`: cross-reference
  against `PRPs/completed/11-brain-cron-ingestion-bug.md` per the
  ground-truth note above.
- `local-first/pull/route.ts`, `deck/recall/route.ts`: confirm whether
  these read the table directly or only pass through an id/label already
  resolved elsewhere.

## Verification Plan

### Automated

```bash
npm run typecheck
npm run build
```

### Manual

1. Assign a task to a Kanban teammate in the UI — confirm it still works
   end to end post-rename.
2. Re-run whatever manual check verified PRP 11's original fix (a cron/chat
   event logging correctly with `public.agents`/`board_teammates` empty) —
   confirm the rename didn't reintroduce that failure mode.
3. Grep `src/` for residual `'agents'` string literals, bare `Agent` type
   references, or `.role` reads tied to this table — anything left should be
   `agent_fleet_config`-related (a different, correctly-named concept) or a
   comment explaining the historical name.
4. Type `@` in a task comment box — confirm the autocomplete list still
   shows each teammate's avatar, name, and title tag correctly.
