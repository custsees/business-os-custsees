# PRP 04: Daemon Approvals and Sensitive-Output Controls

> **Epic:** Dapta MCP Integration (`dapta-mcp-integration`)
> **Status:** Not started.
> **Dependencies:** PRP 03.
> **Branch:** `feat/dapta-daemon-policy`, off `main` after PRP 03 merges.

---

## Goal

Make configured Dapta tools genuinely usable in an agent turn while enforcing
the policy saved by PRP 03 at three independent layers: explicit connection
grant, SDK tool policy, and host-side approval/denial. No daemon restart and
no secret-bearing tool output.

## Runtime projection

`GET /api/openclaw/mcp-connections` already returns active generic
connections after PRP 01. Ensure its Dapta projection includes only:

```ts
{
  id: 'dapta'
  provider: 'dapta'
  serverName: 'dapta'
  displayName: 'Dapta'
  mcpUrl: 'https://mcp.dapta.ai/mcp'
  mcpHeaders: { 'x-api-key': '<decrypted in this response only>' }
  allowedTools: string[]
  toolPolicyMap: Record<string, McpToolPolicy>
  definitionVersion: number
  timeoutMs: number
}
```

Validate with Zod on the daemon. A malformed row is skipped alone; it never
removes other providers or crashes the registry. URL and headers remain in the
existing memory-only cache and are invalidated by `/agents/reload`.

Use a provider-configured bounded timeout. Start Dapta at 60 seconds rather
than inheriting Composio's fixed 30 seconds because research/document and Flow
operations may legitimately take longer. Cap all provider values below the
turn timeout and test the bound. No provider can set `alwaysLoad`.

## SDK tool policies

Update `remoteServersForAgent()` so each selected tool gets a policy based on
the persisted generic map:

| Generic policy | SDK policy | Host behavior |
|---|---|---|
| `safe_read` | `always_ask` | callback allows immediately; no QuestionCard |
| `sensitive_read` | `always_ask` | callback allows immediately because selection/grant acknowledgement already happened |
| `preview` | `always_ask` | callback allows immediately; no side effect and no QuestionCard |
| `commit` | `always_ask` | interactive QuestionCard or cron deny |
| `direct_effect` | `always_ask` | interactive QuestionCard or cron deny |
| `restricted`/unknown | not mounted | deny by absence |

Every mounted remote tool uses `always_ask` deliberately so the SDK must invoke
the host callback before the provider call. “Ask” at this layer does not mean
show UI: reads and previews receive an immediate `allow`. This is what makes
PRP 05's per-call rate limit and lifecycle logging enforceable without adding
an MCP proxy. It also corrects the shipped Composio implementation's
`always_allow` for every tool; its reads still run without visible prompts and
its writes keep the existing QuestionCard behavior.

The host callback still returns the SDK's real `allow`/`deny` result. It does
not attempt to return a nonexistent `ask` result.

## Generalize the existing approval index

Rename `RemoteMutatingTool`/`remoteMutatingToolIndex` to an approval-oriented
model:

```ts
interface RemoteApprovalTool {
  connectionId: string
  provider: string
  serverName: string
  displayName: string
  toolName: string
  policy: 'commit' | 'direct_effect'
}
```

`makeCanUseTool()` behavior:

1. Internal `AskUserQuestion` behavior remains unchanged.
2. Tool absent from approval index -> allow (it has already passed the SDK
   allowlist and policy mapping).
3. Cron/system turn -> deny with provider/app/action and a no-human reason.
4. Interactive commit/direct effect -> create QuestionCard, park through the
   existing registry, and allow only an exact localized Yes.
5. No, timeout, disconnect/abort -> deny. Never auto-allow a remote approval
   on timeout.

Keep approval questions separate from arbitrary model-authored questions in
code even if both use the same rendered component and `/chat/answer` route.
Tests must be able to distinguish `purpose: 'tool_approval'` from
`purpose: 'agent_question'` so a future UI change cannot accidentally weaken
one while editing the other.

## Dapta workflow behavior

### Guidance

The Dapta server instructions say to call `get_guidance` before multi-step
tasks. Because PRP 03 always equips it with any Dapta pack:

- preserve server instructions when registering the remote server;
- add a small system-prompt rule: for Dapta multi-step/write work, follow the
  connected server's guidance and never skip its preview/commit order;
- do not copy Dapta's workflow prose into this repo—the live server owns it.

### Preview and commit

Preview tools run without host approval and return Dapta's own preview token
and change summary to the model. The agent must present that preview in chat
before attempting the commit. The subsequent commit triggers Business OS's
independent QuestionCard.

Business OS does not persist or manufacture preview tokens. Dapta remains
responsible for token integrity and match. Host confirmation is an additional
human gate, not a replacement for the provider workflow.

Approval copy names Dapta and the concrete operation. It may summarize safe
input fields, but it must never render preview tokens, API keys, webhook URLs,
full prompts, transcripts, or arbitrary nested tool input.

### Direct voice-agent create

`create_voice_agent` has no provider preview and is billable/non-idempotent.
Its QuestionCard may include only these normalized fields when present:

- `agent_name`;
- purpose label/code;
- `voice_language`.

It also says that the action creates a real Dapta agent and retries can create
duplicates. On approval, pass the original input unchanged. On decline or
timeout, deny before the call.

## Sensitive and secret-bearing tools

The daemon cannot redact a direct remote MCP response before the model sees
it without becoming an MCP proxy. This epic deliberately does not add a proxy.
Safety therefore happens at mount time:

- `restricted` tools are absent from `tools` and effective allowed names;
- `get_flow_webhook_url` is asserted absent by app and daemon tests;
- sensitive reads exist only when the owner explicitly selected their pack
  and acknowledged any member-visible grant;
- endpoint headers are never included in tool-call cards, tool results,
  transcript metadata, errors, or structured logs;
- logs may record qualified tool name and lifecycle metadata only, never input
  or output (the durable run log lands in PRP 05).

If Dapta later adds another tool returning credentials, the unknown-tool rule
keeps it restricted until the policy manifest is reviewed.

## Qualified names and grants

For Dapta, tool names are `mcp__dapta__<tool>`. Add them to an agent's
effective tool ceiling only when:

- the Dapta row is connected and active;
- the agent's `mcp_connection_ids` contains `dapta` directly or through a
  file-backed Skill `mcpServers[]` reference;
- the bare tool is in `allowed_tools`;
- its policy is not restricted/unknown.

An unrestricted internal `tools: null` agent still gets no Dapta access
without the connection grant. Delegated turns resolve the target agent's own
grant and tool set, not the caller's.

## Files to create / modify

| Area | Files |
|---|---|
| Runtime config | `daemon/src/agent/mcp-connections.ts`, `remote-mcp.ts`, registry/profile types |
| Engine policy | `daemon/src/agent/engine.ts`, questions registry/event types/i18n |
| System guidance | `daemon/src/agent/system-prompt.ts` or provider-fragment helper |
| App projection | `src/app/api/openclaw/mcp-connections/route.ts` |
| Chat UI | QuestionCard copy/purpose typing only if required; reuse current component |
| Tests/docs | daemon remote config/permission/delegation tests, `daemon/README.md`, `docs/AGENT-SERVER.md`, `AGENTS.md` |

## Verification

Automated:

- Remote config maps every mounted tool to `always_ask`, host-auto-allows
  reads/previews without UI, parks commits/direct effects, and omits
  restricted/unknown tools.
- `get_flow_webhook_url` is absent even if malicious persisted data attempts
  to place it in `allowed_tools`.
- Ungranted and inactive agents receive no Dapta server/effective tools.
- File Skill grants work; database Skill limitations remain documented.
- Real `makeCanUseTool` tests: read allow, preview allow, interactive commit
  yes/no/timeout, direct create yes/no/timeout, cron deny, abort deny.
- Approval rendering test proves secrets/tokens/large nested input are not
  included in the QuestionCard.
- Delegation test proves grants do not flow from delegator to target.
- Existing Composio permission tests are migrated, not deleted.
- Concurrent turns get independent plain remote configs.
- `npm run typecheck`, `npm test -w daemon`, `npm test`,
  `npm run i18n:lint`, `npm run build`.

Live acceptance, deferred to PRP 05:

- granted Dapta safe read;
- preview followed by a declined commit;
- preview followed by an approved commit in an owner-approved test workspace;
- current server instructions/guidance available to the model;
- no daemon restart between grant save and use.

## Cannot verify here

Unit tests prove the host policy function and emitted config, but only a real
model turn against Dapta proves the Agent SDK invokes `canUseTool` as expected
for a remote tool carrying `always_ask`. PRP 05 treats that as a blocking live
smoke test, not a standing gap to waive.
