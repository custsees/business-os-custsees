# Runtime Contract: Dynamic Actions and Grants

**Feature**: `006-connection-action-builder`

## Public Action definition

The daemon may know only:

```text
PublicActionDefinition
  id: string
  name: string
  description: string
  provider: string
  inputParams: PublicActionInputParam[]
```

It must never receive method, endpoint host/path/query, ciphertext, IV, tag, key version, request/query templates, samples containing customer data, or provider response history.

## Load and refresh order

```text
1. GET app public Action catalog
2. GET app active custom Skills
3. GET app active fleet rows + direct customActionIds
4. Resolve each agent's static tools, Skill prompts, Skill tool ids, direct Actions
5. Publish one coherent registry state
6. Ask scheduler to re-evaluate current mode after registry reload (existing behavior)
```

- A refresh publishes all-or-nothing coherent state; it does not expose a half-resolved catalog.
- Public Action fetch failure retains current in-memory catalog on warm refresh.
- Cold boot may read a public-only Action cache.
- Skills/fleet referencing an id absent from the active catalog retain drift for management but do not create a runtime tool.
- Cached schemas are discovery-only. Execution always calls the app, which validates the current definition and actor; unavailable or incompatible current state permits zero external effects.

## Registry representation

Each resolved Agent must keep these axes distinct:

```text
declaredStaticToolIds?: string[]       // undefined = all current static built-ins
resolvedSkillToolIds: string[]         // raw ids from equipped active Skills
directCustomActionIds: string[]        // from agent_fleet_config.custom_action_ids
effectiveStaticToolIds: string[]
effectiveCustomActionIds: string[]
effectiveAllowedTools: string[]        // fully qualified SDK/MCP names
```

`resolvedSkillToolIds` is required even when `declaredStaticToolIds` is undefined; this fixes the current assumption that unrestricted static access makes Skill tool union redundant.

## Grant truth table

| Static `tools` | Direct Action id | Equipped active Skill contains id | Action active | Runtime Action visible |
|---|---:|---:|---:|---:|
| null/omitted | no | no | yes | no |
| null/omitted | yes | no | yes | yes |
| null/omitted | no | yes | yes | yes |
| restricted | no | yes | yes | yes |
| restricted | yes | no | yes | yes |
| any | yes | yes | yes | yes, once |
| any | yes/no | yes/no | no | no; management drift only |
| any | no | Skill inactive/unequipped | yes | no |
| any | references missing id | references missing id | absent | no; management drift only |

Delegation remains an independent opt-in axis and is not affected.

## Tool qualification

- Static Business OS ids qualify to `mcp__business-os__<id>` from the static set.
- Active custom Action ids qualify to the same server namespace only when present in the current public catalog.
- SDK built-ins remain unqualified.
- Reserved-id validation prevents a custom Action from shadowing any static, SDK, delegation, question, or existing dynamic id.
- Static `TOOL_CATEGORIES` continues to exactly partition static Business OS ids; connected Actions appear in a separate dynamic category.

## Per-turn MCP server

The current `createBusinessOsServer()` factory becomes conceptually:

```text
createBusinessOsServer({
  agentId,
  source: 'agent' | 'cron',
  actor:
    | { kind: 'user', userId: string }
    | { kind: 'channel', channel: 'telegram' }
    | { kind: 'system', reason: 'cron' },
  actionDefinitions: PublicActionDefinition[] // already filtered to effective grants
})
```

For each effective definition, create one tool:

- Tool id = immutable Action id.
- Tool description = safe Action description plus provider/send-only limitation where useful.
- Input schema = strict object generated from declared input parameters; unknown keys rejected.
- Handler = create a new invocation id, call the app execute route with `actionId`, validated args, current `agentId`, explicit source, and the preserved actor context.
- Result = bounded redacted text marked as external/untrusted.

The factory is called once per turn. No dynamic tool object or MCP server is shared between concurrent turns.

## Turn source

| Origin | Runtime source | Actor | Connected Actions |
|---|---|---|---|
| Web chat | `agent` | Authenticated app user id | Current effective grants |
| Telegram text/voice/photo/document | `agent` | `{kind:'channel', channel:'telegram'}` after current allowlist check | Current effective grants |
| Delegated sub-turn | `agent` | Preserve originating user or channel actor | Current effective grants |
| Ephemeral synthesis / Deck Recall | `agent` | Request actor | **Empty catalog; no Action tools** |
| Scheduler job | `cron` | `{kind:'system', reason:'cron'}` | Current effective grants |

The app chat proxy introduces the authenticated user id through its trusted daemon request; browser-supplied actor or role values are ignored. Telegram creates its channel actor only after `TELEGRAM_ALLOWED_USER_IDS` authorization; there is no invented Supabase identity mapping, and raw Telegram identifiers are not written to Action run metadata. `scheduler/run-job.ts` must pass `cron` and its system actor explicitly. Delegation must preserve the origin actor. No path infers source or actor from `chatKey`, prompt, or transcript.

## App-side final authorization algorithm

For every execute request:

1. Authenticate bearer token.
2. Load Action by id and require active, non-revoked, decryptable current definition.
3. Load Agent by id and require active.
4. Validate actor shape against source: user or allowlisted Telegram channel for interactive Agent turns, system/cron for scheduler turns.
5. For a user actor, load the current profile role and require current access to the selected Agent through the repository's existing agent-access rules. For a Telegram channel actor, require the trusted daemon/channel path and continue to enforce the current Agent and Action grants app-side. Never trust a submitted role or pretend Telegram has a Supabase identity mapping.
6. Compute direct grant from current `custom_action_ids`.
7. Load current equipped Skill ids and active Skill rows; compute Skill grant from `tools`.
8. Require direct OR Skill grant.
9. Validate strict args against the current Action schema, even when the daemon advertised a cached older schema.
10. Claim invocation/rate window with source and actor metadata.
11. Decrypt/render/fetch/finalize.

The daemon's visibility decision is a user-experience optimization and first guard; this app algorithm is the effect security boundary.

## Member runtime semantics

- Existing chat routing resolves an allowed Agent before the daemon turn, and the execute route repeats current user/Agent access immediately before an external effect.
- Member cannot call management endpoints or see Connection metadata.
- If that permitted Agent has an effective Action grant, member intent may cause it to run.
- Removing the member's role or Agent visibility before invocation denies the effect even if the turn began earlier.
- Activation requires a separate acknowledgement when any selected Agent is member-visible.
- If visibility changes to include member after review, the Action is disabled or the acknowledgement becomes stale until reviewed again.

## Reload contract

Every successful definition/grant/Skill mutation signals `POST /agents/reload`.

- Reload success: next turn uses new coherent registry state.
- Reload failure: mutation remains authoritative in Supabase; response returns `reloadPending=true` and UI does not claim next-turn availability.
- Periodic refresh remains the recovery path.
- App execute route enforces new disable/revoke/grant removal immediately even when daemon still advertises a stale tool.
- Contract tests cover activation, disable, revoke, execution-affecting definition edits, direct Agent grants, and Skill grants individually; a generic reload test is insufficient.

## Offline behavior

| Condition | Expected behavior |
|---|---|
| App unreachable during warm daemon refresh | Retain current public catalog/registry; log safe warning. |
| App unreachable during Action invocation | Tool returns safe unavailable error; no local execution. |
| Public cache exists on cold boot | Schema may be shown to the model only if resolved grants also load safely; execution still fails closed. |
| Cached input schema differs from current app definition | App rejects incompatible/undeclared args safely; no network effect. |
| Daemon unreachable during management edit | Supabase mutation may complete; UI reports reload/cron-pause pending. |
| Daemon unreachable during direct on-demand activation | DB activation may complete with partial result; Action execution unavailable until daemon recovers. |
| Encryption key missing/lost | Public inventory readable; test/activate/execute/replace blocked as applicable. |

## Deck inventory extension

```text
DeckCustomActionInfo
  id: string
  name: string
  provider: string
  active: boolean
  directAgentIds: string[]
  skillIds: string[]
  effectiveAgentIds: string[]
  generatedSkillId?: string
  generatedCronId?: string
  invocationCount: number
  lastUsedAt: string | null
  lastUseOk: boolean | null
```

- Inventory combines current public config/grants with transcript tool-name counts and safe app metadata.
- It contains no endpoint host if product review decides even host is unnecessary in Deck; it always excludes the full endpoint, args, payloads, and responses.
- Agent graph nodes link direct Agent→Action and Skill→Action. An Action node deep-links to `/capabilities?tab=integrations&action=<id>`.

## Dynamic capabilities response

`GET /agents/config` retains static `capabilities.tools` and `toolCategories` and adds:

```json
{
  "actions": [
    {
      "id": "send_leadership_update",
      "name": "Send leadership update",
      "description": "Send one formatted summary.",
      "provider": "slack"
    }
  ],
  "actionCategory": {
    "id": "connected-actions",
    "tools": ["send_leadership_update"]
  }
}
```

The internal count shown in MCP copy is derived from static tools plus currently active Actions and is never hardcoded.

## Required daemon tests

- Public Action parser accepts only the safe schema and drops malformed entries.
- Cache file serialization has no key matching endpoint/url/ciphertext/iv/tag/secret/template/sample.
- Load order resolves Skill Action references on the same reload.
- Full grant truth table above.
- `tools` omitted gives all static tools and zero ungranted Actions.
- Direct and Skill grants deduplicate.
- Disabled/revoked/missing Actions disappear next turn.
- One tool per Action has the right strict parameter schema and app execute payload.
- Concurrent turns receive distinct MCP server instances.
- Cron source and system actor are reported truthfully by `scheduler/run-job.ts`.
- Telegram turns create a channel actor only after the current daemon allowlist check.
- Delegated turns preserve the authenticated originating user or channel actor.
- A user who loses current role/Agent access before invocation is denied app-side.
- Ephemeral synthesis and Deck Recall discover and invoke zero connected Actions even when their selected Agent has grants.
- Offline app never triggers a local effect.
- A cached stale schema never bypasses validation against the current app definition.
- Deck inventory and transcript usage contain safe Action metadata only.
