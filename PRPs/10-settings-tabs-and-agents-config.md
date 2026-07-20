# PRP 10 — Settings tabs + an Agents configuration tab

> **Status: ✅ Implemented (2026-07-20).** All 8 phases landed on
> `feat/settings-tabs-agents-config`: `GET /agents/config` + `PUT /agents/:id` +
> `registry.reload()`/`update()` (daemon), the generalized `forwardToDaemon` +
> owner/admin-gated `/api/settings/agents(/:id)` proxy routes (app), the 4-tab
> `/settings` restructure (`general`/`workspace`/`integrations`/`agents`, copying
> `/ops`'s `?view=` pattern), the `AgentsTab`/`AgentCard` UI, i18n, and docs.
> Verified: `npm run typecheck` (app + daemon), `npm run build`, `npm run
> i18n:lint`, `npm test -w daemon` (31/31) all clean. Also verified live end to
> end — including through the app's session-gated routes, not just the daemon
> directly — by temporarily running the dev server with
> `BUSINESS_OS_DESKTOP_EMBED=1` (the existing Tauri desktop-auth bypass) to get a
> genuine owner-authenticated request: `GET /api/settings/agents` returned the
> full fleet + capabilities + model/effort catalogs, and a `PUT` (effort change,
> then reverted) round-tripped through the app proxy → daemon → registry
> hot-reload with no restart. The dev server was restarted without the bypass
> immediately after. Not verified: an actual browser click-through of the new
> tab UI (the `/browse` skill still can't get an authenticated session on this
> Windows machine — same DPAPI limitation hit in earlier PRPs) — recommend a
> manual pass on `/settings?view=agents` before relying on this in daily use.

## Goal

`/settings` is currently one long scrolling page (10 stacked sections). Reorganize it
into a small set of tabs, and add a new **Agents** tab where an owner/admin can view
and edit the daemon's agent fleet (model, effort, default flag, tools, skills,
delegation targets) without hand-editing `agents.json` and restarting the daemon —
today that file has **zero UI or API surface at all**, unlike cron jobs (which
already got full CRUD + hot-reload in PRP 07).

**Scope, decided with the user** (three `AskUserQuestion` rounds this PRP was written from):

1. **Edit existing agents only** — no create-new-agent or delete-agent flow in v1.
   Creating a badly-scoped agent (wrong tool grant, missing skill) is higher-risk
   than editing one that's already running; stays a file edit for now.
2. **Agent *definitions* only, not per-member access control.** Which member can
   talk to which agent (`src/lib/agent-access.ts`, a hardcoded role→agent map) is a
   related but separate concern — noted as a future phase, not bundled in here.
3. **Persona/system-prompt text stays read-only.** Shown in full (the resolved
   merge of the agent's own prompt file + every equipped skill's `SKILL.md`) for
   transparency, but editing it stays a file edit
   (`daemon/agents/<name>.md` or the skill's `SKILL.md`). A bad prompt edit can
   break an agent's behavior in ways a form field can't validate — model, effort,
   default, tools, skills, and delegation targets are all editable; persona text is
   the one field that isn't, in v1.
4. **Tab grouping is my proposal** (see below) — the user deferred this to me
   after seeing the current section inventory.

## Why this design (verified against the running code)

### Current `/settings` — one page, 10 stacked sections, no tabs

`src/app/(main)/settings/page.tsx` (632 lines) is a single client component
rendering everything inside one `max-w-3xl mx-auto` column. In order: Theme (everyone),
Language (everyone), Profile (everyone, own data), Labels (owner-only,
`{isOwner && (...)}` — full CRUD straight against Supabase from the client),
Push Notifications (mobile-PWA-only, gated by a `display-mode: standalone` +
mobile-UA check), Google Calendar (`{isAdminOrOwner && (...)}` — OAuth connect/disconnect),
Local Events (`{isAdminOrOwner && <LocalEventsCard />}`, PRP 09), Ops (an outbound
link to `/ops`, currently **ungated** even though `/ops` itself is
owner/admin-only per `src/lib/permissions.ts`'s `ROUTE_PERMISSIONS`), Canvas
Shortcuts (everyone, read-only reference). Gating uses two locals derived from
`useAuth()`: `isOwner` and `isAdminOrOwner = role === 'owner' || role === 'admin'`
(lines 45-51) — no shared hook, just local consts, same pattern this PRP reuses.

No Todoist UI exists anywhere in `src/` (confirmed by a full-repo search) — nothing
to account for in the reorg.

### `/ops` already has the exact tab pattern to copy

`src/app/(main)/ops/page.tsx` — a hand-rolled tab UI, no external tabs library:
a `TabView` union type (line 10: `'sessions' | 'cron' | 'logs'`), a local `OpsTab`
button component (lines 12-26, active/inactive Tailwind states), initial tab read
from `useSearchParams().get('view')` validated against the allowed list and
defaulting to the first tab (lines 31-32 — this is the `/ops?view=cron` deep link
`docs/CALENDAR-AND-CRONS.md` already documents), a button row, and a conditional
content render below. The whole page (and `settings/page.tsx` itself already) is
`<Suspense>`-wrapped at the default export because `useSearchParams()` requires it.
This PRP copies this pattern into `settings/page.tsx` verbatim in shape — no new
dependency, no new primitive, consistent with how this repo already solves "a page
with a few named views."

### The daemon has no agent-fleet HTTP surface beyond one thin read-only endpoint

`daemon/src/http/routes/models.ts:47-57` — `GET /agents` is the **only** agent-fleet
endpoint that exists anywhere in `daemon/src/http/routes/`. It returns 6 fields per
agent: `id, name, description, model, effort, default`. Nothing else — no `tools`,
`skills`, `canDelegateTo`, or persona text, and **no POST/PUT/PATCH/DELETE for
agents anywhere**. Contrast with `schedule.ts`, which has full CRUD
(`GET/POST /schedule`, `PUT/DELETE /schedule/:id`) backed by an in-memory
`scheduler` singleton with `.create()/.update()/.remove()` — that's the direct
precedent this PRP's daemon-side design mirrors.

`GET /agents` is consumed by `src/app/api/chat/agents/route.ts`, which proxies it
and filters the result through `allowedAgentIds(role)`
(`src/lib/agent-access.ts:17-21`, a hardcoded `{owner: 'all', admin: 'all', member:
['assistant']}` map) before returning it to the browser — this is what feeds
`useAgents()` → `AgentPicker` in chat. **This is a member-facing endpoint.** Any
richer agent detail (tools, skills, persona) must go through a *separate* daemon
endpoint and a *separate*, owner/admin-gated app route — never widen `GET /agents`
itself, or tool/skill/persona detail would leak to `member`-role users through the
existing chat picker proxy, which currently only filters by *which* agents are
visible, not *which fields* are visible.

### Agents don't hot-reload — a real gap this PRP also closes

`daemon/src/agent/registry.ts:90-94` — the whole fleet is a lazy-loaded singleton:
```ts
let state: RegistryState | undefined
function ensureLoaded(): RegistryState {
  if (!state) state = load()
  return state
}
```
`load()` is never re-invoked after the first call. Unlike `crons.json` (which
`tsx watch` picks up on any `daemon/src/**` change, and which the scheduler
explicitly hot-reloads on every mutation via `reschedule()`), an `agents.json` edit
today requires a **full daemon process restart** to take effect — I hit this
personally earlier this session (had to `touch daemon/src/index.ts` to force a
restart after hand-editing `agents.json`). A `PUT /agents/:id` that doesn't also
reload the registry in-process would ship the same broken experience PRP 07 fixed
for cron edits. Fix: add `registry.reload()` (reset the module-level `state`, then
re-run `load()`), called after every successful write.

### The raw file, not the resolved `AgentProfile`, is what a PUT handler must patch

`daemon/src/agent/registry-core.ts`'s `AgentProfile` interface (lines 37-58) is the
**resolved** shape: it has `personaFragment` (the merged, already-read text) but
**no `systemPromptFile`** — that field exists only on the raw `AgentConfigEntry`
(the zod-parsed `agents.json` entry) and is consumed once by `readPersonaFile()`
during `parseAgentsConfig()`, then discarded. If a `PUT` handler reconstructed a
raw entry from the in-memory `AgentProfile` list to rewrite `agents.json`, it would
silently drop `systemPromptFile` on every edit — corrupting `operator`'s and
`assistant`'s persona on the very next reload (their prompt text is file-referenced;
only `events-scout` has no `systemPromptFile`, relying solely on its skill's
`SKILL.md`). **Fix: the mutation path reads and patches the raw `agents.json` file
directly** (`fs.readFileSync` + `JSON.parse`, find-by-id, merge the patch's
present keys only, re-validate, write back) — never round-trips through the
resolved registry. This is a deliberate, non-obvious design choice worth a code
comment where it's implemented.

### `forwardCronMutation` is already generic — same rename opportunity as `cron-auth.ts`

`src/lib/cron-daemon-proxy.ts`'s `forwardCronMutation(path, init)` takes an
arbitrary path and forwards it to `${CLAUDECLAW_URL}${path}` with the gateway
token — nothing about its body is cron-specific despite the name (same shape as
the `isCronOwnerOrAdmin` → `isOwnerOrAdmin` generalization already done for PRP 09).
This PRP generalizes it into `src/lib/daemon-proxy.ts`'s `forwardToDaemon()`, with
`cron-daemon-proxy.ts` becoming a one-line re-export — zero call-site changes for
the existing 3 cron mutation routes, reused as-is for the 1 new agent mutation route.

### `GET /models` / `GET /efforts` already exist and are locale-aware

`daemon/src/http/routes/models.ts:31-43` — `GET /models` and `GET /efforts` already
return the full selectable catalog with localized descriptions
(`modelDescription(value, locale)` / `effortDescription(value, locale)` from
`daemon/src/agent/commands.js`). The Agents tab's model/effort dropdowns reuse
these verbatim (via the new combined `GET /agents/config` response, see below) —
no new catalog needs inventing.

## Fixed decisions

| Decision | Choice |
|---|---|
| Tab structure | `general` (Profile, Theme, Language, Push Notifications — everyone), `workspace` (Labels — owner-only inside the tab, Canvas Shortcuts — everyone), `integrations` (Google Calendar, Local Events, Ops link — all owner/admin, **tab hidden entirely** for `member`), `agents` (new — owner/admin, **tab hidden entirely** for `member`). |
| URL pattern | `?view=general\|workspace\|integrations\|agents`, default `general` — copies `/ops`'s exact `TabView` + `useSearchParams` pattern. |
| Existing deep links | `?section=labels` now selects the `workspace` tab (was: scroll-to-ref on one flat page) before scrolling/focusing Labels. `?calendarConnected=`/`?calendarError=` now selects `integrations` before showing the toast. |
| Agent editing scope | Existing agents only — no create/delete. Editable: `name`, `description`, `model`, `effort`, `default` (make-this-the-default only, see invariant below), `tools`, `skills`, `canDelegateTo`. Not editable: persona/system-prompt text (read-only display). |
| New daemon endpoints | `GET /agents/config` (rich detail + capability catalog, owner/admin-only via the app proxy) and `PUT /agents/:id` (partial patch). Existing `GET /agents` (chat picker contract) is **untouched**. |
| Mutation target | The raw `agents.json` file, read fresh and patched in place — never reconstructed from the resolved `AgentProfile` list (would drop `systemPromptFile`, see above). |
| Hot-reload | `registry.reload()` (new) clears the cached singleton and re-runs `load()`, called after every successful `PUT` — closes the "requires a manual restart" gap this PRP's author hit personally. |
| Default invariant | `PUT` only accepts `default: true` (make this agent the default, atomically clearing the previous one) — a bare `default: false` in the patch is rejected with 400. There is no direct "unset the default," only "assign it elsewhere," matching `parseAgentsConfig`'s existing fail-fast "exactly one default" invariant at load time. |
| Clear vs. leave-unchanged semantics | `tools`/`skills`/`canDelegateTo` accept `string[] \| null` in the patch: array = replace, `null` = explicitly clear (return to unscoped/no-skills/no-delegation), omitted = leave unchanged. Needed because "no `tools` key" (unrestricted, back-compat) is a meaningfully different state from "`tools: []`" (scoped to nothing) — a plain merge can't express "delete this key." |
| Auth helper reuse | `src/lib/role-auth.ts`'s `isOwnerOrAdmin()` gates the 2 new app routes — same helper PRP 09 already generalized from `cron-auth.ts`. |
| Proxy helper reuse | `src/lib/cron-daemon-proxy.ts`'s `forwardCronMutation` generalized to `src/lib/daemon-proxy.ts`'s `forwardToDaemon` (re-exported under the old name, zero cron call-site changes) — same move as the `role-auth.ts` generalization. |

## Daemon changes

### `daemon/src/http/routes/agents.ts` (new file)

Moves `GET /agents` here verbatim from `models.ts` (single source of truth for the
agent-fleet HTTP surface — `models.ts` keeps only `GET /model`, `GET /models`,
`GET /efforts`), and adds:

```ts
// GET /agents/config — rich detail for the Settings Agents tab. NOT used by the
// chat picker (that stays on the thin GET /agents above) — the app only proxies
// this through an owner/admin-gated route, never through /api/chat/agents.
route('GET', '/agents/config', (_req, res) => {
  const list = registry.list()
  const agents = list.map((a) => ({
    id: a.id, name: a.name, description: a.description,
    model: a.model, effort: a.effort, default: a.isDefault,
    tools: a.tools ?? null,               // as declared; null = unrestricted (no `tools` key)
    skills: a.skills ?? null,
    canDelegateTo: a.canDelegateTo ?? [],
    effectiveAllowedTools: a.effectiveAllowedTools, // read-only preview, post-ceiling
    persona: a.personaFragment,
  }))
  json(res, 200, {
    agents,
    capabilities: { tools: DAEMON_ALLOWLIST_IDS, skills: listSkillNames(skillsDir), agentIds: list.map((a) => a.id) },
    models: MODELS.map((m) => ({ ...m, description: modelDescription(m.value, locale) })),
    efforts: EFFORTS.map((e) => ({ ...e, description: effortDescription(e.value, locale) })),
  })
})

// PUT /agents/:id — partial patch, id immutable. See registry.update() below for
// the actual validation/persist/reload logic — this route is a thin wrapper.
route('PUT', '/agents/:id', async (req, res, params) => {
  const body = await readJson(req)
  const result = registry.update(params.id, body)
  if (!result.ok) { json(res, result.status, { error: result.error }); return }
  json(res, 200, { ok: true })
})
```

`listSkillNames(skillsDir)` is a new one-line helper in `skills.ts`
(`fs.readdirSync(skillsDir, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name)`)
— the "what skills exist to equip" catalog, same directory `resolveSkills` already reads from.

### `daemon/src/agent/registry.ts` — `reload()` + `update()`

```ts
/** Fuerza un re-load completo de agents.json — usado tras un PUT exitoso, y
 * disponible para debugging manual. A diferencia de crons.json, agents.json NO
 * se recargaba nunca sin reiniciar el proceso; ver PRP 10. */
export function reload(): void {
  state = undefined
}
```

`registry.update(id, patch)` — new method, same `MutationResult` shape PRP 07
established for `scheduler.create/update/remove`:
1. Read `fs.readFileSync(config.AGENTS_CONFIG)`, `JSON.parse` → raw `{ agents: [...] }`.
   404 if `id` isn't present in the array.
2. Merge: for each patch key that is *present* (not `undefined`), overwrite the
   matching raw entry's field. `null` for `tools`/`skills` deletes the key
   (`delete entry.tools`) rather than setting it to `null` (the file schema wants
   `string[] | absent`, never a literal `null`).
3. `default: true` in the patch → set this entry's `default = true` and
   **explicitly set every other entry's `default = false`** (or delete the key —
   either way, exactly one `true` survives). `default: false` in the patch → 400,
   don't apply (see invariant above).
4. Re-validate the **whole patched array** with `agentsFileSchema` (catches a
   corrupted default count, duplicate ids, etc. — the same fail-fast the loader
   already does).
5. Business-rule checks beyond the zod shape (zod's `tools: z.array(z.string())`
   doesn't know about the daemon's actual allowlist): every `tools` entry must be
   in `DAEMON_ALLOWLIST_IDS`; every `skills` entry must be a real directory under
   `skillsDir`; every `canDelegateTo` entry must be another id present in the
   (post-patch) array, never the agent's own id. Any violation → 400 with a
   specific message (which tool/skill/id was invalid).
6. `writeAgentsConfig(patchedArray)` — new atomic tmp-file-then-rename write
   (mirrors `scheduler/config.ts`'s `writeCronConfig`, same `{ agents: [...] }`
   wrapper shape agents.json already uses).
7. `reload()`.

## App changes

- `src/lib/daemon-proxy.ts` (new) — `forwardToDaemon(path, init)`, body moved
  verbatim from `cron-daemon-proxy.ts`.
- `src/lib/cron-daemon-proxy.ts` — becomes `export { forwardToDaemon as forwardCronMutation } from '@/lib/daemon-proxy'`.
- `src/app/api/settings/agents/route.ts` (new) — `GET`, `isOwnerOrAdmin()`-gated,
  proxies `GET /agents/config` via `forwardToDaemon`.
- `src/app/api/settings/agents/[id]/route.ts` (new) — `PUT`, `isOwnerOrAdmin()`-gated,
  proxies `PUT /agents/:id`.

## UI changes

- `src/app/(main)/settings/page.tsx` — restructured per the `/ops` pattern: a
  `SettingsTab = 'general' | 'workspace' | 'integrations' | 'agents'` union, a
  `SettingsTabButton` component (styled like `OpsTab`), tab row under the existing
  header, sections regrouped under their tab per the table above. `integrations`
  and `agents` tabs are omitted from the tab row entirely (not shown-disabled) when
  `!isAdminOrOwner`. Existing `?section=labels`/`?calendarConnected=`/`?calendarError=`
  `useEffect`s updated to also call `setTab(...)` before their existing
  scroll/toast behavior.
- `src/features/agents-admin/hooks/useAgentFleet.ts` (new) — `fetch('/api/settings/agents')`
  on mount (session-bearer pattern, same as `useLocalEventSources`/
  `useGoogleCalendarConnections`), exposes `{ loading, agents, capabilities, models,
  efforts, refresh, updateAgent(id, patch) }`.
- `src/features/agents-admin/components/AgentsTab.tsx` (new) — one card per agent
  (name, description, model/effort/default badges), click to expand an inline edit
  form (mirrors `CronJobCard`'s expand-to-edit UX from PRP 07): text inputs for
  name/description; `<select>` for model/effort (options from `capabilities`
  response, localized descriptions as `title`); a "Make default" button (disabled
  if already default, sends `{default: true}`); a tools section with an
  "Unrestricted (all tools)" toggle plus a checkbox list of `capabilities.tools`
  (checked = in the agent's `tools` array) — toggling to "Unrestricted" sends
  `{tools: null}`; a skills checkbox list from `capabilities.skills`; a
  `canDelegateTo` checkbox list from `capabilities.agentIds` (excluding self); a
  read-only "Effective tools" chip list (`effectiveAllowedTools`, post-ceiling
  preview); and a read-only, scrollable "Persona" block showing `persona` text with
  a one-line note pointing at the source file to edit it directly.

## i18n

New `settings.tabs.*` (general/workspace/integrations/agents labels) and
`settings.agents.*` namespaces in `src/messages/{en,es}.json`. Run
`npm run i18n:lint` after.

## Files to create / modify

```
# Daemon
daemon/src/http/routes/agents.ts        # new — GET /agents (moved), GET /agents/config, PUT /agents/:id
daemon/src/http/routes/models.ts        # GET /agents removed (moved to agents.ts)
daemon/src/http/server.ts               # registerAgentRoutes() wired in alongside registerModelRoutes()
daemon/src/agent/registry.ts            # + reload(), + update(id, patch): MutationResult
daemon/src/agent/registry-core.ts       # + agentPatchSchema (partial, nullable tools/skills) if patch validation lives here
daemon/src/agent/skills.ts              # + listSkillNames(skillsDir)
daemon/src/agent/agents-config.ts       # new — writeAgentsConfig() (mirrors scheduler/config.ts's writeCronConfig)

# App
src/lib/daemon-proxy.ts                 # new — forwardToDaemon()
src/lib/cron-daemon-proxy.ts            # re-export only
src/app/api/settings/agents/route.ts    # new — GET
src/app/api/settings/agents/[id]/route.ts # new — PUT
src/app/(main)/settings/page.tsx        # restructured into tabs
src/features/agents-admin/hooks/useAgentFleet.ts       # new
src/features/agents-admin/components/AgentsTab.tsx     # new
src/messages/en.json, es.json           # settings.tabs.*, settings.agents.*

# Docs
daemon/README.md                        # document GET /agents/config + PUT /agents/:id
docs/  — consider a short "Agents" section wherever agent-fleet config is documented today (check daemon/README.md's existing agents.json section first; extend rather than duplicate)
PRPs/README.md                          # add PRP 10 row
```

## Acceptance criteria

- `/settings` renders 4 tabs for owner/admin, 2 (`general`, `workspace`) for
  `member`; `?view=agents` deep-links directly to the Agents tab.
- `?section=labels` still lands on Labels (now via `workspace` tab + scroll);
  `?calendarConnected=`/`?calendarError=` still show their toast (now via
  `integrations` tab).
- Agents tab lists all agents from the live fleet; editing model/effort/tools/
  skills/`canDelegateTo` and saving takes effect on the **next chat turn with no
  daemon restart** — proves `registry.reload()` actually works, closing the gap
  this PRP's Why section documents hitting personally.
- Setting a non-default agent's `default` to `true` flips the fleet's default
  atomically — `GET /agents` (the chat-picker endpoint) reflects exactly one
  `default: true` afterward.
- Sending `{tools: null}` returns an agent to unrestricted (full daemon-ceiling)
  access; sending `{tools: []}` scopes it to nothing but built-ins it already had
  outside `tools` — i.e., the two are verifiably different states, not both "no tools."
- A patch with an unknown tool id, a nonexistent skill name, or a `canDelegateTo`
  entry that doesn't match any agent id is rejected with 400 and a specific error,
  agents.json is untouched (no partial write).
- Editing any field on `operator` or `assistant` (both `systemPromptFile`-based)
  leaves their persona text intact after `reload()` — proves the raw-file-patch
  approach didn't drop `systemPromptFile`.
- `member`-role requests to `GET /api/settings/agents` or the `PUT` route get 403;
  `/api/chat/agents`'s existing response shape and role-filtering are provably
  unchanged (regression check — the whole point of the new/old endpoint split).
- `npm run typecheck` (app + daemon), `npm run build`, `npm run i18n:lint`, and
  `npm test -w daemon` all clean.

## Verification

```bash
# Daemon
curl -H "Authorization: Bearer $TOKEN" http://localhost:3099/agents/config
curl -X PUT -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"effort":"low"}' http://localhost:3099/agents/events-scout
curl -H "Authorization: Bearer $TOKEN" http://localhost:3099/agents   # unchanged shape, still 6 fields

# Confirm hot-reload without restart
curl -H "Authorization: Bearer $TOKEN" http://localhost:3099/agents/config | grep '"effort":"low"'

# App (owner/admin session required for these two)
curl -H "Authorization: Bearer $SESSION" /api/settings/agents
curl -X PUT -H "Authorization: Bearer $SESSION" -d '{"default":true}' /api/settings/agents/assistant
```

Manual: visit `/settings?view=agents` as owner, edit `events-scout`'s tools, save,
then open `/chat`, switch to `events-scout` via the picker, and confirm its
behavior reflects the new tool scope in that same session (no restart).

## Future phase (explicitly out of scope here)

- **Create/delete agents from the UI.** v1 is edit-only; a create flow needs its
  own validation story (skill file existence, persona file bootstrap, id
  collision) worth a dedicated PRP.
- **Per-member agent access UI** — `src/lib/agent-access.ts`'s hardcoded
  role→agent map becomes a real Supabase-backed, UI-editable mapping. Explicitly
  deferred by the user in this PRP's scoping questions.
- **Inline persona/system-prompt editing** — the user chose read-only for v1;
  revisit if hand-editing `daemon/agents/*.md` proves too much friction in practice.

## Upstream contribution note

Branch off `main` → commit per phase (daemon route/registry changes → app proxy
routes → Settings tabs restructure → Agents tab UI → docs) → push → PR against
`custsees/business-os-custsees`, same flow as PRPs 07-09. The `GET /agents` chat-picker
contract is explicitly unchanged, so this ships with zero risk to existing chat/member
flows in any installation that pulls it.
