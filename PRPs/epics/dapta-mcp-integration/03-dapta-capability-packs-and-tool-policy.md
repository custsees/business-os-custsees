# PRP 03: Dapta Capability Packs and Tool Policy

> **Epic:** Dapta MCP Integration (`dapta-mcp-integration`)
> **Status:** Implemented and verified against the live installation
> 2026-08-13. See "Ground truth from implementation" below for real
> deviations from this PRP's original text.
> **Dependencies:** PRP 02.
> **Branch:** `feat/dapta-tool-packs`, off `main` after PRP 02 merges.

## Ground truth from implementation

- **The policy manifest and discovery fixture are built from a genuine live
  capture, not a guess.** `tools/list` answers `https://mcp.dapta.ai/mcp`
  without workspace authentication (this epic's own README already
  documented that), so a small discovery script connected the real
  `@modelcontextprotocol/sdk` client to the real endpoint with no key and
  captured all 77 tools' names, descriptions, and hashed input schemas —
  committed as `__fixtures__/tool-discovery-2026-08-13.json` (name + hash
  only, no descriptions, per this PRP's own "no workspace data" instruction).
  All 77 classifications in `policy.ts` were made by reading each tool's own
  live description (several of which self-document their write/read status,
  e.g. `generate_text_agent_example_questions`'s "NOT in WRITE_TOOLS
  frozenset"), not by pattern-matching names.
- **`get_workspace_company_context` is deliberately not in any of the 14
  packs.** It's a safe read, but no curated preset fits it cleanly — it's
  reachable from the Advanced tool list only. `packs.test.ts` asserts this is
  the one documented exception rather than a gap.
- **`get_text_agent_conversations` was classified `sensitive_read` (the
  `conversation-content` pack), not `safe_read` (`text-overview`).** Its
  return shape includes `last_message_*` preview fields alongside metadata —
  close enough to "conversation bodies" that the PRP's own read/sensitive
  split should apply, even though the pack table's prose only explicitly
  named a dedicated body-fetching tool that doesn't actually exist in the
  live 77.
- **The configuration route lives at
  `/api/mcp/providers/dapta/configuration`, not
  `/api/mcp/connections/dapta/configuration`** as this PRP's "Configuration
  API" section originally sketched — kept next to its PRP 02 siblings
  (`providers/dapta/connection`, `.../credential`) rather than introducing a
  second top-level Dapta route family for one endpoint.
- **`AppActionsModal` was not literally generalized into one provider-aware
  component.** A separate `DaptaConfigModal` was built instead: Dapta's UX
  (packs, six-state policy badges, a 77-tool Advanced disclosure) is
  structurally different enough from Composio's flat read/write list that a
  real merge risked regressing Composio's own working, zero-test-coverage
  UI — forbidden by this epic's own acceptance criteria. What's genuinely
  reused: the agent-grant picker layout, the optimistic-`definitionVersion`
  save-error mapping pattern, and the three-tier acknowledgement-gate
  structure `AppActionsModal` established (extended from one acknowledgement
  to three: write, direct-effect, sensitive-read).
- **No caching layer was built for live discovery.** Both the tools route
  and the configuration route call `listLiveDaptaTools()` fresh on every
  request — this PRP's own "generic run log/rate limit/health/drift
  controls" belong to PRP 05, not this one; building a cache here would have
  been scope creep with nothing yet to validate it against.
- **The route handlers themselves are not unit-tested** — this repo's
  vitest suite is deliberately scoped to pure-logic tests (see
  `agent-blueprint-hiring-flow` epic's own README on why). `policy.ts`,
  `packs.ts`, and `discovery.ts` all have full test coverage (28 + 10 tests);
  the configuration route instead has a structural grep-based test
  (`route.test.ts`) proving it recomputes policy server-side, mirroring this
  repo's existing `agent-fleet-validation.test.ts` pattern for the same kind
  of security-relevant-but-hard-to-mock assertion.

---

## Goal

Turn a connected Dapta workspace into a deliberately configured MCP
connection: understandable capability packs, explicit individual tools,
server-owned risk policies, and explicit agent grants. After this PRP the
connection is active and projectable to the daemon, but PRP 04 is where a real
agent turn uses it.

## Why the Composio boolean cannot be reused

Dapta's current 77-tool inventory has no standard risk annotations and
contains workflow semantics that names alone cannot classify safely:

- `preview_create_flow` is non-mutating despite containing `create`;
- `commit_create_flow` mutates despite not starting with a write verb;
- `create_voice_agent` writes directly, is billable, and is non-idempotent;
- `get_flow_webhook_url` returns a URL containing a per-flow API key;
- calls with audio, text-agent conversations, meetings, and billing are reads
  but expose substantially more sensitive data than `list_agents`.

The generic policy values introduced in PRP 01 are authoritative:

| Policy | Runtime meaning | Default |
|---|---|---|
| `safe_read` | Workspace metadata/analytics with no secret material | Eligible on through a default read pack |
| `sensitive_read` | Audio, conversation bodies, meetings, billing/account data | Off; explicit selection and member-exposure acknowledgement |
| `preview` | Provider guarantees no write and returns a preview token/diff | Off unless its write pack is selected; no execution confirmation |
| `commit` | Applies a provider preview token | Off; interactive confirmation every call; cron denied |
| `direct_effect` | Immediate write without provider preview | Off; stronger acknowledgement; interactive confirmation; cron denied |
| `restricted` | Secret-bearing, unclassified, removed, or prohibited | Never selectable or mounted |

Unknown tools always map to `restricted`. The generic Composio adapter keeps
its current behavior by mapping non-mutating -> `safe_read` and mutating ->
`direct_effect` until Composio adopts richer provider metadata.

## Dapta policy manifest

Create a reviewed, code-owned manifest in
`src/lib/mcp-connections/providers/dapta/policy.ts`. It is a mapping of exact
tool id to policy plus a short rationale. This is security configuration, not
catalog copy; changes require tests and review.

Required invariants:

- all seven `preview_*` tools are `preview`;
- all seven matching `commit_*` tools are `commit`;
- `create_voice_agent` is `direct_effect`;
- `get_flow_webhook_url` is `restricted`;
- record-level calls/leads/feedback, `list_calls_with_audio`, text-agent
  conversations/WhatsApp lines, detailed Flow definitions/integrations, all
  meeting tools, and `get_my_balance`/`get_my_usage`/`get_my_subscription`
  are at least `sensitive_read`;
- public template/docs/search helpers may be `safe_read`, but duplicate web
  research/generation tools stay off by default;
- every tool not named by the reviewed manifest is `restricted`.

A completeness test runs against a committed discovery fixture captured from
the live server on 2026-08-13. The fixture contains tool names and input schema
hashes only—no workspace data and no key. Live drift is handled by PRP 05.

## Capability packs

Create `packs.ts` with stable ids and exact tool lists. Packs are UI/product
presets only; activation persists the flattened `allowed_tools` and complete
policy map, so deleting or changing a pack later never silently widens an
existing connection.

Initial packs:

| Pack | Contents and default |
|---|---|
| `guidance` | `get_guidance`, Dapta docs helpers. Required automatically when any other pack is enabled. On by default. |
| `voice-overview` | Voice-agent list/detail/schema plus aggregate call-distribution/volume analytics; excludes record-level calls, leads, feedback content, and audio. On by default. |
| `voice-records` | Record-level calls, lead/qualification results, feedback content, sentiment, and variable results without audio. Off, sensitive. |
| `voice-management` | `preview_update_voice_agent`, `commit_update_voice_agent`, `create_voice_agent`. Off. |
| `text-overview` | Agent list/search/detail, aggregate message stats, and example-question generator; excludes conversation bodies and WhatsApp line inventory. On by default. |
| `text-management` | Text create/update preview+commit pairs. Off. |
| `flow-overview` | Flow list/stats/versions/input schema plus public templates and structural validation; excludes detailed definitions, configured integrations, and webhook URL. On by default. |
| `flow-management` | Flow/folder create, update, and execute preview+commit pairs. Off. |
| `conversation-content` | Text-agent conversation bodies. Off, sensitive. |
| `whatsapp-lines` | Connected WhatsApp line inventory. Off, sensitive. |
| `flow-content` | Detailed Flow definitions and configured integration inventory; never the webhook-url tool. Off, sensitive. |
| `call-audio` | Audio-bearing call reads. Off, sensitive. |
| `meetings` | Meeting/calendar/bot reads. Off, sensitive. |
| `billing` | Balance/usage/subscription. Off, sensitive. |
| `research` | Dapta web search/extract/document generation. Off; Business OS already has research tools and enabling a second path should be deliberate. |

Pack validation must prove:

- no duplicate ids;
- every referenced tool exists in the discovery fixture;
- every referenced tool has a policy;
- every commit has its corresponding preview in the same management pack;
- no restricted tool appears in any pack;
- `guidance` cannot be disabled while another Dapta tool remains selected.

## Discovery and drift fingerprint

`listTools()` normalizes each live Dapta definition to:

```ts
{
  name: string
  title: string
  description: string
  inputSchemaHash: string
  policy: McpToolPolicy
  packIds: DaptaPackId[]
}
```

Compute `catalog_fingerprint` from sorted `(name, inputSchemaHash, policy)`
tuples. Descriptions may change without forcing a security review, but a name,
schema, or local policy change does.

The tools route always reads live with a short cache. The saved policy comes
from the server-side manifest, never the browser and never Dapta's absent risk
annotations.

## Configuration API

Create provider-neutral save route or extend PRP 01's dispatcher:

`PUT /api/mcp/connections/dapta/configuration`

Body:

```ts
{
  allowedTools: string[]
  agentIds: string[]
  definitionVersion: number
  writeAcknowledged: boolean
  directEffectAcknowledged: boolean
  sensitiveReadAcknowledged: boolean
  memberExposureAcknowledged: boolean
}
```

Server sequence:

1. Require owner/admin and fetch the connected Dapta row.
2. Discover the live tools.
3. Reject any unknown/restricted tool.
4. Rebuild the complete policy map from the code-owned manifest.
5. Enforce preview/commit pair closure.
6. Add `get_guidance` if any Dapta tool is enabled.
7. Require the relevant acknowledgements from the resulting policy set.
8. Ensure at least one explicit agent grant.
9. Reuse the already encrypted fixed endpoint/header from PRP 02; Dapta does
   not mint or update a remote session on save.
10. Call `activate_mcp_connection` with optimistic `definitionVersion`.
11. Reload the daemon best-effort, with registry refresh as fallback.

Unlike Composio, this save has no provider-side create/update call. The SDK
allowlist in PRP 04 is what makes Dapta's fixed 77-tool server expose only the
selected subset.

## UI

Generalize `AppActionsModal` into a provider-aware connection configuration
modal while reusing its agent picker, search, acknowledgements, optimistic
version, and save-error handling.

Dapta layout:

1. capability packs with short outcome descriptions and counts;
2. an “Advanced tools” disclosure with search and individual toggles;
3. policy badges (`Read`, `Sensitive`, `Preview`, `Approval required`,
   `Unavailable`);
4. agent grants;
5. summary by policy, not only read/write;
6. acknowledgements shown only when the selection requires them.

Restricted tools may appear in Advanced as disabled with an explanation, but
`get_flow_webhook_url` should not reveal its secret-bearing response shape in
customer copy. Say only that the action can expose credential material and is
unavailable in chat.

The default selection is computed server-side from pack definitions for a
never-activated connection. Opening the modal does not persist or grant
anything. One explicit Save activates, matching the existing connection
behavior.

## Files to create / modify

| Area | Files |
|---|---|
| Dapta policy | `src/lib/mcp-connections/providers/dapta/{policy,packs,discovery}.ts` + tests/fixture |
| Generic types | policy enum, discovered tool, safe configuration models |
| API | Dapta tools/configuration routes or provider dispatcher |
| Activation | provider-neutral repository/RPC call sites |
| UI | provider-aware configuration modal, tool/pack components, defaults helpers |
| i18n/docs | `src/messages/{en,es}.json`, `docs/CAPABILITIES.md`, `AGENTS.md` |

## Verification

Automated:

- Policy-manifest completeness against the 2026-08-13 fixture.
- Unknown tool -> restricted.
- Exact assertions for all preview/commit pairs, direct voice create,
  sensitive groups, and webhook restriction.
- Pack tests for closure, guidance inclusion, no restricted tools, no missing
  definitions, and deterministic flattening.
- Save route ignores browser policy claims and recomputes server-side.
- Bypassed acknowledgements are rejected.
- Empty agent grant is rejected.
- Composio defaults and save behavior remain unchanged.
- `get_flow_webhook_url` never appears in persisted `allowed_tools`.
- `npm run typecheck`, `npm test`, `npm run i18n:lint`, `npm run build`.

Manual:

- A never-configured Dapta modal opens with useful safe packs selected and all
  writes/sensitive packs off.
- Pack changes and Advanced toggles remain synchronized.
- Search, keyboard navigation, focus trap, responsive layout, both locales,
  and both themes.

## Cannot verify here

The discovery fixture proves local completeness only for the recorded server
version. PRP 05 must compare it with a real authenticated workspace and test
the drift path without enabling unknown tools.
