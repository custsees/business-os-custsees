# PRP 02: App-Side Rename — `agents` → `board_teammates`

> **Epic:** Board Teammates Rename (`board-teammates-rename`)
> **Status:** ✅ Implemented (2026-08-05)
> **Dependencies:** 01 (the table must already be renamed before app code
> can query the new name)

---

## ✅ Implementation status (2026-08-05)

Re-audited the 8-file list against the real files before editing, per this
PRP's own warning about false positives — two turned out to need **no
change**:

- `src/lib/calendar/api-auth.ts` — its `agent_id` is `activities.agent_id`,
  an FK **column** name, explicitly out of scope (decision 7: FK columns
  stay `agent_id` etc.). Not a `public.agents`/`board_teammates` reference
  at all in the sense this PRP cares about.
- `src/app/api/deck/recall/route.ts` — its `agent_id`/`agentId` is
  `conversations.agent_id`, passed straight through from
  `search_conversations()` with no join/display — confirmed against
  `20260719000000_agent_access.sql`'s own comment (`conversations.agent_id`
  really is a FK into this table, predating the multi-agent epic, "untouched
  ... serves that other concept"). Same FK-column exemption as above.

The other 6 got real edits, plus **one file beyond the original list**:
`src/features/search/components/SearchDialog.tsx`. Not optional — renaming
`SearchResult['type']`'s `'agent'` member (`useSearch.ts`) to `'teammate'`
required updating its one consumer, `RESULT_TYPE_META`, the same kind of
necessary follow-through the taxonomy epic's `AutonomyLinkedKind` widening
required for `LinkPicker.tsx`/`LinkedArtifact.tsx`. The dialog's global
"Agents" result-group label is also now "Teammates" — a real, user-visible
instance of the exact ambiguity this whole rename exists to resolve (global
search showing "Agents" next to a totally different `agent_fleet_config`
concept elsewhere in the app), caught and fixed rather than left as a
literal reading of an 8-file list that undercounted its own blast radius by
one file, the same class of gap prior epics in this family have repeatedly
found in their own written scope.

**`src/types/database.ts`**: both representations renamed per the ground
truth (`Database['public']['Tables']['agents']` → `board_teammates`, with
`role`→`title` in `Row`/`Insert`/`Update`, plus the descriptive
`foreignKeyName: 'fk_agents_current_task'` → `'fk_board_teammates_current_task'`;
`export interface Agent` → `BoardTeammate`, `role`→`title`). Also updated 3
usages of the `Agent` type as an optional joined-relation field on
`Message`/`Activity`/`Conversation` (`agent?: Agent` → `agent?:
BoardTeammate`, etc.) — field *names* on these hand-maintained convenience
interfaces are left as-is (`agent`/`agents`), matching decision 7's same
"don't rename every incidental identifier" restraint applied to FK columns.

**`TaskDetailPanel.tsx`**: `Agent` import → `BoardTeammate`; the
`.select('*, agents(*)')` embed and its `MessageWithAgent.agents` field
renamed to `board_teammates` (the embed key **must** match the real
Supabase relation name post-rename — this one isn't optional the way the
`database.ts` convenience-interface field names are); `.from('agents')` →
`.from('board_teammates')`; `agent.role` (the `@mention` picker, line 772)
→ `agent.title`. Left untouched, deliberately: `commentAgent`/
`setCommentAgent`/`allAgents`/`fetchAgents`/local `.map((agent, i) =>` names
— internal identifiers, not part of what this PRP scopes (the collision is
the table/type/field, not every local variable that happens to say
"agent").

**`openclaw/action/route.ts`** (5 call sites) / **`openclaw/event/route.ts`**
(7 call sites): straight `.from('agents')` → `.from('board_teammates')`,
plus one `role`→`title` in `action/route.ts`'s `query_agents` action
handler's select list. Checked `event/route.ts` against
`PRPs/completed/11-brain-cron-ingestion-bug.md` per the ground-truth
warning — that fix was about a hard-fail on an *empty* table, unrelated to
what it's named; the rename doesn't touch that logic at all.

**`local-first/pull/route.ts`**: `.from('agents')` → `.from('board_teammates')`,
plus its own internal snapshot payload key (`agents:` →
`teammates:`, in the `'activity:analytics'` cache entry) — confirmed via
repo-wide grep to have **zero consumers** anywhere in `src/lib/local-first`
or elsewhere (this snapshot is written to the local cache but never read
back by that key), so renaming it for internal consistency carried no
functional risk.

**Not touched, out of scope, flagged rather than fixed:** `SearchDialog.tsx`
also has a dead `router.push('/agents')` command-palette entry ("Go to
Agents" / "View agent management") — `/agents` isn't a route anywhere in
this app (agent fleet management lives at `/capabilities?tab=agents`). This
predates this rename, isn't about `public.agents` at all (its own label
suggests the daemon fleet, a different "agent" concept), and fixing a
broken navigation shortcut is a different bug in a different subsystem —
noted here so it isn't mistaken for something this PRP addressed.

A repo-wide grep after all edits confirms: zero `.from('agents')` /
`.from("agents")` call sites and zero bare `Agent` type references remain
in `src/`.

Verified: `npm run typecheck`, `npm run test`, `npm run i18n:lint`,
`npm run build` — all green. Not verified: the `@mention` picker, task
assignment, and global search actually working end-to-end against a live,
renamed table — no Supabase project reachable from this environment, same
standing gap PRP 01 (and every migration-bearing PRP in this repo) already
flagged.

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
