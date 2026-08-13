# HTTP Contract: Connected Actions

**Feature**: `006-connection-action-builder`  
**Rule**: Every response uses an explicit safe projection. Secret-bearing database rows are never serialized and never passed to generic response helpers.

**Public-field ingress rule**: Every owner/admin write contract rejects recognized provider-secret addresses from non-secret fields before persistence. This includes Action/Skill names and descriptions, purposes, input labels/descriptions/samples, handoff context, and schedule descriptions. Failures identify only the field and return `recognized_connection_secret`; they never echo the submitted value. The protected Connection field is the only accepted destination for such a value.

## Authentication classes

| Class | Routes | Authentication | Authorization |
|---|---|---|---|
| Management | `/api/settings/actions*`, modified Agent/Skill routes | Existing browser session | Owner or admin only |
| Runtime | `/api/openclaw/custom-actions*`, existing `/api/openclaw/*` changes | `Authorization: Bearer $OPENCLAW_GATEWAY_TOKEN` | Installation daemon; execute additionally validates current Agent grants |
| Observability | Existing `/api/deck/overview` extension | Existing Deck gate | Owner/admin only |
| Autonomy member display | Existing autonomy state routes | Existing session/bearer rules | Existing module/role policy; uses denormalized label only |

Unauthenticated browser calls return `401`; authenticated members calling management routes return `403`. Disabled Autonomy module behavior remains `404`, never `403`.

## Shared safe types

### `ActionInputParam`

```json
{
  "name": "message",
  "label": "Message",
  "type": "string",
  "description": "The formatted update to send",
  "required": true,
  "sample": "Business OS connection test"
}
```

`type` is `string | number | boolean`; no more than 20 parameters.

### `ActionLifecycleState`

```text
connection_needed | untested | test_failed | ready | active | disabled |
revoked | stale | offline | rate_limited | partially_activated
```

### `SafeActionDetail`

```json
{
  "id": "send_leadership_update",
  "name": "Send leadership update",
  "description": "Send one formatted summary to the configured destination.",
  "provider": "slack",
  "method": "POST",
  "endpointConfigured": true,
  "endpointHost": "hooks.slack.com",
  "state": "ready",
  "isActive": false,
  "activatedAt": null,
  "definitionVersion": 2,
  "lastTestedVersion": 2,
  "lastTestedAt": "2026-08-09T20:00:00.000Z",
  "lastTestOk": true,
  "lastTestMessage": "Test delivered successfully.",
  "lastUsedAt": null,
  "lastUseOk": null,
  "inputParams": [],
  "requestTemplatePreview": { "fields": ["text"], "tokens": ["message"] },
  "directAgentIds": ["operator"],
  "usedBySkills": [],
  "originJobId": null,
  "generatedSkillId": null,
  "generatedCronId": null
}
```

The response MUST NOT contain fields or values matching `endpoint`, `url`, `ciphertext`, `iv`, `tag`, `secret`, request args/body, sample payload body, or provider response body, except the booleans/safe hostname explicitly named above.

## `GET /api/settings/actions`

Returns searchable owner/admin inventory and installation readiness.

### Response `200`

```json
{
  "actions": [],
  "credentialReady": true,
  "daemonReachable": true
}
```

- `actions` uses `SafeActionDetail` or a list projection containing the same safe fields.
- Missing/invalid encryption key does not hide inventory; `credentialReady=false`.
- Daemon offline is distinct from no configured Actions.

## `POST /api/settings/actions`

Creates one inactive draft. The server generates the immutable id.

### Request

```json
{
  "name": "Send leadership update",
  "description": "Send one formatted summary.",
  "provider": "slack",
  "method": "POST",
  "connectionUrl": "<write-only provider URL>",
  "requestTemplate": { "text": "{{message}}" },
  "queryTemplate": {},
  "inputParams": [
    {
      "name": "message",
      "label": "Message",
      "type": "string",
      "description": "Summary to send",
      "required": true,
      "sample": "Business OS connection test"
    }
  ],
  "originJobId": "optional-job-id"
}
```

- `connectionUrl` is optional only for a connection-needed draft.
- Secret value is consumed, encrypted, and never echoed.
- Provider recipe fixes/validates method/template where applicable.

### Response `201`

```json
{
  "action": { "id": "send_leadership_update", "state": "untested" },
  "reloadPending": false
}
```

`action` is the safe projection.

### Errors

- `400 invalid_action_definition | invalid_connection | unsafe_destination | recognized_connection_secret`
- `403 forbidden`
- `409 reserved_id_collision` only if the server cannot produce another suffix safely
- `503 credential_unavailable`

## `GET /api/settings/actions/:id`

Returns one `SafeActionDetail` plus safe dependency information.

### Response `200`

```json
{
  "action": {},
  "dependencies": {
    "agents": [{ "id": "operator", "name": "Operator", "active": true }],
    "skills": [],
    "cron": null,
    "jobEvidence": null
  }
}
```

### Errors

- `403 forbidden`
- `404 action_not_found`

## `PATCH /api/settings/actions/:id`

Partially edits a draft/disabled/active Action. Execution-affecting fields atomically increment definition version, disable, and stale the prior test.

### Request

```json
{
  "expectedDefinitionVersion": 2,
  "name": "Updated display name",
  "description": "Updated description",
  "provider": "generic",
  "method": "PATCH",
  "replaceConnectionUrl": "<write-only replacement>",
  "requestTemplate": {},
  "queryTemplate": {},
  "inputParams": []
}
```

Omitted fields remain unchanged. `replaceConnectionUrl` is never returned. Display-only edits do not invalidate testing.

### Response `200`

```json
{
  "action": {},
  "testInvalidated": true,
  "reloadPending": false,
  "cronPausePending": false
}
```

### Errors

- `400 invalid_action_definition | invalid_connection | unsafe_destination | recognized_connection_secret`
- `404 action_not_found`
- `409 definition_conflict`
- `503 credential_unavailable`

## `DELETE /api/settings/actions/:id`

Default behavior is safe disable, not row deletion.

### Soft-disable response `200`

```json
{
  "ok": true,
  "action": { "id": "send_leadership_update", "state": "disabled" },
  "reloadPending": false,
  "cronPausePending": false
}
```

### Hard delete

`DELETE /api/settings/actions/:id?hard=true`

Allowed only for a never-activated inactive draft with no Agent/Skill/cron/job dependency.

### Hard-delete response `200`

```json
{ "ok": true, "deleted": true }
```

### Errors

- `404 action_not_found`
- `409 action_has_dependencies` with safe blocker labels

## `POST /api/settings/actions/:id/test`

Performs a real minimal test of the current inactive or active definition. Owner/admin only.

### Request

```json
{
  "definitionVersion": 2,
  "sampleArgs": { "message": "Business OS connection test" },
  "confirmedRealEffect": true,
  "invocationId": "test-client-generated-uuid"
}
```

The browser must show the real-effect warning before setting `confirmedRealEffect=true`.

### Response `200`

```json
{
  "ok": true,
  "action": {
    "id": "send_leadership_update",
    "state": "ready",
    "lastTestedVersion": 2,
    "lastTestOk": true,
    "lastTestMessage": "Test delivered successfully."
  },
  "result": {
    "status": "ok",
    "httpStatus": 200,
    "durationMs": 420,
    "message": "Connection test completed."
  }
}
```

`message` is sanitized and capped; no provider response body.

### Errors

- `400 real_effect_not_confirmed | invalid_args | invalid_sample | recognized_connection_secret`
- `409 definition_conflict | connection_revoked | invocation_in_progress | duplicate_suppressed`
- `429 action_rate_limited` with safe `retryAfterSeconds`
- `503 credential_unavailable | connection_unavailable`
- `504 action_timeout` (result may be ambiguous; no automatic retry)

Failed real tests normally return a safe completed result and update `lastTestOk=false`; transport/contract errors use appropriate non-2xx codes.

## `POST /api/settings/actions/:id/activate`

Runs the activation plan defined in [activation-bundle.md](activation-bundle.md).

### Request summary

```json
{
  "definitionVersion": 2,
  "idempotencyKey": "activation-uuid",
  "directAgentIds": ["operator"],
  "generatedSkill": null,
  "schedule": null,
  "originJobId": null,
  "memberExposureAcknowledged": false
}
```

### Response `200` or `207`

- `200` when every requested stage succeeds or no optional stage was requested.
- `207` when the Action is safely active but reload/schedule/evidence continuation needs attention.

Response is the structured `ActivationResult` contract; never a blanket `{ok:true}` for partial work.

### Errors

- `400 no_effective_grant | invalid_activation_plan | member_exposure_ack_required | recognized_connection_secret`
- `404 action_not_found | agent_not_found | skill_not_found | job_not_found`
- `409 definition_conflict | current_test_required | connection_revoked | activation_in_progress`
- `503 credential_unavailable`

## `POST /api/settings/actions/:id/revoke`

Clears the encrypted Connection and disables the Action.

### Request

```json
{ "expectedDefinitionVersion": 2 }
```

### Response `200`

```json
{
  "ok": true,
  "action": {
    "id": "send_leadership_update",
    "endpointConfigured": false,
    "endpointHost": null,
    "state": "revoked",
    "isActive": false,
    "definitionVersion": 3
  },
  "reloadPending": false,
  "cronPausePending": false
}
```

## `GET /api/openclaw/custom-actions-config`

Bearer-only public runtime catalog. Select active rows using a public-column allowlist.

### Response `200`

```json
{
  "actions": [
    {
      "id": "send_leadership_update",
      "name": "Send leadership update",
      "description": "Send one formatted summary to the configured destination.",
      "provider": "slack",
      "inputParams": [
        {
          "name": "message",
          "label": "Message",
          "type": "string",
          "description": "Summary to send",
          "required": true
        }
      ]
    }
  ]
}
```

No endpoint, host, method, template, test message, provenance, or secret envelope is returned.

### Errors

- `401 unauthorized`
- `500 config_read_failed` with sanitized detail

## `POST /api/openclaw/custom-actions/execute`

Bearer-only runtime effect. The app is the final authorization boundary.

### Request

```json
{
  "actionId": "send_leadership_update",
  "args": { "message": "Weekly summary" },
  "agentId": "operator",
  "invocationId": "runtime-uuid",
  "source": "agent",
  "actor": { "kind": "user", "userId": "profile-uuid" }
}
```

`source` is `agent | cron`; setup tests use the management test route, not this contract. `source='agent'` requires either a trusted user actor introduced by the authenticated app proxy or `{ "kind": "channel", "channel": "telegram" }` created only after the daemon's current Telegram allowlist check; delegation preserves the originating actor. `source='cron'` requires `{ "kind": "system", "reason": "cron" }`. Browser-supplied actor/role data is ignored. The app resolves a user actor's current profile role and Agent access before claiming the invocation; Telegram has no fabricated Supabase identity mapping and raw Telegram identifiers are not stored in Action run metadata.

### Success `200`

```json
{
  "ok": true,
  "status": "ok",
  "httpStatus": 200,
  "durationMs": 420,
  "result": "Bounded, redacted, untrusted external text",
  "untrustedExternalContent": true
}
```

### Safe failure shape

```json
{
  "ok": false,
  "error": "action_not_granted",
  "message": "This Action is not available to the selected Agent.",
  "retryable": false
}
```

### Status mapping

| HTTP | Error codes |
|---:|---|
| `400` | `invalid_args`, `invalid_actor`, `unsafe_destination`, `invalid_action_definition`, `recognized_connection_secret` |
| `401` | `unauthorized` |
| `403` | `action_not_granted`, `agent_inactive`, `actor_not_allowed` |
| `404` | `action_not_found` |
| `409` | `action_inactive`, `connection_revoked`, `invocation_in_progress`, `duplicate_suppressed`, `ambiguous_delivery` |
| `429` | `action_rate_limited` |
| `503` | `credential_unavailable`, `connection_unavailable` |
| `504` | `action_timeout` |

No error includes provider body, endpoint/path/query, rendered request, args, ciphertext, IV, or tag.

## Modified Agent contracts

### Management create/patch

Add:

```json
{ "customActionIds": ["send_leadership_update"] }
```

- Omitted on patch = unchanged.
- Null/empty on create/read = no direct custom Actions.
- Validate against installed Action ids; new grants target active Actions.
- Existing broad `tools:null` contract is unchanged.

### `GET /api/settings/agents`

Each agent adds `customActionIds`. `capabilities` adds:

```json
{
  "actions": [
    { "id": "send_leadership_update", "name": "Send leadership update", "provider": "slack", "active": true }
  ],
  "actionCategory": {
    "id": "connected-actions",
    "tools": ["send_leadership_update"]
  }
}
```

Inactive referenced Actions are included in a safe drift projection for owners/admins.

### `GET /api/openclaw/agents-config`

Active fleet rows add:

```json
{ "customActionIds": ["send_leadership_update"] }
```

No Action endpoint or definition is embedded here; the daemon fetches the public catalog separately first.

## Modified Skill contracts

- Existing `tools: string[]` accepts static tool ids plus installed Action ids.
- Management responses add enough public Action metadata to render separate static/Action pickers and drift.
- `create_skill` through `/api/openclaw/action` may reference an already installed active Action but cannot create/connect/test/activate one.
- Unknown Action ids are rejected even when the daemon is offline by reading the Supabase Action catalog.

## Modified Autonomy contract

Existing `link_job` keeps:

```json
{
  "kind": "tool",
  "ref": "send_leadership_update",
  "label": "Send leadership update"
}
```

When `ref` resolves to a known Action, require it to be active and persist the current safe label. When it does not resolve, preserve existing manual code-tool behavior. Never update job status as a side effect.

## Modified Deck contract

`DeckInventory` adds a `customActions` array defined in [runtime-and-grants.md](runtime-and-grants.md). `/api/deck/overview` continues to proxy that safe daemon projection and remains owner/admin-only.

## Credential status extension

`GET /api/capabilities/credentials` adds an app-owned status entry:

```json
{
  "id": "custom-actions-encryption",
  "group": "connections",
  "configured": true,
  "source": "app"
}
```

It reports only presence/validity; never the key, length, prefix, fingerprint, or derived material.

## Response-leak invariant

Contract tests must serialize every success/error response with a sentinel endpoint and assert the sentinel plus ciphertext/IV/tag values are absent. This applies to management, daemon config, execute, Agent/Skill capabilities, Autonomy, Deck, credential, and reload/partial-activation paths.
