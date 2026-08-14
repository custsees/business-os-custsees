# Business OS Daemon (the "brain")

The agent daemon that Business OS proxies to. Implements the ClaudeClaw-compatible
contract in [`../docs/AGENT-SERVER.md`](../docs/AGENT-SERVER.md): chat streaming,
the cron scheduler, the Telegram channel, voice I/O, and the agent tools that
operate the board / calendar / finances. Engine: **Claude Agent SDK**
(`@anthropic-ai/claude-agent-sdk`).

Build blueprints (one per work package) live in [`../PRPs/`](../PRPs/).

## Run locally

```bash
npm install                      # from repo root (workspace hoists daemon deps)
cp daemon/.env.example daemon/.env
#   set OPENCLAW_GATEWAY_TOKEN (same as the app) + ANTHROPIC_API_KEY
npm run dev -w daemon            # daemon on :3099
npm run dev                      # app on :3000 — point CLAUDECLAW_URL at :3099
```

The daemon authenticates every request (both directions) with
`OPENCLAW_GATEWAY_TOKEN`. Without `ANTHROPIC_API_KEY` it falls back to any local
`ant auth login` profile.

### One instance per installation (PRP 17)

Exactly **one** daemon may run per installation — an installation is identified
by its `DATA_DIR` (where cron state + the chatKey→session map live). On boot the
daemon takes a lock at `DATA_DIR/daemon.lock`; a second process on the same
`DATA_DIR` logs the holder's pid/port and exits **without** starting its
scheduler or Telegram channel. This exists because the cron scheduler and the
Telegram channel are outbound singletons: two daemons sharing one `crons.json` +
`TELEGRAM_BOT_TOKEN` would each fire the same job and deliver it twice (the PRP
17 incident). A crashed holder leaves a stale lock that the next boot reclaims
automatically (it checks the recorded pid is still alive). The HTTP port is a
second belt — `server.listen()` binds before the scheduler starts, so a process
that loses the port never fires a cron.

Different clones (multi-deployment, see `docs/MULTI-DEPLOYMENT.md`) have their
own `DATA_DIR`/token/port and coexist fine — the lock only blocks two processes
of the *same* installation. Set `DAEMON_ALLOW_MULTIPLE=1` to bypass the lock
(e.g. a second read-only instance, or tests); off by default.

## What it serves (app → daemon)

`POST /chat/stream` (SSE), `/chat`, `/newchat`, `/chat/live`, `/chat/ack`,
`/chat/answer`, `/chat/interrupt`, `GET /model|/models|/efforts`,
`POST /models/refresh`, `GET /agents`, `GET /sessions(/:id/messages)`,
`POST /tts`, `POST /synthesize`,
`GET /schedule` + `POST /schedule/:id/{run|pause|resume}`,
`GET /deck/inventory` + `POST /deck/scan` + `GET /deck/sessions/:id/transcript`
(Command Deck, `docs/COMMAND-DECK.md` — skills/agents/crons/sessions snapshot
+ transcript viewer, scoped to sessions with `cwd === AGENT_HOME` so a dev
machine's own Claude Code sessions never leak in),
`GET /usage/limits` + `POST /usage/limits/refresh` (subscription rate-limit +
cost probe, PRP 27 — see `docs/COMMAND-DECK.md`'s "Usage: cupo, not
dollars"), `GET /healthz`.

## What it calls back (daemon → app)

`/api/openclaw/event` (run bus), `/api/openclaw/action` (board, autonomy catalog, job linkage), `/api/chat/complete`
(turn persistence), `/api/calendar/agent`, `/api/finanzas`, `/api/notifications/send`.

## Layout

```
src/
  index.ts            entrypoint (http + scheduler + telegram; SIGTERM graceful)
  config.ts log.ts    env (zod) + pino
  i18n.ts             daemon-authored copy (/model, /effort, interrupt) per locale
  http/               server + SSE + routes/*
  agent/              engine (SDK query), translate (SDK→SSE contract),
                      registry + registry-core (agents.json, per-agent
                      persona/model/effort/tools), models.ts (curated model
                      catalog + DEFAULT_MODEL — dependency-free leaf, PRP 26),
                      model-discovery(-core).ts (cached live lookup against
                      Anthropic /v1/models), model-catalog.ts (merges the two —
                      a discovered id only gets appended if it's newer than the
                      newest curated one the API recognizes), skills (skill
                      bundles), delegation-context (AsyncLocalStorage chain
                      guard), turn-registry, questions, commands, system-prompt,
                      tools/* (incl. delegate_to_agent, autonomy tools, skills-admin
                      create_skill, cron-admin create_cron),
                      rate-limit-store.ts (last SDK rate_limit_event, PRP 27),
                      usage-probe(-core).ts (cached 5-min probe of the SDK's
                      experimental usage/rate-limit endpoint),
                      usage-watch(-core/-state).ts (30-min threshold check +
                      immediate reaction to a rate_limit_event — an internal
                      timer, not a scheduler cron job, see below)
  sessions/           chatKey→sdkSessionId store, agent-pin (/use), transcripts
  mc/                 mission-control client, complete, run-bus events
  scheduler/          croner + crons.json + persisted state
  channels/telegram/  grammY bot + handlers + markdown→HTML
  voice.ts media.ts   Groq STT / ElevenLabs TTS + Telegram downloads
  security*.ts        injection scan (log-only) + external-data preamble
skills/               shipped skill bundles (finance-analyst, local-events-scout, autonomy-map), committed;
                      custom skills are per-installation, database-backed (daemon_skills)
test/                 golden tests (translate, security, format, registry, skills)
```

## Tests

```bash
npm run typecheck -w daemon
npm test -w daemon        # translate + security + format + registry + skills golden tests
```

## Security layer

Ported from the reference `agent-server` in the v1 repo (`custsees/business-os`):

- **`security-preamble.ts`** — `SECURITY_PREAMBLE` (explicit rules injected into
  the system prompt) + `wrapExternal()`, which fences third-party content in the
  `<<<DATA>>>` / `<<<END_DATA>>>` markers the preamble refers to. Use it for any
  external data handed to the model (web content, API bodies, documents).
- **`security.ts`**
  - `validateInput()` — caps input at 50K chars and scans for injection
    patterns. **Non-blocking** (logs, never drops). Applied to every turn.
  - `validateUrl()` — **blocking** anti-SSRF guard: rejects `file:`/`data:`/
    `javascript:` and localhost / private / link-local addresses. Runs before
    *any* download (attached images, media), because the daemon sits on the
    compose network and can reach the app.
  - `redactSecrets()` — redacts credential-shaped strings from agent output
    before it's persisted (`/api/chat/complete`, run bus → Supabase).

The real boundary is the preamble + no destructive tools by default
(`ALLOW_CODING_TOOLS=false`); the scan is visibility, not a WAF.

## Cron jobs

`cp daemon/crons.example.json daemon/crons.json` and edit. Jobs:
`{ id, label?, schedule, prompt, silent?, enabled?, model?, effort?, timeoutMs?, agentId?, telegram? }`.
`id` is the immutable history key (`conversations.prompt === id`). Runs post to
the app's run bus with `source:'cron'` and surface in `/ops`, the Automatizaciones
thread, and the brain's Acciones room. `agentId` picks which agent (below) runs the
job; omit it to use the registry default. Editable from `/cron` (owner/admin, PRP 15):
the edit modal has an agent picker and shows that agent's skills/tools as read-only
info — skills are a property of the agent, not the cron job, so to change them edit
the agent in Settings → Agentes, not the cron.

`telegram` controls where the run's result/error is delivered (daemon-side only;
no-ops if Telegram isn't configured). Backward-compatible union (PRP 14):

- `true` → DM every id in `TELEGRAM_ALLOWED_USER_IDS` (legacy behavior).
- `false` / omitted → no Telegram delivery.
- `{ "chatId": "-100…", "threadId": 2 }` → post to a group/supergroup, optionally a
  forum topic (`message_thread_id`). `chatId` must be numeric; `threadId` optional.
- `[ "allowlist", { "chatId": "-100…" } ]` → any mix. **The explicit destination
  replaces the broadcast** — a bare `{chatId}` does NOT also DM the allowlist.

The bot must be a member of the target group with permission to post (and to post in
the topic). Editable from Settings → `/cron` (owner/admin) or `crons.json` directly.
See `daemon/src/channels/telegram/bot.ts`'s `sendTo`/`broadcastToAllowed` and
`telegramDestinations` in `daemon/src/scheduler/types.ts`.

**`usage-watch` is NOT a scheduler job** (PRP 27) — every job above runs
through `runTurn()`, an actual agent prompt, and there's no way to declare a
job that just runs deterministic code. The Telegram rate-limit alert needs
exact threshold comparison and anti-spam state across ephemeral, memory-less
cron runs — not something an LLM prompt can reliably guarantee — so it's an
internal `setInterval` (`agent/usage-watch.ts`, 30 min, same idiom as
`registry.ts`'s `AGENTS_CONFIG_REFRESH_MS`), started/stopped alongside the
scheduler and Telegram channel in `index.ts`. It broadcasts to
`TELEGRAM_ALLOWED_USER_IDS` when any rate-limit window crosses
`USAGE_ALERT_THRESHOLD` (default 80), or immediately when the SDK's own
`rate_limit_event` reports `allowed_warning`/`rejected` — one alert per
window per crossing, persisted state in `usage-watch-state.json`.

## Agent fleet (multi-agent epic PRP 01, storage moved to Supabase in PRP 13)

By default the daemon runs exactly **one** agent, built from `AGENT_NAME` +
`AGENT_MODEL` + `AGENT_EFFORT` + optional `AGENT_MD`. To declare a **fleet** of
named agents instead, create at least one row in this installation's
`agent_fleet_config` Supabase table — the Settings → Agents tab's "+ Nuevo
agente" does this for you; no file, no server access, no rebuild.

Each row: `id, name, description?, persona?, model?, effort?, is_default,
is_active, tools?, skills?, can_delegate_to?, visible_to_roles, mode?`. Exactly
one **active** row should have `is_default: true` (enforced by a partial
unique index at the DB level for "at most one"; "at least one" is enforced by
`/api/settings/agents(/:id)` refusing to unset/disable the last one).
`model`/`effort` fall back to `AGENT_MODEL`/`AGENT_EFFORT` when omitted.
`tools`/`skills`/`canDelegateTo` are scoping — see "Tool scoping, skills,
delegation" below. Deleting is always a **soft-disable** (`is_active: false`,
via `DELETE /api/settings/agents/:id`) — never a hard delete, so cron jobs,
`canDelegateTo` entries, and run-bus history referencing the id never dangle.

`mode` (`'business' | 'family' | null`, autonomy-family-mode PRP 06) scopes an
agent to one autonomy mode; `null` (the default, and what every pre-existing
row was backfilled to) means *every mode*. `GET /api/openclaw/agents-config`
filters by the installation's current `autonomy.mode` after the query, with a
guard that falls back to the unfiltered set if the filter would otherwise
exclude every agent — a misconfigured `mode` should never take the fleet down.
`/api/settings/agents(/:id)`'s explicit column lists include `mode` as of a
follow-up fix (2026-08-05, found during `agent-blueprint-taxonomy` PRP 03's
own audit — the same class of bug that PRP was about to reintroduce with
`blueprint_ids`). There is still no dedicated UI control to set it from
Settings — a picker belongs beside the `blueprint_ids` multi-select PRP 03
added, not bolted on standalone — so it remains a `mode = '...'` SQL edit
until that lands. See
`PRPs/completed/epics/autonomy-family-mode/06-fleet-mode.md`.

`blueprint_ids` (`text[]`, `agent-blueprint-taxonomy` PRP 03) is the explicit,
owner-declared link from this agent to the catalog blueprints ("Billing
Manager", "Carpool coordinator" — see `docs/AGENT-TAXONOMY.md`) it's built
from. `NULL`/empty means "not declared" — `/autonomia`'s coverage view falls
back to a fuzzy name/id suggestion instead of presenting it as fact. Editable
from Settings → Agents (a checkbox grid sourced from both catalogs, filtered
to this agent's `mode` if it has one). Not proxied through the daemon at all
— `GET /api/settings/agents` reads and writes it straight against this app's
own Supabase project, same as every other column here.

`mcp_connection_ids` (`text[]`, `mcp-app-connections` PRP 01/04, renamed from
`composio_connection_ids` by `dapta-mcp-integration` PRP 01 when the
underlying table itself was generalized to `mcp_connections`) is the explicit
per-agent grant onto `mcp_connections`, any provider — the third column of
this exact shape (nullable, no backfill, "explicit grant, never inherited
from `tools: null`"), and the third time this table has needed the "every
full-row `.select(` must carry the new column" fix
`blueprint_ids`/`mode` already needed once each. `agent-fleet-seed.ts`'s two
selects, `GET /api/openclaw/agents-config`, and `GET /api/settings/agents`
all carry it — `src/lib/agent-fleet-validation.test.ts` now greps for
`custom_action_ids` alongside `mcp_connection_ids` in those same files
specifically so a fourth column of this shape doesn't repeat the mistake
silently. Edited from **Capabilities → MCP**'s per-connection action modal,
not from Settings → Agents — the agent detail view shows it read-only with a
link there, the same "grants are edited in one place" rule Connected Actions
already follows.

### How the daemon loads it (`registry.ts`, `agents-config.ts`)

`registry.init()` (awaited once at boot, `index.ts`) resolves the fleet through
a fallback chain, each stage only reached if the one before it fails:

1. **Live fetch** — `GET /api/openclaw/agents-config` (Bearer
   `OPENCLAW_GATEWAY_TOKEN`, same as every other daemon↔app call), reading
   active rows from `agent_fleet_config`. A reachable app with **zero** active
   rows is an authoritative "nothing configured" — it does NOT fall through to
   the stages below, it just means "one default agent from env," same as
   today's zero-config story.
2. **Local cache** (`DATA_DIR/agents-fleet-cache.json`, written on every
   successful fetch) — used if the app is unreachable.
3. **Legacy `daemon/agents.json`** (`AGENTS_CONFIG` env var, default
   `./agents.json`) — the pre-PRP-13 mechanism, kept as a fallback for
   installations that haven't migrated. `cp daemon/agents.example.json
   daemon/agents.json` + write `daemon/agents/<name>.md` files still works
   exactly as before; this file is git-ignored and only ever consulted when
   both the remote fetch and the cache come up empty.
4. **Single default agent from env** — the ultimate fallback, unchanged.

Only the legacy-file stage is fail-fast (an invalid `agents.json` — duplicate
ids, zero/two `default`s, an unreadable `systemPromptFile` — exits the
process): that's the one stage a human edits by hand, so a shape error should
crash loudly, exactly as before PRP 13. The remote/cache stages degrade
instead of crashing — a live daemon shouldn't downgrade its whole fleet because
one fetch attempt failed.

After boot, `registry` refreshes on two triggers: a periodic timer
(`AGENTS_CONFIG_REFRESH_MS`, default 5 min) and an immediate `POST
/agents/reload` (Bearer-gated) that `/api/settings/agents(/:id)` calls right
after every successful create/update/disable — so a new agent reaches the
chat picker in roughly the time that request takes, not up to 5 minutes later.
A refresh that fails (unreachable or malformed data) leaves the **current**
in-memory fleet untouched and just logs — unlike the boot chain, there's
already a good state to preserve.

`GET /agents` lists the resolved fleet (`id, name, description, model, effort,
default`) — what `src/app/api/chat/agents/route.ts` proxies (role-filtered) for
the chat picker.

### Editing the fleet from the app (PRP 10, rewired in PRP 13)

`GET`/`POST`/`PATCH`/`DELETE /api/settings/agents(/:id)` (Settings → Agents
tab, owner/admin-gated) read and write `agent_fleet_config` **directly** via
the app's own service-role Supabase client — never proxied through the
daemon, so Settings stays usable even if the daemon is down, and mutations are
immediate rather than dependent on a file reaching the server. Persona text is
a real, editable column now (`persona`), not a read-only file reference.

The daemon's own `GET /agents/config` shrank to just what only daemon code
knows: the `capabilities` catalog (`tools`/`skills`/`agentIds`), the
`models`/`efforts` catalogs, and each loaded agent's resolved
`effectiveAllowedTools` — the app merges these onto its own Supabase-sourced
rows. Keeping the raw agent fields (name/persona/tools/...) out of this
response on purpose: agent_fleet_config is the single source of truth for
that data, and duplicating it here risked showing a momentarily-stale copy
right after a mutation, before a reload lands.

## Turn routing per agent (multi-agent epic, PRP 02)

Every turn (web/Telegram/cron) now resolves to a specific agent from the
registry — `runTurn`'s `agentId` param, `POST /chat/stream`'s `agentId` body
field. Unknown/absent ⇒ the registry default; nothing breaks with no
`agents.json`.

- **Session isolation**: a conversation (`chatKey`) is bound to one agent for
  its life. `sessions/store.ts`'s `SessionEntry` now carries `agentId`; if a
  chatKey's stored agent differs from the turn's agent, the daemon starts a
  **fresh** SDK session instead of resuming (logged) — no persona/toolset
  bleed from switching agents mid-conversation.
- **Per-agent model/effort**: `/model` and `/effort` are overrides **per
  agent** (`commands.ts`'s `Map<agentId, {model, effort}>`, seeded from each
  agent's own config) — changing agent A's model never touches agent B's.
  `/effort default` resets to *that agent's* declared effort, not a global env
  value.
- **Model catalog freshness (PRP 26)**: `GET /models` and `GET /agents/config`
  serve `models.ts`'s curated catalog merged with whatever
  `model-discovery.ts` last learned from Anthropic's `/v1/models` (cached 6h,
  60s backoff on failure, `POST /models/refresh` forces an immediate re-check).
  No `ANTHROPIC_API_KEY` ⇒ discovery is never attempted, and the response says
  so (`discovery.ran: false`) rather than silently shrinking the catalog — the
  curated list is always served regardless. A newly-released model can be
  picked via `/model <id>` the same day it ships (resolved against the merged
  catalog, no deploy needed); no agent ever switches models on its own — the
  UI only surfaces a hint (see `docs/CAPABILITIES.md`).
- **`/agents`** (list, marks the active one) and **`/use <id>`** (switch agent
  for this conversation) are new inline commands, available on every channel
  that reaches `tryInlineCommand` (web + Telegram). `/use` persists to
  `sessions/agent-pin.ts` (restart-safe, JSON file — same idiom as
  `scheduler/state.ts`), keyed by the chatKey **before** Telegram's
  agent-suffix compounding (next bullet) — so a web `chatSessionId` or a raw
  Telegram chat id both pin the same way.
- **Telegram**: one Telegram chat can talk to different agents. The pin above
  resolves which agent a raw chat id is currently addressing; the actual
  `chatKey` used for sessions is the **compound** `tg:<chatId>:<agentId>`, so
  each (chat, agent) pair gets its own isolated SDK session.
- **Cron**: `crons.json`'s `agentId` field picks the agent (default if unset).
- **Attribution**: run-bus events (`reportStart`/`reportEnd`/`reportError`,
  `/api/openclaw/event`) now carry `agentId` for every channel.

## Tool scoping, skills, delegation (multi-agent epic, PRP 03)

Each agent's `allowedTools` is scoped, not a single daemon-wide set:

- **`tools`** (agents.json, per agent): a bare-id allowlist (`create_task`,
  `query_finances`, `WebSearch`, …). **Absent ⇒ the full default set** (every
  business-os tool + `WebSearch`/`WebFetch`/`Read`/`TodoWrite`) — unchanged
  behavior for any agent that doesn't opt into scoping.
- **`skills`** (agent_fleet_config/agents.json, per agent): named bundles of functionality.
  Skills operate on a two-tier model (fleet-self-service-authoring epic PRP 01):
  1. **Shipped skills** (`daemon/skills/<name>/`): file-based bundles (`skill.json` + `SKILL.md`) committed to the repository.
  2. **Custom skills** (`daemon_skills` table in Supabase): per-installation skills created dynamically via app UI or agent tools, fetched over `/api/openclaw/skills-config` with local fallback caching (`skills-cache.json`).
  A skill's `tools` get UNIONED into the agent's effective set; its prompt guidance gets appended to the composed system prompt. If a custom skill shares the same identifier as a shipped skill, the database-backed skill takes precedence. `category` is optional and used for grouping in control surfaces.
- **Capabilities UI policy**: Skills are the primary, owner-friendly authoring
  control. Direct `tools` remain available under **Advanced: extra system
  capabilities** for deliberate exceptions and technical least-privilege
  boundaries. New agents start restricted and receive the capabilities their
  selected Skills provide; the broad built-in set is an explicit advanced
  choice. The agent detail view distinguishes equipped Skills, direct access,
  and the combined effective access so the UI does not imply these are
  competing or duplicate configuration systems.
- **The ceiling**: whatever `tools ∪ skills' tools` resolves to is always
  intersected with the daemon-wide allowlist (`tools/index.ts`'s
  `DAEMON_ALLOWLIST_IDS`) — an agent's declared scope can only **narrow**, it
  can never grant a tool the daemon itself doesn't expose. `Bash`/`Edit`/`Write`
  are never in that ceiling at all — `ALLOW_CODING_TOOLS` is the only lever for
  those, daemon-wide, same as before this PRP.
- **`delegate_to_agent`** (a real MCP tool, `tools/delegate.ts`) lets one agent
  hand a subtask to another and get its answer back, as an ephemeral sub-turn.
  **Always opt-in**: an agent only gets this tool if its `canDelegateTo` is
  non-empty, regardless of its `tools` scope — it's a separate axis, not
  something `tools: [...]` can grant. Guards (`agent/delegation-context.ts`,
  `AsyncLocalStorage` so concurrent turns never share state): the target must
  be listed in the caller's `canDelegateTo`; A→B→A cycles are rejected; depth
  caps at 2 hops. Delegated sub-turns report to the run bus with both `agentId`
  (the callee) and `delegatedBy` (the caller) — `src/types/openclaw.ts` accepts
  the field, but persisting/showing the delegation tree in `/ops` is follow-up
  work, not part of this (daemon-only) PRP.

Resolution happens once at registry load (`registry.ts`'s
`computeEffectiveAllowedTools`), not per-turn — `agent.effectiveAllowedTools`
is a plain `string[]`, already MCP-qualified, ready for the SDK's
`allowedTools`.

### Connected Actions

The app owns Connections and the final outbound effect. On registry load the
daemon fetches the safe active Action catalog from
`/api/openclaw/custom-actions-config`, then exposes one strict dynamic MCP tool
per Action only to Agents that have a direct grant or an active equipped Skill
grant. The catalog and the optional local cache contain only id, friendly
metadata, provider, and input schema â€” never a URL, template, credential, or
provider response.

Each dynamic tool posts its arguments, a fresh invocation id, its Agent id, and
the trusted turn context to the app's execute route. The app rechecks live
permissions and Action state before any request. Dynamic Actions are excluded
from synthesis/Recall MCP turns and cannot be used to create or receive a
Connection through chat.

### Remote MCP App Connections (`mcp-app-connections` PRP 05, generalized by `dapta-mcp-integration` PRP 01)

A structurally different shape from Connected Actions, on purpose: this
daemon does receive decrypted bearer-grade material (each active
connection's MCP `url`/`headers`, whichever provider minted it), because the
SDK connects to that URL **directly** as a remote `http` MCP server
(`daemon/src/agent/remote-mcp.ts`'s `RemoteMcpServerConfig`) — there is no
app-side execution proxy the way Connected Actions has one, so there is
nothing to proxy through.

- **The daemon holds no provider credential of its own and needs none.**
  Only the app talks to Composio/Dapta/etc (mints/updates the session or key,
  encrypts, decrypts). `GET /api/openclaw/mcp-connections` (bearer
  `OPENCLAW_GATEWAY_TOKEN`, renamed from `/composio-connections` by
  `dapta-mcp-integration` PRP 01) hands back only **active** connections,
  any provider, with their url/headers already decrypted at request time.
  Neither `COMPOSIO_API_KEY` nor a future `DAPTA_API_KEY` belongs in
  `daemon/.env.example`, and never will.
- **Memory only, never disk.** `mcp-connections.ts` (renamed from
  `composio-connections.ts`) fetches with its own ≈60s in-memory TTL and
  never calls `fs` — every other config axis this daemon caches (fleet,
  skills, actions) has a JSON fallback file for when the app is unreachable;
  connections deliberately don't, because a cached MCP url/headers pair
  would outlive the app's ability to revoke it. An unreachable app just
  means every agent degrades to its internal tools for that turn — the same
  honest degradation an unset `MEMORY_ROOT` already produces elsewhere.
- **`registry.ts` owns the current snapshot** (`activeConnections`, refreshed
  on the same cadence as skills/actions/fleet), exposed as
  `registry.getMcpConnections()`. `computeEffectiveAllowedTools()` appends
  `mcp__<serverName>__<TOOL>` for each granted connection's enabled tools —
  structurally identical to how it already handles `custom_action_ids`.
  `reload()` invalidates the connections TTL cache **before** refreshing, so
  an actions save is reflected on the very next turn, not up to 60s later —
  the exact "reload handler that refreshes one thing but forgets another"
  bug class `autonomy-family-mode` already found once with the cron
  scheduler.
- **`remoteServersForAgent()`/`remoteToolIndex()`** (`remote-mcp.ts`, pure,
  config.js-free, directly testable — `remoteToolIndex()` was
  `remoteApprovalToolIndex()`/`remoteMutatingToolIndex()` before
  dapta-mcp-integration PRP 05 broadened it: the rate limiter and run log
  (below) need every granted remote tool's metadata, not only the
  commit/direct_effect subset that needs a QuestionCard) assemble the actual
  per-turn `McpHttpServerConfig` entries and the tool-metadata lookup
  canUseTool needs — built fresh every turn in `engine.ts`, same reasoning
  as the business-os server's PRP 29 per-turn construction, even though
  these are plain data rather than a stateful `McpServer` instance.
  `remoteToolIndex()` indexes every non-restricted tool from each
  connection's `toolPolicyMap` (a `restricted` tool is never even in
  `allowedTools`, and `remoteServersForAgent()` independently drops it from
  the mounted list a second time as defence in depth, in case that ever
  stops being true) — `requiresApproval(policy)` is the one-line check that
  decides whether a given tool additionally needs the QuestionCard gate.
  Every connection also carries its own `timeoutMs` (PRP 04) — the
  registered provider's `remoteTimeoutMs` (Composio 30s, Dapta 60s for
  research/Flow operations that legitimately run longer), always capped
  below `AGENT_TIMEOUT_MS` regardless of what a provider declares.
- **Every remote tool call is rate-limited and logged before it runs**
  (`mcp-run-log.ts`, PRP 05) — not only the ones that ask a human. For
  commit/direct_effect this happens strictly AFTER the human approves (a
  declined approval consumes no provider quota, because the provider was
  never called); for everything else, immediately, since there is no human
  gate at all. `startMcpRun()` is a synchronous `POST
  /api/openclaw/mcp-connections/runs/start` from inside `canUseTool` — the
  app is the real source of truth (it counts actual rows in
  `mcp_connection_runs`, the same way `src/lib/custom-actions/execute.ts`'s
  `enforceRateLimit` already does for custom actions, never a daemon-side
  mutable counter) — and fails OPEN on any network problem: a logging outage
  must never be the reason a real tool call gets blocked, only a genuine 429
  from the app is honored as the real rate-limit decision. `finishMcpRun()`
  is fire-and-forget and always writes `status: 'unknown'` today — this
  daemon's stream translator has no handling for the SDK's `user`-role
  `tool_result` messages yet (only for the assistant's own tool_use block
  finishing, which just means "the model is done writing this call's
  input," not "the call finished"), so a genuine ok/error signal isn't
  available without adding that correlation in a future pass; logging an
  honest "unknown" beats inventing a success that wasn't observed.
- **`check_mcp_connections_health`** (`tools/mcp-health.ts`, PRP 05) is a
  zero-argument, thin-trigger tool — all the actual work (Dapta's
  `validateDaptaKey`, Composio's connected-account status check, Dapta tool-
  definition drift discovery) runs app-side, where the decrypted connection
  material and each provider's client code already live. Registered in
  `crons.example.json` as `mcp-connection-health` (daily, 6:30am, silent) —
  copy the job into your own `crons.json` to enable it; it is not
  auto-enabled for existing installations the way a schema migration would
  be.
- **Every mounted remote tool's SDK-layer policy is `always_ask`, not
  `always_allow`** (PRP 04 — this corrects the originally-shipped Composio
  implementation, whose reads ran without ever invoking the host callback
  at all). This is what makes the host's own `canUseTool` the real
  authorization decision for every remote call, not just the mutating ones:
  reads/previews/sensitive_read are auto-allowed there with no visible
  prompt, while commit/direct_effect park on a real QuestionCard — the same
  mechanism `AskUserQuestion` already drives (`questions.create()` + `emit`
  + `questions.resolve()` via `/chat/answer`), distinguished by a `purpose:
  'tool_approval' | 'agent_question'` field on the emitted event so a future
  UI change to one path can't silently weaken the other. A cron turn
  (`actionContext.source === 'cron'`) is denied outright with a legible
  reason for both commit and direct_effect — there is no human to ask, so it
  never asks. Tool risk classification is never recomputed daemon-side —
  carried through verbatim as the `toolPolicyMap` the app computed and
  persisted at activation time. `direct_effect` tools with no provider-side
  preview (e.g. Dapta's `create_voice_agent`, billable and non-idempotent)
  get a normalized field-summary in their confirmation card
  (`dapta-voice-agent-summary.ts`) — a fixed, reviewed allowlist of fields,
  never the raw tool input.
- **`skill.mcpServers[]`** (epic decision 8) is now genuinely wired for
  file-based skills (`skill.json`) — `resolveSkills()` aggregates it into
  `resolvedSkillConnectionIds` the same way it already aggregates `tools`.
  Custom (database-backed) skills can't declare it yet — `daemon_skills` has
  no equivalent column — a real, documented scope boundary, not a silent
  gap.
