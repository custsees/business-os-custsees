# PRP 01: Skills → Supabase Backbone

> **Epic:** Fleet Self-Service Authoring (`fleet-self-service-authoring`)
> **Status:** Completed & Verified (2026-08-09). The Supabase-backed custom
> skill store, daemon refresh/cache path, integrity fixes, and verification
> suite shipped before the epic was archived.
> **Dependencies:** none. This is the foundation PRP 02, 03, and 04 build on.
> **Branch:** `feat/skills-supabase-backbone`, off `main`. Commit by phase
> (schema → daemon → app route → docs), PR to `main` when done — see the
> epic README's "Implementation workflow" section for the full process.

---

## Goal

Give skills a second, database-backed source alongside the existing
file-based one, without changing anything about how the 4 existing shipped
skills behave. `daemon/src/agent/skills.ts` gains a remote-fetch path that
mirrors `daemon/src/agent/agents-config.ts`'s exactly — same fetch/cache/
fallback shape — and `resolveSkills()` checks the database-backed map first,
falling back to the on-disk file. Also fixes two real data bugs found while
verifying this PRP's own ground truth (see the epic README): `autonomy-map`'s
skill.json missing a required `name` field, and `statement-ingestion` being
absent from the hardcoded shipped-skills list.

## Ground truth (confirmed 2026-08-08, re-confirm before implementing)

- `daemon/src/agent/skills.ts` — `skillManifestSchema` (`{name: required,
  description?, category?, tools: string[] default [], mcpServers?:
  string[]}`), `loadSkill(skillsDir, name)` reads `skillsDir/<name>/
  skill.json` + `SKILL.md` synchronously via `fs.readFileSync`,
  `resolveSkills(skillsDir, names)` maps names → skills, unions their tools,
  joins their prompt fragments. `listSkillNames(skillsDir)` lists
  subdirectory names. All pure, synchronous, zero network/config.js import
  (deliberately — see the file's own top comment; `skills.test.ts` runs
  without `OPENCLAW_GATEWAY_TOKEN` because of this).
- `daemon/src/agent/agents-config.ts` — the **exact pattern to mirror**:
  `fetchRemoteFleet()` (calls `GET /api/openclaw/agents-config`, bearer
  token, returns `{status:'ok', agents, autonomyMode} | {status:'unreachable'}`),
  `cachePath()` (`path.join(config.DATA_DIR, 'agents-fleet-cache.json')`),
  `readCachedFleet()`/`writeCachedFleet()` (atomic tmp-then-rename write,
  best-effort on failure).
- `daemon/src/agent/registry-core.ts`'s `buildProfile()` calls
  `resolveSkills(skillsDir, e.skills)` synchronously while building each
  agent's profile, inside `parseFetchedFleet()`/`parseAgentsConfig()`. Both
  of those are themselves called synchronously from `registry.ts`'s
  `initialLoad()`/`refresh()` (both `async function`s) — meaning the async
  boundary already exists one level up. The remote skills fetch belongs at
  that same level, not inside `resolveSkills()` itself.
- `daemon/src/agent/registry.ts`'s `initialLoad()`/`refresh()` already fetch
  the remote agent fleet once per cycle and pass the *already-fetched* data
  down synchronously (`fallback`, `skillsDir` params to `parseFetchedFleet`).
  The remote skills list should be fetched the **same way, in the same
  cycle** — one more `await` alongside `fetchRemoteFleet()`, then threaded
  down as one more parameter.
- `daemon/src/http/routes/agents.ts`'s `GET /agents/config` currently builds
  `capabilities.skills` via `listSkillNames(skillsDir)` (disk only) and
  `POST /agents/reload` calls `registry.reload()` → `refresh()`. Both need
  to become skills-source-aware (disk ∪ database).
- `daemon/src/deck/inventory.ts`'s `buildSkills()` (called from the Deck
  inventory builder) is the **other** consumer of `loadSkill`/
  `listSkillNames` — it iterates every skill on disk to build the
  Deck/Capabilities Skills catalog. This needs the same disk ∪ database
  treatment, or the new custom skills won't show up in that catalog at all
  (breaking PRP 02's UI, which reads from this same inventory for its list
  view, same as the read-only tab does today).
- `src/app/api/openclaw/agents-config/route.ts` — the app-side pattern to
  mirror for a new `/api/openclaw/skills-config` route: `GET`, bearer
  `OPENCLAW_GATEWAY_TOKEN` checked against `process.env.OPENCLAW_GATEWAY_TOKEN`,
  `createServiceClient()`, no RLS client policies (service-role only).
- `docs/AGENT-TAXONOMY.md` §1's table: `daemon/skills/<name>/{skill.json,
  SKILL.md}` is explicitly the surviving "skill" concept (the catalog's
  `skills[]` was renamed to `blueprints[]` specifically to stop colliding
  with it) — name the new table and every symbol around this feature to
  keep meaning *this*, never the catalog concept.

## Data model

New migration, `supabase/migrations/<timestamp>_daemon_skills.sql`:

```sql
-- Daemon skills (fleet-self-service-authoring epic PRP 01): a second,
-- per-installation source for daemon/src/agent/skills.ts's Skill concept —
-- a prompt fragment + tool allowlist an agent equips via agent.skills[].
-- NOT the autonomy catalog's blueprints[] (see docs/AGENT-TAXONOMY.md §1,
-- which resolved this exact name collision once already — do not
-- reintroduce it). Named daemon_skills, not "skills", for the same reason
-- agent_fleet_config isn't named "agents" (20260721000000_agent_fleet_config.sql's
-- own comment) — a bare, generic name invites exactly this kind of collision.
--
-- id is a plain text slug (matches skill.json's directory-name convention
-- and agent.skills[] references, which are bare strings), not a generated
-- uuid — same reasoning as agent_fleet_config.id.
--
-- File-based skills (daemon/skills/<name>/) are NOT migrated here and
-- coexist permanently — see the epic README's decision 2. This table is
-- exclusively for skills created via the app UI (PRP 02) or a chat agent
-- (PRP 03); daemon/src/agent/skills.ts checks this table first, falls back
-- to the on-disk file.

create table if not exists public.daemon_skills (
  id           text primary key,
  name         text not null,
  description  text,
  category     text,
  tools        text[] not null default '{}',
  prompt       text not null default '',   -- SKILL.md equivalent
  is_active    boolean not null default true,
  created_by   text,                        -- 'ui' | 'chat:<agentId>' — free text, informational only
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

drop trigger if exists set_updated_at on public.daemon_skills;
create trigger set_updated_at before update on public.daemon_skills
  for each row execute function public.set_updated_at();

alter table public.daemon_skills enable row level security;
-- Deliberately no client policies: read/write only via createServiceClient()
-- (service_role) from owner/admin-gated Settings routes and the daemon's
-- gateway-token route — same posture as agent_fleet_config.
```

Confirm `public.set_updated_at()` already exists as a shared trigger
function before writing this (it's used by `agent_fleet_config` and others)
— if so, this migration just reuses it, no new function needed.

## Daemon changes

### 1. `daemon/src/agent/skills-config.ts` (new file)

Mirror `agents-config.ts` almost exactly:

```ts
export type RemoteSkillsResult =
  | { status: 'ok'; skills: unknown[] }
  | { status: 'unreachable' }

export async function fetchRemoteSkills(): Promise<RemoteSkillsResult> {
  const res = await mcFetch<{ skills?: unknown[] }>('/api/openclaw/skills-config', { method: 'GET' })
  if (!res.ok) return { status: 'unreachable' }
  return { status: 'ok', skills: res.body.skills ?? [] }
}

function cachePath(): string {
  return path.join(config.DATA_DIR, 'skills-cache.json')
}

export function readCachedSkills(): unknown[] | null { /* same shape as readCachedFleet */ }
export function writeCachedSkills(skills: unknown[]): void { /* same shape as writeCachedFleet */ }
```

An empty remote list (`skills: []`, `res.ok`) is authoritative-empty, same
rule as agents: "the app answered, there are 0 custom skills" is not a
failure and must not trigger the cache/fallback chain — only
`status: 'unreachable'` does.

### 2. `daemon/src/agent/skills.ts` changes

- Add a zod schema for the remote shape (`id`, `name`, `description?`,
  `category?`, `tools: string[]`, `prompt: string`) — call it
  `remoteSkillSchema`, parsed the same fail-soft way `parseFetchedFleet`
  handles agents (a malformed remote skill logs a warning and is skipped,
  it does not crash the whole registry load — unlike a malformed *file*
  skill, which stays fail-fast via `SkillError`, since a file is
  code-reviewed and a bad one is a real bug, not a transient remote glitch).
- `resolveSkills(skillsDir, names, remoteSkills: Map<string, Skill>)` — new
  third parameter. For each name: check `remoteSkills.get(name)` first, else
  `loadSkill(skillsDir, name)`. Keep the exact same fail-fast contract for
  names found in **neither** place (an agent declaring a skill id that
  resolves nowhere is still a hard error, same as today).
- `listSkillNames(skillsDir, remoteSkills)` → return
  `[...new Set([...diskNames, ...remoteSkills.keys()])]`.
- Add `skillSource(name, skillsDir, remoteSkills): 'shipped' | 'custom'` —
  `remoteSkills.has(name) ? 'custom' : 'shipped'`. This is the function that
  replaces `daemon/src/deck/inventory.ts`'s hardcoded `SHIPPED_SKILLS` Set
  (see below) — a file-based skill is *always* shipped, a DB-backed one is
  *always* custom, no hand-maintained list to go stale again.

### 3. `daemon/src/agent/registry-core.ts` threading

`buildProfile()` and its callers (`parseAgentsConfig`, `parseFetchedFleet`)
need the remote skills map threaded through as one more parameter, alongside
`skillsDir`. Keep it optional with an empty-Map default at the lowest level
so `registry-core.test.ts` (which deliberately has no config.js dependency)
doesn't need to construct one for cases that don't exercise skills.

### 4. `daemon/src/agent/registry.ts` changes

`initialLoad()` and `refresh()` both currently do roughly:

```ts
const remote = await fetchRemoteFleet()
```

Add, right alongside it:

```ts
const remoteSkills = await fetchRemoteSkills()
const skillsMap = remoteSkills.status === 'ok'
  ? buildRemoteSkillsMap(remoteSkills.skills)  // parses + indexes by id, logs+skips malformed entries
  : (readCachedSkills() ? buildRemoteSkillsMap(readCachedSkills()!) : new Map())
if (remoteSkills.status === 'ok') writeCachedSkills(remoteSkills.skills)
```

Thread `skillsMap` into every `parseFetchedFleet`/`parseAgentsConfig` call
site alongside the existing `skillsDir`/`fallback` arguments. **This fetch
must not become a second point of failure that takes down agent loading** —
if the skills fetch fails but the agents fetch succeeds, log a warning and
proceed with an empty/cached skills map rather than falling all the way back
through the agents fallback chain. The two fetches are independent failure
domains; don't couple them.

### 5. `daemon/src/http/routes/agents.ts` changes

- `GET /agents/config`'s `capabilities.skills` — replace
  `listSkillNames(skillsDir)` with the disk-∪-database version from change 2
  (needs access to the currently-loaded remote skills map; expose it from
  `registry.ts` the same way `registry.getActiveAutonomyMode()` exposes the
  cached autonomy mode, e.g. `registry.getSkillsMap()`).
- `POST /agents/reload` already calls `registry.reload()` → `refresh()`,
  which (after change 4) now refreshes skills too. No separate
  `/skills/reload` route needed — one reload signal covers both, which is
  also simpler for PRP 02/03 to call.

### 6. `daemon/src/deck/inventory.ts` changes

- Delete the hardcoded `SHIPPED_SKILLS` Set (line 31).
- `buildSkills()` needs to iterate `listSkillNames(dir, remoteSkills)`
  (both sources) instead of just `listSkillNames(dir)`, and for each name,
  load it via the disk-or-remote logic from change 2, and set
  `source: skillSource(name, dir, remoteSkills)` instead of
  `source: SHIPPED_SKILLS.has(name) ? 'shipped' : 'custom'`.
- This is also where the `statement-ingestion` mis-classification bug gets
  fixed, for free — it's a real file on disk, so `skillSource()` correctly
  returns `'shipped'` for it without needing to be named anywhere.

## App changes

### 1. `src/app/api/openclaw/skills-config/route.ts` (new)

Mirror `src/app/api/openclaw/agents-config/route.ts` closely:

```ts
export async function GET(request: Request) {
  // bearer OPENCLAW_GATEWAY_TOKEN check, identical to agents-config/route.ts
  const supabase = createServiceClient()
  const { data, error } = await supabase
    .from('daemon_skills')
    .select('id, name, description, category, tools, prompt')
    .eq('is_active', true)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ skills: data ?? [] })
}
```

No mode filtering needed (skills aren't autonomy-mode-scoped — that's an
agent/cron concept, not a skill one; don't copy that part of
`agents-config/route.ts`).

## Fixing the two found data bugs

1. **`daemon/skills/autonomy-map/skill.json`** — add the missing `name`
   field. Recommended value: `"autonomy-map"` (matches its directory name,
   same convention every other shipped skill already follows — check
   `finance-analyst/skill.json` and `local-events-scout/skill.json` for the
   exact style to match). Add `description`/`category` too while touching
   the file, matching the other three skills' completeness — not required
   by the schema, but this skill is currently the only one missing them,
   and it's a one-line-diff opportunity to fix that inconsistency.
2. **`statement-ingestion` shipped/custom mis-classification** — fixed
   structurally by change 6 above (deleting `SHIPPED_SKILLS`), not by
   editing a list. Confirm after the change that it shows `source:
   'shipped'` and `autonomy-map` no longer logs `deck: skill ilegible`.

## Files to create / modify

| File | Change |
|---|---|
| `supabase/migrations/<ts>_daemon_skills.sql` | New table, per schema above |
| `daemon/src/agent/skills-config.ts` | New — fetch/cache/read, mirrors `agents-config.ts` |
| `daemon/src/agent/skills.ts` | `remoteSkillSchema`, `resolveSkills()`/`listSkillNames()` gain a `remoteSkills` param, new `skillSource()` |
| `daemon/src/agent/registry-core.ts` | Thread `remoteSkills` map through `buildProfile()`/`parseAgentsConfig()`/`parseFetchedFleet()` |
| `daemon/src/agent/registry.ts` | `initialLoad()`/`refresh()` also fetch+cache remote skills; new `registry.getSkillsMap()` |
| `daemon/src/http/routes/agents.ts` | `GET /agents/config`'s `capabilities.skills` becomes disk ∪ database |
| `daemon/src/deck/inventory.ts` | Delete `SHIPPED_SKILLS`, use `skillSource()`; iterate both sources in `buildSkills()` |
| `daemon/skills/autonomy-map/skill.json` | Add missing `name` (+ `description`/`category`) |
| `src/app/api/openclaw/skills-config/route.ts` | New — mirrors `agents-config/route.ts` |
| `daemon/README.md` | "Tool scoping, skills, delegation" section: document the two-tier shipped/custom model, correct the "skills ship committed" claim to "shipped skills ship committed; custom skills are per-installation, database-backed" |

## Verification Plan

### Automated

```bash
npm run typecheck        # app
cd daemon && npm run typecheck && npm test   # daemon (node:test)
```

Extend `daemon/test/skills.test.ts` with cases for: `resolveSkills` finding
a name in the remote map before checking disk; a name in neither failing
fast; `skillSource()` returning the right value for both a known disk name
and a known remote-only name. Extend `daemon/test/registry.test.ts` for the
threading (an agent with a `skills[]` entry that only exists in the passed
remote map resolves successfully).

### Manual (needs a reachable Supabase project — not available in this
authoring environment)

1. Insert a row directly into `daemon_skills` (id `test-skill`, some
   `tools`, some `prompt`), confirm `GET /api/openclaw/skills-config`
   returns it.
2. Add `"test-skill"` to an existing agent's `skills` array via
   `PATCH /api/settings/agents/:id`, `POST /agents/reload`, confirm that
   agent's `effectiveAllowedTools` now includes `test-skill`'s tools and its
   persona includes `test-skill`'s prompt text (via `GET /agents/config` or
   a live chat turn).
3. Confirm the 4 existing file-based skills are completely unaffected —
   diff `GET /agents/config`'s `capabilities.skills` and every existing
   agent's `effectiveAllowedTools` before and after this PRP with
   `daemon_skills` empty; must be byte-identical.
4. Confirm `daemon: deck: skill ilegible` no longer appears in the log for
   `autonomy-map` after its `skill.json` fix, and that
   `Capabilities → Skills` (or `GET /deck/inventory`) shows
   `statement-ingestion` with `source: 'shipped'`.
5. Kill the app (simulate `status: 'unreachable'`), confirm the daemon falls
   back to `skills-cache.json` without crashing, same as the agents fallback
   chain already does.
