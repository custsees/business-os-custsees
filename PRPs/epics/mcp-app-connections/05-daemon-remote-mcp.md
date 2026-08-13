# PRP 05: Daemon — Remote MCP Registration, Grants, and Reflection

> **Epic:** MCP App Connections (`mcp-app-connections`)
> **Status:** ✅ Implemented (2026-08-12) — the payoff PRP. A granted agent's
> remote tools are now genuinely reachable in a live turn, an ungranted
> agent (including one with an unrestricted internal tool scope) gets
> nothing, and a mutating remote tool asks in chat or is denied outright on
> a cron turn. `npm run typecheck` / `test` clean on both app (344 tests)
> and daemon (197 tests, +11 new). See "Implementation notes" below for the
> real design questions this PRP's own ground truth left underspecified and
> how they were resolved.
> **Dependencies:** PRP 04 (an active connection with a stored MCP URL and
> per-agent grants).
> **Branch:** `feat/daemon-remote-mcp`, off `main` after 04 merges. Commit by
> phase (app-side bearer route → daemon fetch/resolve → `engine.ts`
> registration + tool qualification → Deck/skills → docs), PR to `main`.

---

## Goal

The payoff. A granted agent, in a live chat turn, calls a real action on the
customer's connected app — with **no daemon restart**, no leaked URL, and no
regression to the per-turn isolation PRP 29 established.

This is the first PRP in the epic where the feature does anything in a chat.

## Ground truth

- `daemon/src/agent/engine.ts:174-206` — the `Options` object. `mcpServers` at
  `:185` is one in-process entry today. The comment at `:180-184` records
  PRP 29's fix: the server is built **fresh per turn** so concurrent turns
  (two crons on the same trigger minute) never share a stateful `McpServer`.
  Remote entries are plain serializable config, so they cannot reintroduce
  that race — but they must still be assembled per turn, not hoisted to a
  module-level constant, because grants and active connections change
  underneath a long-lived process.
  > This is not hypothetical: a standing known bug in this installation is
  > that crons sharing a trigger minute intermittently lose MCP tool access,
  > suspected to be a shared-singleton race. Do not add a second singleton.
- `sdk.d.ts:1035` — `McpHttpServerConfig = { type: 'http'; url; headers?;
  tools?; timeout?; alwaysLoad? }`. Already in the installed SDK; no upgrade.
- `sdk.d.ts:1046` — `alwaysLoad` defaults **false**, so a remote server's
  tools are deferred behind tool search instead of being pasted into every
  prompt. With a catalog that can reach hundreds of tools this default is
  correct. **Leave it unset.** Setting it true also blocks turn startup until
  the server connects, which would make a slow third party degrade every turn.
- `daemon/src/agent/registry.ts:56-68` — `computeEffectiveAllowedTools()`.
  Custom actions extended it at `:65-67` by mapping granted ids onto
  `mcp__business-os__<id>`. This PRP does the same at a different server name.
  Note the existing rule at `:61-63`: an agent with no declared `tools` gets
  the full internal set. **Remote connections must not ride that path** —
  decision 6 requires an explicit grant even for unrestricted agents.
- `daemon/src/agent/agents-config.ts` — `fetchRemoteFleet()` calls
  `GET /api/openclaw/agents-config` with the gateway bearer and caches to
  `daemon/data/agents-fleet-cache.json`, falling back cache → legacy file →
  synthesized default. The fetch pattern to copy; **the disk cache is the part
  to deliberately not copy** (see below).
- `docs/MULTI-DEPLOYMENT.md`'s "Connected Actions isolation" — *"the daemon
  cache remains public-metadata-only."* A generated MCP URL is bearer-grade
  material and therefore may never land in `agents-fleet-cache.json` or any
  other file on the daemon's disk.
- `daemon/README.md`'s note (from `agent-blueprint-taxonomy` PRP 03) about a
  new `agent_fleet_config` column being omitted from the `.select()` list —
  the bug that shipped twice. `composio_connection_ids` is the third candidate.

## Design

### How the daemon gets the URL

**`GET /api/openclaw/composio-connections`** — bearer
`OPENCLAW_GATEWAY_TOKEN`, mirroring `agents-config`. Returns only **active**
connections, each as `{ slug, serverName, mcpUrl, allowedTools,
definitionVersion }`, decrypting the envelope server-side at request time.

Two hard rules on the daemon side:

1. **Memory only.** Never written to `agents-fleet-cache.json` or any file.
   If the app is unreachable, remote connections are simply absent for that
   turn and the agent degrades to its internal tools — the same honest
   degradation `MEMORY_ROOT` being unset already produces. A cached secret
   that outlives the app's ability to revoke it is worse than a lost turn.
2. **Short in-memory TTL** (≈60s) plus invalidation on `POST /agents/reload`,
   which PRP 04 already fires on save. `definitionVersion` is the staleness
   check: a mismatch means re-fetch, don't reuse.

> **Wire the reload signal fully.** The `autonomy-family-mode` epic found a
> `POST /agents/reload` handler that refreshed the agent registry but never
> told the cron scheduler to re-evaluate. Whatever holds this cache must be
> invalidated by that same handler, not just the agent registry.

### Registration in `engine.ts`

Build the map per turn, alongside the existing entry:

```ts
mcpServers: {
  'business-os': createBusinessOsServer(...),
  ...remoteServersForAgent(agent, connections),   // 0..n http entries
}
```

`remoteServersForAgent()` returns one `McpHttpServerConfig` per connection the
agent is **explicitly granted**, keyed by a stable server name derived from
the toolkit slug (`gmail`, `notion`). Each entry:

- `type: 'http'`, `url` and `headers` **both taken verbatim from what PRP 04
  stored** — `session.mcp.url` / `session.mcp.headers`, decrypted by the app's
  bearer route. Per the epic README's correction, this is a Sessions endpoint,
  not the older per-toolkit MCP server the epic originally assumed, and
  Composio's own `Session.mcp.headers` already carries whatever auth that
  endpoint needs. **The daemon does not construct its own `x-api-key` and does
  not need `COMPOSIO_API_KEY` in its environment at all** — only the app talks
  to Composio. Do not add the key to `daemon/.env.example`; if a real
  connection's headers turn out to need something the app isn't already
  storing, that is a PRP 04 gap to fix at the source, not a daemon-side
  workaround.
- `tools: allowedTools.map((name) => ({ name, permission_policy:
  'always_allow' }))` — defence in depth. The app already filtered
  `allowedTools` at mint time; this makes the SDK enforce the same list even
  if Composio's server advertises more.
- `timeout` — a bounded per-call ceiling so a slow third party cannot hold a
  turn open to `AGENT_TIMEOUT_MS`.
- **No `alwaysLoad`.** Deferred discovery is the correct default here.

### Confirmation for mutating actions (decision 12)

`permissionMode: 'default'` + `makeCanUseTool` currently auto-allows every tool
that is not `AskUserQuestion` (`engine.ts:198-201`). That is fine for internal
business-os tools and **not** fine for a customer's real mailbox, so this PRP
adds the one exception.

Extend `makeCanUseTool` so a tool call whose qualified name resolves to a
**mutating** remote action does not auto-allow. Two paths, decided by turn
context:

- **Interactive turn** (`source` is a user or an allowlisted channel): return
  the SDK's ask/deny path so the existing QuestionCard interception renders a
  real confirmation naming the app and the concrete effect ("Send this email
  to `x@y.com` via Gmail?"). Declining must mean **nothing happened** — not a
  retry loop, not a silent skip the agent then narrates as success.
- **Cron turn** (`actionContext.source === 'cron'`, `actor_kind: 'system'`):
  **deny, and say why.** There is no human to ask. The denial must reach the
  agent as a legible reason so it reports the truth ("I can't send mail from a
  scheduled job") instead of claiming it sent something. Per-cron opt-in is
  explicitly out of scope for this epic.

Which tools are mutating is **not recomputed here.** The app already
classified them (`src/lib/composio/mutating.ts`) and PRP 04 persisted the
result; the bearer route in this PRP carries the mutating set per connection
alongside `allowedTools`. Re-deriving the classification in the daemon would
be a second source of truth for a security-relevant boolean — exactly the
split-brain the `AutonomyLinkedKind` duplication already caused elsewhere in
this repo.

> Confirm no third path grants an ungranted tool while reading this seam: the
> `tools` policy on the server config, `effectiveAllowedTools`, and
> `canUseTool` are three independent gates and all three must agree.

### Tool naming and scoping

Extend `computeEffectiveAllowedTools()` to append, for each granted active
connection, `mcp__<serverName>__<TOOL>` for every entry in its
`allowedTools` — structurally identical to the `custom_action_ids` mapping at
`registry.ts:65-67`, and equally **additive only**: it is appended after the
daemon-wide ceiling intersection, never widened by a `tools: null` agent.

`AgentProfile` gains `effectiveComposioConnectionIds`, mirroring
`effectiveCustomActionIds`, so Deck and the app can render what an agent
actually holds.

### The `.select()` trap

`composio_connection_ids` must appear in every `.select(` against
`agent_fleet_config`. Grep them all in the same commit:
`grep -rn "agent_fleet_config" src/ daemon/src/`. Then add the assertion —
this repo already has the right home for it, `src/lib/agent-fleet-validation.
test.ts` and the daemon's own suite. A test that fails when a column is
omitted is the only thing that has ever stopped this bug recurring.

### Decision 8 — resolve `skill.mcpServers[]`

`daemon/src/agent/skills.ts:19` declares `mcpServers: z.array(z.string())
.optional()` and **nothing reads it**. Resolve it now, one of two ways:

- **Wire it**: a skill may declare connection slugs, contributing to the
  agent's granted set the way `skill.tools` already contributes to
  `resolvedToolIds`. Coherent with skills-first authoring, and free given the
  resolution logic above.
- **Delete it** from `skillManifestSchema`.

**Prefer wiring it**, since it makes "equip a skill, get its connections" work
like every other skill capability. Whichever is chosen, the field must not be
left meaning nothing a third time.

### Reflection

- `daemon/src/deck/inventory.ts` — connections appear in the fleet inventory
  alongside skills/agents/crons/actions. Note `:171` already correlates tool
  usage by qualified name (`mcp__business-os__<id>`); the same correlation
  works for remote names for free.
- `src/features/agents-admin/` — the agent editor shows granted connections
  read-only, linking to `Capabilities → MCP` to change them (grants are edited
  in one place, PRP 04's modal, not two).
- `ToolCallCard.tsx:23-24,76` already special-cases `mcp__` names; confirm a
  remote tool renders with a sensible label rather than a raw id.

## Files to create / modify

| File | Change |
|---|---|
| `src/app/api/openclaw/composio-connections/route.ts` | **create** — bearer-gated, decrypts at request time, carries the mutating set per connection |
| `daemon/src/agent/permissions.ts` (or wherever `makeCanUseTool` lives) | **modify** — decision 12's ask/deny branches |
| `daemon/src/agent/composio-connections.ts` | **create** — fetch + TTL cache, memory-only |
| `daemon/src/agent/engine.ts` | **modify** — remote entries in the per-turn map |
| `daemon/src/agent/registry.ts` | **modify** — qualification + `effectiveComposioConnectionIds` |
| `daemon/src/agent/registry-core.ts`, `agents-config.ts` | **modify** — carry the new grant field; **do not** cache URLs |
| `daemon/src/agent/skills.ts` | **modify** — decision 8 |
| `daemon/src/http/routes/agents.ts` | **modify** — reload invalidates the connection cache too |
| `daemon/src/deck/inventory.ts` | **modify** — inventory reflection |
| `DEPLOY.md`, `daemon/README.md` | **modify** — remote-connection resolution order, no-disk-cache rule; explicitly note the daemon holds no Composio credential of its own |
| `AGENTS.md` | **modify** — operator table row + extend the Connected Actions operator rule |
| tests | **modify** — grant resolution, `.select()` completeness, ungranted-agent exclusion |

## Verification plan

**Automated**

- `npm run typecheck` (app + daemon), `npm test`, `npm test -w daemon`,
  `npm run build`
- A daemon test asserts `remoteServersForAgent()` returns `[]` for an agent
  with `tools: null` and no explicit grant — decision 6's core claim
- A daemon test asserts `canUseTool` **denies** a mutating remote tool in a
  cron-context turn and **asks** in a user-context turn — decision 12, both
  branches, exercised against the real handler rather than a mock
- A test asserts every `.select(` against `agent_fleet_config` includes
  `composio_connection_ids`
- `grep -rn "mcpUrl\|mcp_url" daemon/src/` shows the URL only in the in-memory
  fetch module — never near a `writeFile`, never in a log line
- `grep -rn "mcpServers" daemon/src/` shows the field genuinely consumed (or
  gone) — decision 8, mechanically checked

**Manual / by inspection**

- A granted agent calls a real action of a connected app in a live turn, with
  no daemon restart, within one `AGENTS_CONFIG_REFRESH_MS` or immediately
  after `POST /agents/reload`
- An ungranted agent — including one with an unrestricted tool scope — cannot
  see or call it
- Disabling an action in PRP 04's modal removes it from the next turn
- Two crons on the same trigger minute both resolve their servers correctly
  (the standing concurrency bug's own reproduction, run deliberately)
- With the app stopped, a turn degrades to internal tools and logs a clear
  reason — no stale URL is reused from disk

**Cannot verify here:** a live model turn (no guaranteed API credential) and a
live Composio server. Substitute by calling `remoteServersForAgent()` and
`computeEffectiveAllowedTools()` directly and asserting the config they
build — the same substitution the multi-agent epic used for its guard logic.

## Implementation notes (2026-08-12)

**The 60s TTL's actual purpose, resolved after real back-and-forth.** This
PRP's own ground truth specifies a "short in-memory TTL (≈60s) plus
invalidation on `POST /agents/reload`" for the connections fetch — a TTL
much tighter than `AGENTS_CONFIG_REFRESH_MS` (300s default). Two coherent
designs fit that sentence: (a) engine.ts calls the TTL-cached fetch directly
every turn, independent of the registry's own refresh cadence, or (b) the
registry owns one snapshot refreshed on its usual cadence (matching
`activeActions`/`activeSkillsMap` exactly), and the 60s TTL is really just
`composio-connections.ts`'s own internal collapsing of near-simultaneous
calls. Chosen: **(b)**, because this PRP's own text is explicit that
`computeEffectiveAllowedTools()` — a registry-cadence function, called once
per refresh, never per turn — is where the qualified remote tool names get
appended, "structurally identical to the custom_action_ids mapping." Since
PRP 04 already fires `POST /agents/reload` on every save, and `reload()`
here invalidates the connections cache before refreshing, the two
mechanisms converge: every real change is reflected on the very next turn
regardless, and the TTL's practical job is just avoiding redundant fetches
if `refresh()`/`reload()` happen to fire in quick succession. `engine.ts`
still reads `registry.getComposioConnections()` fresh inside
`runTurnForAgent()` every turn — satisfying "assembled per turn" — it just
never re-fetches from the network itself; the app already has that.

**`registry.getComposioConnections()` deliberately shadows the module's own
bare `getComposioConnections()` import.** `registry.ts` imports the fetch
function from `composio-connections.ts` aliased to `fetchComposioConnections`
specifically to avoid this — matching how `custom-actions-config.ts`'s
`fetchRemoteCustomActions` is already named distinctly from
`registry.getCustomActions()`. Noted here since the naming symmetry isn't
obvious from a diff alone.

**Full grant-replace design carried over from PRP 04, not reinvented here.**
This PRP's own file table only asked for the *read* side
(`effectiveComposioConnectionIds`, `remoteServersForAgent()`); the *write*
side (full-replace agent grants on save, not append-only) was already
decided in PRP 04's own migration. Flagged here only because it's the fact
that makes `resolveEffectiveComposioConnectionIds`'s "unknown ⇒ dropped"
behavior actually matter in practice: a revoked grant really does disappear
from `directComposioConnectionIds` on the very next fetch, not just get
silently ignored forever.

**`skill.mcpServers[]` (decision 8) is resolved for file-based skills only.**
`daemon_skills` (the database-backed custom-skill table) has no equivalent
column, and `remoteSkillSchema` doesn't expose one — a real, checked scope
boundary (grepped the migrations directory before writing any code), not an
oversight. The field is genuinely read and aggregated for shipped
`skill.json` skills; a custom skill's `connections` is always `[]` today.
Extending custom skills to declare this would need its own migration + a
picker in the custom-skill editor — out of scope here, not silently
half-done.

**No `agent_not_found` check in the connections resolver**, matching PRP 04's
own choice to mirror the simpler `activate_daemon_custom_action` rather than
the bundle version. `resolveEffectiveComposioConnectionIds` only drops
unknown *connection* slugs; an agent id that no longer exists is not this
resolver's problem (grants live on the agent row itself, so a deleted agent
simply stops being enrolled at all).

**`makeCanUseTool` exported for the first time**, specifically so
`engine-remote-permission.test.ts` could exercise the real handler (per this
PRP's own verification-plan instruction: "exercised against the real
handler rather than a mock") instead of re-implementing its logic in a
test-only shim. No other behavior change from the export itself.
