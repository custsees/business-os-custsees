# EPIC: Dapta MCP Integration (`dapta-mcp-integration`)

> **Status:** ✅ Done 2026-08-15 — all six PRPs implemented and verified; see
> each PRP's own status blockquote and "Ground truth from implementation"
> section. No Dapta workspace key was ever available in this environment;
> PRP 05's own thirteen-step live acceptance run remains genuinely blocked on
> that, exactly as its own text requires for "complete" — not something
> weakened or waived around. The full browser click-through every PRP's own
> "Cannot verify here" section anticipated (both roles, both locales/themes,
> mobile width, keyboard/focus) was never run either, for the same reason
> every prior epic in this family records: no browser available in this
> environment.
> **Origin:** Follow-on to `mcp-app-connections`. The Composio-backed MCP
> catalog now works end to end through PRP 05. This epic adds Dapta as the
> first direct remote-MCP provider, removes the Composio-only assumptions from
> the reusable connection core, and makes Dapta equipment visible from Agent
> Blueprints and the Autonomy board.
> **Prerequisite:** `PRPs/epics/mcp-app-connections` PRPs 01-05. Its PRP 06
> (operational hardening) and PRP 07 (Calendar migration) remain marked **not
> started** in the repository as of 2026-08-13. This epic's PRP 05 replaces
> the unimplemented provider-specific hardening plan; do not implement both.
> Calendar migration remains unrelated and untouched.

---

## Goal

An owner connects one Dapta workspace from `Capabilities -> Integrations
(MCP)` by pasting the workspace MCP key once. Business OS verifies the key,
stores it encrypted, lets the owner choose understandable Dapta capability
packs and explicit agent grants, and mounts only those tools on the granted
agents without a daemon restart.

Dapta then becomes reusable equipment rather than an isolated integration:

- Agent Blueprints can declare that a Dapta capability pack is recommended.
- The hire/review flow shows whether that equipment is connected and granted.
- Autonomy jobs can link a specific qualified Dapta tool as evidence.
- Merely connecting Dapta never marks a Blueprint filled or a job live.

No new top-level page ships. Credentials and grants belong in Capabilities;
Blueprints and Autonomy consume that state and point back to it.

## Ground truth: what actually shipped before this epic

### The remote-MCP mechanics are reusable, but their names are not

`mcp-app-connections` PRPs 01-05 shipped these real seams:

- `public.composio_connections` stores encrypted MCP URL and header envelopes,
  enabled tools, a persisted mutation map, lifecycle state, optimistic
  `definition_version`, and activation state.
- `agent_fleet_config.composio_connection_ids text[]` is an explicit grant;
  `tools: null` never inherits external access.
- `GET /api/openclaw/composio-connections` decrypts only active connections at
  request time for the daemon.
- `daemon/src/agent/composio-connections.ts` keeps a short memory-only cache;
  no endpoint or header is written to disk.
- `daemon/src/agent/remote-mcp.ts` builds plain `McpHttpServerConfig` objects
  fresh for every turn with a bounded timeout and an SDK-layer tool allowlist.
- `makeCanUseTool()` asks through the existing QuestionCard registry for an
  interactive mutating call, denies on decline/timeout, and denies all
  mutating calls from cron turns.
- File-backed Skill manifests now consume `mcpServers[]`; database-backed
  custom Skills still cannot declare connections.

Those mechanics already match Dapta's transport. The blockers are the table,
route, registry, and type names; the Composio-only catalog/connect strategy;
and the boolean `isMutating` model.

### The current UI assumes Composio is the whole catalog

`AppCatalogGrid` calls only `GET /api/composio/toolkits`. If
`COMPOSIO_API_KEY` is absent, the entire MCP catalog becomes an unconfigured
empty state. A direct provider cannot coexist until the grid returns a
provider-neutral list and treats configuration per provider rather than for
the tab as a whole.

`ConnectAppModal` also assumes every connection redirects through hosted
OAuth. Dapta does not: the owner mints a workspace key in Dapta and pastes it
into Business OS.

### The existing risk model is only a boolean

`is_mutating_map` and `PublicToolkitTool.isMutating` split tools into read and
write. That was enough for Composio's verb heuristic, but not for Dapta:

- previews are non-mutating even when their names contain `create` or
  `update`;
- commits mutate even though a simple verb-prefix heuristic will miss them;
- `create_voice_agent` writes directly, is billable, and has no provider-side
  preview;
- sensitive reads such as call audio, conversations, meetings, and billing
  should not default on;
- `get_flow_webhook_url` returns a URL containing a per-flow API key and must
  not be mounted in chat at all in this epic.

The reusable model therefore becomes an explicit policy, not a guessed
boolean.

### External MCP connections are not yet first-class Autonomy evidence

`AutonomyLinkedKind` already accepts `tool`, so no new linked kind or migration
is necessary. However, Deck inventory and `LinkPicker` expose internal tools
and Connected Actions, not remote MCP connections/tools. The previous epic's
PRP text anticipated reflection, but the shipped `buildInventory()` explicitly
says it knows nothing about Connections. This epic closes that real code gap.

## Dapta contract verified on 2026-08-13

Official documentation:

- [Dapta MCP overview](https://docs.dapta.ai/dapta-mcp/mcp)
- [Mint an API key](https://docs.dapta.ai/dapta-mcp/setup/mint-your-api-key)
- [Connect Codex](https://docs.dapta.ai/dapta-mcp/setup/connect-codex)
- [Safety and security](https://docs.dapta.ai/dapta-mcp/safety-and-security)
- [Flow Studio workflows](https://docs.dapta.ai/dapta-mcp/skills/flow-studio)
- [Text and WhatsApp agents](https://docs.dapta.ai/dapta-mcp/skills/text-agents)

Direct read-only discovery against `https://mcp.dapta.ai/mcp` returned:

- server `Dapta`, version `3.4.6`, protocol `2025-03-26`;
- authentication documented as `x-api-key: <workspace-key>`;
- 77 tools;
- seven `preview_*` / `commit_*` pairs for voice-agent updates, text-agent
  create/update, and Flow Studio create/folder/update/execute;
- one direct `create_voice_agent` write;
- server instructions requiring `get_guidance` before multi-step work;
- `tools.listChanged`, plus prompts/resources/UI-extension capabilities;
- zero standard read-only/destructive risk annotations on the 77 tools.

Important connection-test consequence: `initialize` and `tools/list` currently
answer without workspace authentication. A successful handshake is **not** a
valid-key test. The connection flow must also invoke one cheap workspace-scoped
read (`list_agents` with `limit: 1`) and discard its body. That probe currently
returns HTTP 200 and MCP `isError: false` even for missing/invalid keys, with a
JSON `error` inside the text content. Validation must inspect the semantic tool
result, not only HTTP/MCP success.

Important drift consequence: these counts describe the live server on the
date above, not a frozen contract. The app stores a definition fingerprint and
defaults every newly discovered or unknown tool to `restricted` until a code
review classifies it.

## Fixed decisions

| # | Question | Decision |
|---|---|---|
| 1 | Route Dapta through Composio or connect it directly? | **Directly.** Dapta already exposes its own remote MCP server. Routing MCP through a second MCP broker adds custody and failure points with no OAuth benefit. |
| 2 | Generalize the shipped core or add parallel `dapta_*` tables and daemon code? | **Generalize first.** Dapta is the concrete second provider that makes the previous epic's “an abstraction would be speculative” assumption obsolete. One connection lifecycle, one grant model, one daemon resolver. |
| 3 | Where does Dapta live in the IA? | **Existing `Capabilities -> Integrations (MCP)`.** No new page. The Dapta card remains visible even when Composio is not configured. |
| 4 | Connection ownership? | **Installation-wide, one Dapta workspace connection.** The key already resolves exactly one workspace, and cron turns have no user identity. |
| 5 | Who may connect, rotate, disconnect, or grant it? | **Owner/admin in the browser only.** Agents can use a granted connection but cannot create, authorize, rotate, activate, or self-grant one. |
| 6 | Arbitrary MCP URL form? | **No.** This epic accepts only the compiled-in HTTPS endpoint `https://mcp.dapta.ai/mcp`. It is a curated provider adapter, not a generic SSRF-capable URL box. |
| 7 | Secret custody? | **Reuse the existing AES-GCM connection-secret envelope and per-installation encryption key.** The Dapta key is encrypted as a header, decrypted only by the daemon bearer route, cached in memory only, and never rendered again. |
| 8 | How are 77 tools presented? | **Curated Dapta capability packs with an advanced per-tool view.** Packs reduce setup work; the actual allowed-tool list remains explicit and server-validated. |
| 9 | Tool risk vocabulary? | **`safe_read`, `sensitive_read`, `preview`, `commit`, `direct_effect`, `restricted`.** Provider overrides are authoritative; unknown tools are `restricted`. |
| 10 | What is enabled by default? | **Guidance and non-sensitive workspace reads.** Sensitive reads and every write pack are off. `get_guidance` is always included while any Dapta pack is enabled. |
| 11 | How are writes approved? | **Every mounted remote tool passes through the SDK host-permission callback.** Reads/previews are allowed immediately with no UI; commit and direct-effect tools park on the existing interactive QuestionCard. Cron turns deny the latter. |
| 12 | What about `create_voice_agent`? | **Special direct-effect policy.** Confirmation names the agent, purpose, and language from the proposed input. Timeout/decline denies. The live acceptance run does not create a billable agent without separate owner approval. |
| 13 | What about secret-bearing or high-sensitivity reads? | **`get_flow_webhook_url` is hard-restricted and never mounted.** Call audio, conversation bodies, meetings, and billing are opt-in sensitive packs with member-exposure acknowledgement. |
| 14 | Does Business OS own Dapta's preview token workflow? | **No.** Dapta validates preview/commit tokens. Business OS independently enforces that commit tools require a human; it does not forge, cache, or persist preview tokens. |
| 15 | What does Disconnect mean? | **Remove from Business OS, not revoke at Dapta.** The UI says so plainly and links to Dapta's key controls. Rotation tests a new key before atomically replacing the encrypted header. |
| 16 | Does connecting/equipping Dapta change Autonomy status? | **Never automatically.** It may show a Blueprint as equipped/ready. A job reaches `live` only through the existing explicit status/evidence workflow, with a specific qualified Dapta tool as the `tool` link when appropriate. |
| 17 | Does Blueprint Hire connect or grant Dapta automatically? | **No.** The review screen shows missing/recommended equipment and offers an explicit Equip action only when an active Dapta connection already exists. Hiring alone creates no credential and no grant. |
| 18 | Mode availability? | **Dapta's connection card is available in business and family modes.** Only the Blueprint-equipment mapping is mode-specific. |
| 19 | Existing Composio behavior during the refactor? | **No regression allowed.** Existing connection ids remain stable; OAuth, action toggles, grants, Skill `mcpServers[]`, and qualified tool names continue to work. |
| 20 | Operational hardening ownership? | **This epic PRP 05 is provider-neutral and supersedes the old, unimplemented Composio-only PRP 06.** Calendar migration is not absorbed. |

## Target architecture

```text
Capabilities -> MCP
  provider-neutral catalog
    Composio app cards -> hosted OAuth adapter
    Dapta card         -> direct workspace-key adapter
                  |
                  v
          public.mcp_connections
      encrypted URL + headers, allowed tools,
      explicit policy map, lifecycle/version
                  |
       agent_fleet_config.mcp_connection_ids
                  |
                  v
       GET /api/openclaw/mcp-connections
                  |
                  v
    daemon memory-only connection registry
                  |
          per-turn MCP servers
                  |
       tool policy + QuestionCard gate

Blueprint equipment map ----------> connection/grant readiness
Autonomy LinkPicker --------------> qualified Dapta tool evidence
```

Provider adapters own connection mechanics. The shared core owns lifecycle,
encryption, activation, grants, daemon projection, tool policies, and safe
browser models.

## Scope and sequencing

| # | PRP | Outcome |
|---|---|---|
| 1 | [Provider-neutral connection core](01-provider-neutral-connection-core.md) | Existing Composio data and behavior move behind generic schema/types/routes/daemon contracts without changing the customer experience. |
| 2 | [Dapta direct-key connection](02-dapta-direct-key-connection.md) | Dapta appears beside Composio and can be connected, tested, rotated, or removed without exposing its key. |
| 3 | [Dapta capability packs and tool policy](03-dapta-capability-packs-and-tool-policy.md) | Live Dapta tools are grouped, risk-classified, selected, validated, and granted to agents. **Shipped 2026-08-13.** |
| 4 | [Daemon approvals and sensitive-output controls](04-daemon-approvals-and-sensitive-output-controls.md) | Granted agents can use Dapta reads/previews; commits/direct effects ask; crons and restricted tools fail closed. **Shipped 2026-08-13.** |
| 5 | [Operations and live verification](05-operations-and-live-verification.md) | Generic run log/rate limit/health/drift controls land and a real Dapta workspace smoke test proves the contract. **Automatable half shipped 2026-08-14; live acceptance run blocked on an owner-supplied Dapta key.** |
| 6 | [Autonomy and Blueprint equipment](06-autonomy-and-blueprint-equipment.md) | Blueprint readiness, hire-review equipment, Deck inventory, and explicit Dapta tool evidence reuse the connection. |

Strict order: **01 -> 02 -> 03 -> 04 -> 05 -> 06**. Each PRP consumes the
previous one's contract and must remain independently buildable.

## Implementation workflow

| PRP | Branch |
|---|---|
| 01 | `feat/mcp-provider-neutral-core` |
| 02 | `feat/dapta-mcp-connection` |
| 03 | `feat/dapta-tool-packs` |
| 04 | `feat/dapta-daemon-policy` |
| 05 | `feat/mcp-provider-operations` |
| 06 | `feat/dapta-autonomy-equipment` |

Follow the repository's normal workflow: one branch and PR per PRP, commits by
independently verifiable phase, PRP status updated in the same PR, and
`typecheck`, relevant tests, i18n lint, and build before declaring completion.

## Whole-epic acceptance criteria

- [ ] Every existing Composio row, grant, session endpoint, and Skill
      `mcpServers[]` reference survives the provider-neutral migration.
- [ ] Existing Composio connect/manage/use flows still behave exactly as they
      did before this epic.
- [ ] With `COMPOSIO_API_KEY` unset, the Dapta card still renders and works.
- [ ] An owner connects Dapta with a valid workspace key; an invalid key fails
      before anything is persisted or activated.
- [ ] The raw Dapta key never appears in a browser response, React state after
      submit, URL, log, error body, transcript, Deck response, notification,
      or committed file.
- [ ] Disconnect clears the encrypted local credential and grants but does not
      falsely claim the Dapta key was revoked.
- [ ] Unknown Dapta tools default to `restricted`; removed or changed tools
      cannot silently retain permission after catalog drift.
- [ ] `get_guidance` is available whenever any Dapta capability pack is active.
- [ ] A safe read and a preview tool run without confirmation for a granted
      agent; an ungranted agent cannot discover or call either.
- [ ] A commit tool and `create_voice_agent` trigger interactive confirmation;
      No/timeout means no call. Cron turns deny both with a legible reason.
- [ ] `get_flow_webhook_url` is absent from every agent's mounted tool list.
- [ ] Sensitive packs are off by default and require the existing member-
      exposure acknowledgement when granted to a member-visible agent.
- [ ] Remote calls are logged as metadata only, rate-limited per connection,
      health-checked without logging response bodies, and visible in Deck.
- [ ] Blueprint drawers and hire review show Dapta equipment readiness without
      changing Blueprint coverage or job status automatically.
- [ ] A Dapta tool can be selected in Autonomy's existing `tool` evidence
      flow, and a job becomes live only after the normal explicit transition.
- [ ] Both locales, both themes, mobile width, web, desktop credential entry,
      and an actual `member` session receive a browser QA pass.
- [ ] `npm run typecheck`, `npm test`, `npm test -w daemon`,
      `npm run i18n:lint`, and `npm run build` pass at the end of every PRP.

## Deliberately out of scope

- A generic “paste any MCP URL and headers” form.
- More direct MCP providers beyond Dapta.
- Dapta API-key minting or revocation from Business OS.
- Per-user Dapta workspaces or multiple Dapta workspaces per installation.
- Automated final registration of a new WhatsApp number; Dapta documents that
  final step as a Dapta-UI action.
- Persisting or replaying Dapta preview tokens.
- Rendering Dapta's advertised MCP UI extension.
- Automatically marking Autonomy jobs live from tool-call telemetry.
- Allowing cron commits or direct effects; a per-cron consent model remains a
  separate security feature.
- The old epic's Google Calendar migration.

## What cannot be verified from the current environment

- A valid Dapta workspace key is not present, so workspace authentication,
  a real read, and a preview/commit round trip require an owner-provided test
  workspace during PRP 05.
- A live Supabase project is not connected, so migrations and RLS require the
  standing per-installation verification.
- `agent-browser` is not installed in this environment, so the full visual
  click-through remains a manual acceptance item even though unit/build checks
  are available.
- `create_voice_agent` is billable and non-idempotent. Do not use it as an
  automated smoke test; its host-side denial/approval behavior is unit-tested,
  and a real creation requires separate explicit owner approval.
