# PRP 01: Provider-Neutral MCP Connection Core

> **Epic:** Dapta MCP Integration (`dapta-mcp-integration`)
> **Status:** Implemented 2026-08-13. Migration applied to and verified
> against the live installation (not just typechecked) — all 4 pre-existing
> connections and both agent grants survived the rename byte-for-byte;
> old table/column/RPC names confirmed gone. Full app + daemon test suites
> (351 + 197), typecheck, i18n lint, and build all pass. Not yet verified:
> a live chat turn actually calling a remote tool through the renamed
> daemon contract (no fresh model turn run in this environment — the
> underlying code path is identical to what mcp-app-connections PRP 05
> already proved live, just renamed).
> **Dependencies:** `mcp-app-connections` PRPs 01-05.
> **Branch:** `feat/mcp-provider-neutral-core`, off `main`.

---

## Goal

Turn the working Composio-specific connection implementation into a provider-
neutral MCP core without changing any visible Composio behavior. After this
PRP, the repository can represent a second curated provider, but Dapta is not
connectable yet.

This is a preservation migration, not a rewrite. Existing connection ids,
encrypted endpoints, agent grants, qualified tool names, OAuth routes, and
Skill `mcpServers[]` references must remain valid.

## Shipped ground truth

- `public.composio_connections` is already the authoritative lifecycle row.
- `agent_fleet_config.composio_connection_ids` is already the authoritative
  explicit grant.
- Browser catalog/connect routes under `/api/composio/**` are genuinely
  provider-specific and may keep those URLs.
- The daemon-facing route, registry cache, profile field, and remote-MCP types
  are not provider-specific in behavior; only their names are.
- Connection ids such as `gmail` are also used as remote server names and may
  be referenced by file-backed Skill `mcpServers[]`. Do not namespace or
  regenerate those ids during migration.
- `is_mutating_map` contains booleans and is consumed by the daemon approval
  index. It cannot be removed until a richer policy map has been backfilled
  and every reader has switched.
- The existing activation route already performs its provider call before the
  database RPC. Only the grant update and lifecycle flip are transactional;
  preserve that honest staged boundary.

## Target data model

Append migration `20260813000000_mcp_provider_core.sql`.

### Rename and preserve

1. Rename `public.composio_connections` to `public.mcp_connections`.
2. Rename `agent_fleet_config.composio_connection_ids` to
   `mcp_connection_ids` without rewriting array values.
3. Rename the active index/trigger/constraints where practical so future
   diagnostics use the product concept rather than the first provider's name.
4. Preserve every existing connection `id` exactly.

A coordinated app+schema deploy is acceptable for this per-installation
template, but the migration must run in one transaction and the deployment
guide must state that old app code cannot run against the renamed schema. Do
not create a long-lived duplicate table or dual source of truth merely to hide
that deployment boundary.

### Add generic fields

| Column | Contract |
|---|---|
| `provider text not null default 'composio'` | Safe provider slug; validate with the same lowercase id discipline as connection ids, not a closed enum that blocks provider 3. |
| `provider_connection_key text not null` | Provider-local identity (`gmail` for migrated Composio rows, `workspace` for Dapta). Unique with `provider`. |
| `server_name text not null` | Stable MCP server prefix. Backfill from current `id`; unique and safe for `mcp__<server>__<tool>`. |
| `provider_metadata jsonb not null default '{}'` | Opaque non-secret provider ids/state. It must never hold tokens, keys, endpoint headers, or OAuth credentials. |
| `tool_policy_map jsonb not null default '{}'` | Tool id -> explicit generic policy. Backfill current `false` to `safe_read`, current `true` to `direct_effect`. |
| `catalog_fingerprint text` | Filled by provider discovery later; null is valid for migrated rows. |
| `last_discovered_at timestamptz` | Last successful provider tool discovery. |

Keep the encrypted URL/header envelope and lifecycle/version columns unchanged.
They are already provider-neutral in shape.

The current Composio-only columns (`auth_config_id`, `connected_account_id`,
`state_token`, `state_token_expires_at`, `session_id`) may remain nullable on
the generic table in this PRP. Move their server-side interpretation behind
the Composio adapter and mark them provider-private. A normalized child table
can be considered later only if another provider needs similar state; Dapta
does not justify a risky data move by itself.

### Generic activation RPC

Create `activate_mcp_connection(...)` as the authoritative RPC. It retains:

- row lock and `definition_conflict`;
- connected-state requirement;
- nonempty explicit agent grants;
- member-exposure acknowledgement;
- full-replace grant semantics;
- endpoint-envelope, policy, allowed-tool, activation, and version update in
  one transaction.

New validation:

- every `allowed_tools` entry has exactly one policy in `tool_policy_map`;
- every policy is one of `safe_read`, `sensitive_read`, `preview`, `commit`,
  `direct_effect`, `restricted`;
- `restricted` tools cannot appear in `allowed_tools`;
- `server_name` and `provider` are not client-controlled activation fields.

The old `activate_composio_connection` function is dropped only after the
Composio action route uses the new RPC in the same migration/implementation
phase. Do not keep two writable activation paths.

## Provider and repository boundary

Create `src/lib/mcp-connections/`:

```text
types.ts                  generic safe/server connection shapes
repository.ts             mcp_connections reads/writes and activation RPC
provider.ts               provider adapter interface + registry
runtime-projection.ts     active decrypted daemon projection
```

The provider interface owns only provider-specific mechanics:

```ts
interface McpConnectionProvider {
  readonly id: string
  readonly connectStrategy: 'oauth_redirect' | 'api_key'
  listCatalogEntries(...): Promise<ProviderCatalogEntry[]>
  listTools(providerKey: string): Promise<McpDiscoveredTool[]>
  prepareEndpoint(...): Promise<PreparedMcpEndpoint>
  disconnect(...): Promise<void>
}
```

Move Composio behind
`src/lib/mcp-connections/providers/composio.ts`; it may delegate to the
existing `src/lib/composio/**` SDK helpers. Do not move or duplicate the SDK
logic just to satisfy a folder diagram.

Generic browser-safe types replace `SafeComposioConnection` and
`PublicToolkit*` where the UI is genuinely shared. Provider-specific Composio
routes may still use narrower request/response helpers internally.

## API and UI compatibility

- Add `GET /api/mcp/catalog`, initially returning only the existing curated
  Composio entries through the adapter.
- Add generic safe detail/save entrypoints under `/api/mcp/connections/**`, or
  a thin dispatcher used by the current hooks. OAuth start/callback/revoke
  remains under `/api/composio/**` because it is not generic behavior.
- Rename `useComposioCatalog` to `useMcpCatalog` and the shared connection
  types/components to provider-neutral names.
- Keep every current query parameter and Composio customer flow working.
- “Composio not configured” becomes a provider-card state, not a tab-wide
  terminal state. In this PRP there is still only one provider, so the screen
  may look the same; the data model must no longer require that outcome.

## Daemon contract migration

Rename the reusable contract end to end:

- `/api/openclaw/composio-connections` ->
  `/api/openclaw/mcp-connections`;
- `daemon/src/agent/composio-connections.ts` -> `mcp-connections.ts`;
- `RemoteComposioConnection` -> `RemoteMcpConnection`;
- `effectiveComposioConnectionIds` -> `effectiveMcpConnectionIds`;
- registry snapshot/cache methods and documentation likewise.

The generic route returns provider, connection id, server name, display name,
decrypted URL/headers, allowed tools, policy map, definition version, and a
bounded provider timeout. It never returns provider metadata that the daemon
does not need.

Preserve these runtime invariants:

- memory-only cache;
- last-known-good in memory on transient app failure, never disk;
- invalidation on `/agents/reload`;
- per-turn server config construction;
- explicit grant intersection;
- unknown/inactive connection ids silently dropped;
- no `alwaysLoad`.

`skill.mcpServers[]` continues to hold connection ids. Existing values such as
`gmail` remain valid because connection ids do not change.

## Select-trap guard

Replace the current `composio_connection_ids` completeness test with an
`mcp_connection_ids` test and update every `agent_fleet_config.select(...)`,
row mapper, seed, settings type, API response, and daemon schema in the same
commit. This exact omission has already shipped more than once in this repo;
the test is part of the feature, not cleanup.

## Files to create / modify

| Area | Files |
|---|---|
| Migration | `supabase/migrations/20260813000000_mcp_provider_core.sql` |
| Generic server core | `src/lib/mcp-connections/{types,repository,provider,runtime-projection}.ts` |
| Composio adapter | `src/lib/mcp-connections/providers/composio.ts`, existing `src/lib/composio/**` call sites |
| Browser APIs | `src/app/api/mcp/**`, existing `/api/composio/**` dispatch points |
| UI | `src/features/mcp-connections/**`, `McpTab.tsx` |
| Daemon API | `src/app/api/openclaw/mcp-connections/route.ts` |
| Daemon runtime | rename/update `composio-connections.ts`, `remote-mcp.ts`, `registry*.ts`, `engine.ts`, Skill connection resolution |
| Fleet select guard | `src/lib/agent-fleet-validation.test.ts`, every fleet selector/mapper/seed |
| Docs | `docs/CAPABILITIES.md`, `daemon/README.md`, `docs/MULTI-DEPLOYMENT.md`, `AGENTS.md` |

## Verification

Automated:

- Migration-shape test proves current Composio ids and grant arrays are not
  transformed.
- Existing Composio catalog, mutation-classification, state-token, defaults,
  session, remote-MCP, and permission tests remain green.
- New provider-registry tests reject unknown providers and duplicate server
  names.
- Activation RPC tests cover missing policy, restricted allowed tool,
  definition conflict, empty grant, and member exposure.
- Fleet completeness test fails if any selector maps the old or new grant
  field incompletely.
- `rg "RemoteComposioConnection|effectiveComposioConnectionIds|/api/openclaw/composio-connections" src daemon`
  returns no runtime references after the cutover; historical PRP prose may
  remain.
- `npm run typecheck`, `npm test`, `npm test -w daemon`,
  `npm run i18n:lint`, `npm run build`.

Manual/by inspection:

- Compare the complete Composio connect -> actions -> grant -> chat-use flow
  before and after. No copy, control, or qualified tool name changes.
- Confirm browser-safe responses contain neither encrypted envelopes nor
  provider metadata.
- Confirm no secret-bearing runtime config is written to daemon disk.

## Not in this PRP

- Dapta UI, credentials, or tools.
- Changing current Composio defaults or confirmation semantics.
- Operational run logs/health checks/rate limits.
- Autonomy or Blueprint changes.

## Cannot verify here

No live Supabase or Composio credential is available. The migration must be
tested against an installation copy with real existing Composio rows before
production rollout; successful typechecks do not prove data preservation.
