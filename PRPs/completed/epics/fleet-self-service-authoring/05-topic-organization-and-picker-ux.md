# PRP 05: Topic Organization + Picker UX

> **Epic:** Fleet Self-Service Authoring (`fleet-self-service-authoring`)
> **Status:** Completed & Verified (2026-08-09).
> **Dependencies:** PRPs 01–03 (touches files those PRPs also edit —
> `NewAgentForm.tsx`, `NewCronJobModal.tsx`, `GET /agents/config`'s
> `capabilities` response shape. Land after them to avoid two PRPs racing
> on the same diff, per the epic README's sequencing note).
> **Branch:** `feat/topic-organization-picker-ux`, off `main` (after PRP
> 01–03 have merged). Commit by phase (tool-category taxonomy + migration
> → app routes/hook → `NewAgentForm`/`AgentDetailModal` picker rewrite →
> `AgentsTab`/`CronJobList` toolbars → `McpTab` fix + i18n), PR to `main`
> when done — see the epic README's "Implementation workflow" section.

---

## Goal

Two related organization problems, found while checking this epic's own
ground truth:

1. **The tools/skills pickers inside agent creation/editing are a wall of
   checkboxes.** `NewAgentForm.tsx` renders `capabilities.tools` (29+ raw
   tool ids, growing) and `capabilities.skills` (unbounded once PRP 02
   ships) as flat, ungrouped, unsearchable two-column grids. This PRP groups
   both — tools by a new static category taxonomy, skills by their existing
   `category` field — and adds search.
2. **Agents and crons have no way to be tagged/organized by topic at all**,
   unlike skills (which already have a free-text `category` and a working
   filter UI on `Capabilities → Skills`). This PRP adds the same `category`
   field to `agent_fleet_config` and to cron jobs, and reuses the exact same
   filter component (`CatalogToolbar`) on the Agents and Automations tabs so
   all three resource types organize the same way.

## Ground truth

- `src/features/agents-admin/components/NewAgentForm.tsx:228-240` (tools
  picker) and `:246-257` (skills picker) — the exact code this PRP replaces.
  Both are `{list.map((x) => <label><input type="checkbox".../>{x}</label>)}`
  inside a `grid grid-cols-2` — no grouping, no search, tool ids shown raw
  (no human-readable label or description).
- `daemon/src/agent/tools/index.ts`'s `BUSINESS_OS_TOOL_IDS` array — already
  informally clustered by blank-line groups in source order: tasks (3),
  projects (3), calendar (2), finance movements (4), finance documents (6),
  notify (1), local events (2), search (1), memory (1), autonomy jobs (4) —
  plus `create_skill`/`create_cron` once PRP 03 lands. This PRP formalizes
  that into real, named categories.
- `daemon/skills/*/skill.json`'s `category` field (`skillManifestSchema.
  category?: string`) — already exists, already used by `SkillsTab.tsx`'s
  `CatalogToolbar` filter. This PRP does not change the skill schema; it
  reuses this exact field/pattern for agents and crons.
- `src/features/deck/components/library/CatalogToolbar.tsx` — fully generic
  (`search`, `groups: ChipGroup[]`, `sort?`, `count`), state-controlled by
  the caller. **Reuse this component directly, do not fork it.**
- `src/features/agents-admin/components/AgentsTab.tsx` and
  `src/features/cron/components/CronJobList.tsx` — the two tabs that need a
  toolbar added. Read `SkillsTab.tsx`'s existing wiring (`useMemo` for
  filtered list, `params.get('cat')`/`setParams` via
  `useCapabilitiesParams()`) as the pattern to copy — both new tabs should
  end up structured the same way.
- `src/features/capabilities/components/tabs/McpTab.tsx:21` — hardcoded
  `count: 25`, already stale (currently 29, undercounting). Fix while this
  PRP is already touching `capabilities.tools`'s shape: derive it from
  `capabilities.tools.length` (already fetched by `useAgentFleet`, or
  fetch/pass it the same way).

## Design

### Static tool categories

New export in `daemon/src/agent/tools/index.ts` (or a sibling
`tool-categories.ts` if that file is getting crowded — implementer's call,
keep `BUSINESS_OS_TOOL_IDS` as the single source of the flat list either
way):

```ts
export const TOOL_CATEGORIES: { id: string; label: string; tools: string[] }[] = [
  { id: 'tasks', label: 'Tareas y proyectos', tools: ['create_task', 'update_task', 'query_tasks', 'create_project', 'query_projects', 'update_project'] },
  { id: 'calendar', label: 'Calendario', tools: ['query_events', 'create_event'] },
  { id: 'finance', label: 'Finanzas', tools: ['add_movement', 'query_finances', 'add_snapshot', 'add_recurring', 'list_finance_documents', 'read_finance_document', 'fetch_finance_document', 'update_finance_document', 'import_movements', 'release_stale_finance_documents', 'query_finance_signals', 'create_finance_account'] },
  { id: 'notify', label: 'Notificaciones', tools: ['notify_owner'] },
  { id: 'local-events', label: 'Eventos locales', tools: ['query_local_event_sources', 'store_local_events'] },
  { id: 'memory', label: 'Memoria y búsqueda', tools: ['search_history', 'store_memory'] },
  { id: 'autonomy', label: 'Autonomía', tools: ['query_jobs', 'update_job_status', 'link_job', 'query_blueprints'] },
  { id: 'fleet-admin', label: 'Administración de flota', tools: ['create_skill', 'create_cron'] },
]
```

Exact label copy is a placeholder above — go through `next-intl`
(`capabilities.agents.toolCategories.*` or similar), not hardcoded Spanish
in the TS file, per `AGENTS.md`'s i18n hard rule. Validate at daemon
startup (or via a test) that every id in `BUSINESS_OS_TOOL_IDS` appears in
exactly one category and vice versa — this list will drift the same way
`SHIPPED_SKILLS` did (PRP 01's finding) unless something catches it; prefer
a test over a comment-only warning this time.

Expose via `GET /agents/config`'s `capabilities` response as
`toolCategories: typeof TOOL_CATEGORIES` alongside the existing flat
`tools: string[]` (keep the flat list too — other consumers, like
`fetchToolAllowlist()`'s validation, only need membership testing, not
grouping).

### Agent/cron `category` field

Migration, `supabase/migrations/<ts>_agent_fleet_category.sql`:

```sql
-- fleet-self-service-authoring epic PRP 05 — free-text topic/category for
-- organizing the fleet as it grows, same field name and free-text shape
-- skills already use (skill.json's category), reused here rather than
-- inventing a second vocabulary. NULL/absent = uncategorized, filtered
-- into the same "todos"/uncategorized bucket CatalogToolbar already
-- renders for skills with no category.
alter table public.agent_fleet_config
  add column if not exists category text;
```

`cronJobSchema` (`daemon/src/scheduler/types.ts`) gains
`category: z.string().optional()` — a plain zod field, no migration needed
(crons.json is a file, not a table).

### UI wiring

- `AgentsTab.tsx` and `CronJobList.tsx` each gain a `CatalogToolbar`
  instance, wired exactly like `SkillsTab.tsx`'s: search box filters by
  name/description, one `cat` chip group filters by `category` (options
  derived from `[...new Set(items.map(i => i.category).filter(Boolean))]`,
  same pattern already proven).
- `NewAgentForm.tsx` / `AgentDetailModal.tsx` gain a `category` text input
  (with a datalist/autocomplete sourced from existing agents' categories,
  matching decision 8's "free-text, no enum" call).
- `NewCronJobModal.tsx` gains the same `category` field (on top of the
  agent-picker + Telegram-toggle fields PRP 03 already adds to this same
  file — implementer should check PRP 03's status before starting this one,
  since both touch the same component).
- Tools picker: replace the flat grid with `TOOL_CATEGORIES.map(cat => ...)`
  — a labeled section per category, each with its own mini checkbox grid,
  collapsible (start expanded; a fleet this size doesn't need them
  collapsed by default, but collapsing should be trivial to add if a real
  installation's tool count grows further). Add a plain-text search input
  above the whole picker that filters visible tools/categories by
  substring match against id — cheap, no need for anything fancier at this
  scale.
- Skills picker: same collapsible-group treatment, grouped by each skill's
  `category` (falls back to an "General"/uncategorized bucket for skills
  with none, matching `SkillsTab`'s existing `?? 'general'` convention from
  `daemon/src/deck/inventory.ts`).

## Files to create / modify

| File | Change |
|---|---|
| `daemon/src/agent/tools/index.ts` | New `TOOL_CATEGORIES` export + a test asserting full coverage against `BUSINESS_OS_TOOL_IDS` |
| `daemon/src/http/routes/agents.ts` | `GET /agents/config`'s `capabilities` gains `toolCategories` |
| `supabase/migrations/<ts>_agent_fleet_category.sql` | New `category` column on `agent_fleet_config` |
| `daemon/src/scheduler/types.ts` | `cronJobSchema` gains `category` |
| `src/app/api/settings/agents/route.ts` / `[id]/route.ts` | Thread `category` through create/update, same pattern as every other optional field |
| `src/app/api/cron/route.ts` / `[id]/route.ts` | Thread `category` through (daemon-side `cronJobSchema` already validates it once PRP 03/05 land) |
| `src/features/agents-admin/hooks/useAgentFleet.ts` | `AgentDetail`/`AgentPatch`/`AgentCreatePayload` gain `category`; `AgentCapabilities` gains `toolCategories` |
| `src/features/agents-admin/components/NewAgentForm.tsx` | Category field; grouped+searchable tools and skills pickers |
| `src/features/agents-admin/components/AgentDetailModal.tsx` | Same picker treatment for editing |
| `src/features/agents-admin/components/AgentsTab.tsx` | Add `CatalogToolbar` (search + category filter), matching `SkillsTab.tsx`'s wiring |
| `src/features/cron/hooks/useCronJobs.ts` | `CronJob`/`CronJobInput` gain `category` |
| `src/features/cron/components/NewCronJobModal.tsx` | Category field (coordinate with PRP 03's edits to this same file) |
| `src/features/cron/components/CronJobList.tsx` | Add `CatalogToolbar` |
| `src/features/capabilities/components/tabs/McpTab.tsx` | Derive the tool count instead of hardcoding it |
| `src/messages/es.json` / `en.json` | New keys: tool category labels, category field labels/placeholders, toolbar copy reused from `deck.library.*` where possible rather than duplicated |

## Verification Plan

### Automated

```bash
npm run typecheck
npm run test
npm run i18n:lint
npm run build
cd daemon && npm run typecheck && npm test
```

Add a daemon test asserting `TOOL_CATEGORIES` exactly partitions
`BUSINESS_OS_TOOL_IDS` (every id in exactly one category, no orphans, no
duplicates) — this is the test that would have caught `SHIPPED_SKILLS`
going stale (PRP 01's finding) had it existed for that list; write this one
so the same class of bug can't recur here.

### Manual (needs a reachable Supabase project + browser)

1. Open `/capabilities?tab=agents&action=new` — confirm the tools picker
   renders as labeled groups, not one flat grid, and that typing in the
   search box narrows visible tools.
2. Set a `category` on 2-3 agents and 2-3 crons via the UI, confirm the new
   `CatalogToolbar` on each tab filters correctly, matching Skills'
   existing behavior exactly.
3. Confirm `McpTab.tsx`'s displayed tool count matches
   `BUSINESS_OS_TOOL_IDS.length` live, not a stale literal.
4. Confirm an agent/cron with no `category` set still renders correctly
   (uncategorized bucket, not a crash or blank filter option).

---

## Skills-first authoring amendment (2026-08-10)

### Why this changed after completion

The completed grouped-picker work made both lists easier to scan, but it still
treated **Skills** and raw direct **tools** as equal configuration decisions.
That accurately reflected the daemon's runtime union, yet it was not an
appropriate owner experience: a Skill is the reusable, outcome-level package a
non-technical person expects to choose, while a tool id is an implementation
permission.

### Decision

Keep both grant paths in the data model and daemon. `effectiveAllowedTools`
continues to resolve the union of the agent's direct `tools[]` and the
`tools[]` supplied by each equipped Skill, then intersects it with the daemon
allowlist. Do **not** remove direct tools or infer their removal when a Skill
changes: they are still necessary for deliberate one-off capabilities and
least-privilege boundaries.

Change the authoring hierarchy instead:

1. **Skills first** — the primary label is “What this agent can do (skills),”
   with an explanation that a Skill provides both guidance and required
   capabilities.
2. **Advanced direct access** — direct grants and the broad built-in access
   toggle live in a collapsed “Advanced: extra system capabilities” section,
   explicitly described as additive access outside Skills.
3. **Safe default** — a newly created agent starts with restricted direct
   access (`tools: []`), not `tools: null`. Existing agents retain their
   stored configuration unchanged.
4. **Transparent review** — the agent detail screen separately shows equipped
   Skills, direct access, and the combined effective access.
5. **Connected Actions remain separate** — broad static access never grants a
   Connected Action; those continue to require an explicit direct or
   Skill-derived Action grant, as specified by PRP 06.

### Scope implemented

- `NewAgentForm.tsx`, `AgentDetailModal.tsx`, and `AgentReviewScreen.tsx`
  follow the skills-first hierarchy.
- `AgentDetailModal.tsx` makes the three access sources visible.
- English and Spanish copy, `docs/CAPABILITIES.md`, and `daemon/README.md`
  document the same model.
- `specs/005-topic-organization-picker-ux/` records the amended acceptance
  criteria and verification task.
