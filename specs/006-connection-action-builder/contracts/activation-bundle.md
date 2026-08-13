# Contract: Review and Activation Bundle

**Feature**: `006-connection-action-builder`

## Two activation shapes

### Direct Integrations activation

Creates/activates the Action and applies one or more direct Agent grants. It does not create a Skill, cron, or Autonomy evidence merely for symmetry.

### Job/chat-originated activation

May additionally create/reuse one custom Skill, equip that Skill instead of duplicating direct grants, create/reuse one disabled cron, and link the Action as Autonomy `tool` evidence for the originating job.

## Review input

```text
ActivationPlan
  actionId: string
  definitionVersion: integer
  idempotencyKey: string
  directAgentIds: string[]
  generatedSkill?:
    id: deterministic string
    name: string
    description?: string
    category?: string
    prompt: string
    staticToolIds: string[]
    actionIds: [current action id]
    equipAgentIds: string[]
  schedule?:
    id: deterministic string
    label: string
    schedule: validated 5-field expression
    prompt: string without secret
    agentId: string
    mode?: business | family
    category?: string
    telegram?: existing scheduler delivery shape
  originJobId?: string
  memberExposureAcknowledged: boolean
```

The review UI derives and displays:

- Safe destination host and provider.
- Exact effect and provider limitations.
- Input names and descriptions, not secret or stored payload.
- Direct grant and/or generated Skill path.
- Every role currently able to chat with selected Agents.
- Human-readable schedule/timezone and whether it will remain disabled.
- Job evidence link and explicit statement that job status will not change automatically.

## Preconditions

Before any mutation:

- Action exists, is not revoked, and expected definition version matches.
- Endpoint is configured and decryptable.
- Latest test succeeded for current definition version.
- At least one effective Agent grant will exist after the plan.
- Every referenced Agent is active.
- Generated Skill/cron/job identifiers are valid and either absent or owned/reusable by this Action's provenance.
- Member acknowledgement is true when any selected/equipped Agent has `member` in current `visible_to_roles`.
- Schedule is valid in installation timezone.
- Idempotency key is present.

## Staged coordinator

### Stage 1 — Validate

Read and validate all current state. No mutation.

### Stage 2 — Prepare schedule

If requested, create or update the deterministic cron with `enabled=false`.

Under Constitution II's operational-state exception, `daemon/crons.json` is authoritative for this executable schedule configuration. Supabase records only `generated_cron_id` provenance and never duplicates the expression or enabled state as competing truth.

- Failure stops activation before database work.
- Retry reuses the same cron id.
- No endpoint, secret, or sample is present in prompt/config.

### Stage 3 — Commit database-owned artifacts

One restricted transaction:

- Re-lock/revalidate Action/version/test.
- Upsert/reuse generated Skill if requested.
- Apply direct Action grant or equip generated Skill.
- Link Action evidence to origin job when requested.
- Activate Action and record provenance.

Any failure rolls back all database-owned effects.

### Stage 4 — Reload and verify

Signal daemon reload, then verify the intended Agent's effective tool list contains the Action.

- Failure leaves Action safely active for app-authorized on-demand use once runtime recovers.
- Result marks reload stage pending/failed; no blanket success.

### Stage 5 — Enable schedule

Enable the prepared cron only when the reviewed plan explicitly requested enablement and Stage 4 verified availability.

- Failure leaves the cron disabled and Action active on demand.
- Result says “partially activated — schedule needs attention.”
- Retry touches only incomplete stage(s).

## Result contract

```json
{
  "status": "active",
  "action": {
    "id": "send_leadership_update",
    "state": "active",
    "definitionVersion": 2
  },
  "stages": {
    "validation": { "status": "completed" },
    "schedulePrepared": { "status": "completed", "id": "weekly-leadership-summary" },
    "databaseActivation": {
      "status": "completed",
      "skillId": "weekly-leadership-summary",
      "agentIds": ["operator"],
      "jobEvidenceLinked": true
    },
    "runtimeReload": { "status": "completed" },
    "scheduleEnabled": { "status": "completed", "id": "weekly-leadership-summary" }
  },
  "continuations": {
    "continueWithAgent": "/chat?draft=<encoded-safe-draft>",
    "viewAutomation": "/capabilities?tab=automations&item=weekly-leadership-summary",
    "returnToJob": "/autonomia?view=board&job=weekly-summary",
    "manageAgent": "/capabilities?tab=agents&item=operator"
  }
}
```

Top-level `status`:

- `active` — all requested stages complete.
- `partially_activated` — DB activation complete, optional reload/schedule stage incomplete.
- `not_activated` — validation, schedule preparation, or DB transaction failed before activation.

Stage status:

```text
not_requested | pending | completed | failed | retry_required
```

Failure detail uses a stable safe code and localized display key, never raw daemon/provider errors when they may contain sensitive data.

## Idempotency rules

- Same `idempotencyKey` + same plan returns/reconciles the existing result.
- Same key + materially different plan returns `409 activation_idempotency_conflict`.
- Generated Skill and cron ids derive from Action provenance and are reused.
- Agent/Skill array grants use set semantics.
- Autonomy evidence upserts the same job/action relation.
- Completed stages are not repeated on retry.
- Enabling an already enabled intended cron is success; never create a second cron.

## Disable/revoke interaction

- Disable/revoke app state first so execute blocks immediately.
- Attempt to pause `generatedCronId`.
- Reload daemon to remove the dynamic tool.
- If pause/reload fails, return pending flags; do not reactivate or hide the failure.
- Reactivation review shows current cron state and never resumes it implicitly.

## Continuation rules

- All links contain identifiers and capped non-secret intent only.
- `continueWithAgent` uses the existing draft behavior: new chat, editable, unsent.
- Invalid/stale links degrade to their base surface.
- Returning to an origin job reopens that job without changing its status.
- A direct setup without related artifacts omits irrelevant continuations.

## Required tests

- Direct activation creates no ceremonial Skill/cron/evidence.
- Current test/version/grant/ack gates block before mutation.
- Schedule preparation failure leaves database unchanged.
- DB failure leaves prepared cron disabled and reusable.
- Reload failure returns partial result and app execute still enforces live state.
- Schedule enable failure returns partial result and disabled cron.
- Same-key retry produces no duplicate rows, grants, Skills, crons, or evidence.
- Different-plan same-key conflict is rejected.
- Member exposure is derived from live Agent rows, not client claims.
- Continuation links contain no endpoint/sample/secret.
