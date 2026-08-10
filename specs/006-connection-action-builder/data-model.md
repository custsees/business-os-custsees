# Phase 1 Data Model: Connection & Action Builder

**Feature**: `006-connection-action-builder`  
**Source of truth**: Supabase/PostgreSQL  
**Migration policy**: One new append-only, idempotent migration; never edit an applied migration

## Model overview

```text
profiles
   │ created_by
   ▼
daemon_custom_actions ────────< daemon_custom_action_runs
   │ id                                  │ action_id
   │                                     └─ invocation claim + safe outcome metadata
   ├── direct grant refs ◄──────── agent_fleet_config.custom_action_ids
   ├── Skill grant refs  ◄──────── daemon_skills.tools
   ├── generated Skill   ─────────► daemon_skills.id
   ├── generated Cron    ─────────► daemon crons.json id (provenance, no FK)
   └── origin/evidence   ─────────► autonomy_job_state.job_id / linked_ref
```

The Connection is represented by secret-bearing fields on the Action row because v1 is deliberately one Connection → one Action. Browser and daemon models never include those fields.

## Entity: `daemon_custom_actions`

### Purpose

Authoritative definition, protected Connection, lifecycle, current-test proof, safe last-use status, and optional workflow provenance for one connected Action.

### Fields

| Field | Type | Null | Default | Rules / meaning |
|---|---|---:|---|---|
| `id` | text PK | no | — | Immutable server-generated snake_case id; `^[a-z0-9_]+$`; must not collide with any reserved or installed tool id. |
| `name` | text | no | — | Friendly user-visible Action name. Display-only edits do not invalidate testing. |
| `description` | text | no | — | Model/user-facing statement of the outcome and safe use. Display-only edits do not invalidate testing. |
| `provider` | text | no | — | Recipe id: `slack`, `discord`, `zapier`, `make`, `n8n`, or `generic`. |
| `method` | text | no | `POST` | One of `GET`, `POST`, `PUT`, `PATCH`; recipes fix or restrict this. |
| `endpoint_ciphertext` | text | yes | null | Base64 ciphertext for the complete fixed endpoint URL. Null only for draft-without-connection or revoked state. Never selected by public routes. |
| `endpoint_iv` | text | yes | null | Base64 random IV for current ciphertext. Same visibility rule as ciphertext. |
| `endpoint_tag` | text | yes | null | Base64 authentication tag. Same visibility rule as ciphertext. |
| `secret_key_version` | smallint | no | `1` | Encryption envelope version; v1 supports version 1 only. |
| `endpoint_host` | text | yes | null | Normalized hostname only, safe for display. No path, query, username, password, or token. |
| `connection_revoked_at` | timestamptz | yes | null | Non-null means encrypted fields were cleared and replacement is required. |
| `request_template` | jsonb | yes | null | Parsed JSON value for request body. Null for methods/recipes without a body. Tokens allowed only in string values. App-only execution detail; not daemon config. |
| `query_template` | jsonb | no | `{}` | Structured query-value map. Keys are fixed by the authoring definition; only values may contain declared tokens. |
| `input_params` | jsonb | no | `[]` | Ordered list of at most 20 validated input definitions. Public model-facing schema may expose a safe projection. |
| `is_active` | boolean | no | `false` | Runtime eligibility flag. Activation invariants still checked server-side. |
| `activated_at` | timestamptz | yes | null | Timestamp of most recent successful activation. Historical first activation is not required in v1. |
| `definition_version` | integer | no | `1` | Monotonic version of execution-affecting definition. |
| `last_tested_version` | integer | yes | null | Definition version tested by latest completed test. |
| `last_tested_at` | timestamptz | yes | null | Latest real test attempt completion time. |
| `last_test_ok` | boolean | yes | null | Null = never/currently untested; false = latest current/older test failed; true still requires version equality. |
| `last_test_message` | text | yes | null | Sanitized fixed/capped summary only; never provider body or URL. |
| `last_used_at` | timestamptz | yes | null | Latest non-test completed attempt. |
| `last_use_ok` | boolean | yes | null | Safe latest non-test result flag. |
| `origin_job_id` | text | yes | null | Job context that initiated bundle setup. Provenance only, not permission truth. |
| `generated_skill_id` | text | yes | null | Deterministic/reused custom Skill created by bundled activation, if any. |
| `generated_cron_id` | text | yes | null | Deterministic/reused scheduler job id, if any. No database FK because cron config remains daemon-owned disk state. |
| `created_by` | uuid FK → `profiles.id` | yes | null | Creating owner/admin; `ON DELETE SET NULL`. |
| `created_at` | timestamptz | no | `now()` | Audit timestamp. |
| `updated_at` | timestamptz | no | `now()` | Maintained by existing `set_updated_at` trigger. |

### Input parameter value shape

```text
ActionInputParam
  name:        lowercase identifier, 1–40 chars, ^[a-z][a-z0-9_]{0,39}$
  label:       non-empty human label
  type:        string | number | boolean
  description: non-empty, capped model guidance
  required:    boolean
  sample:      same primitive type; required before testing a required input
```

Array invariants:

- Maximum 20 entries.
- Names unique within an Action.
- Every `{{token}}` in request/query values names one declared parameter.
- No token in object keys, URL scheme/host/credentials, or structural data.
- Unknown runtime args are rejected instead of forwarded.
- Primitive type is preserved when a JSON string value consists solely of one token; embedded tokens render as strings.

### Derived lifecycle state

The UI/API derives one display state from authoritative fields and runtime health; it is not stored as a second mutable status column.

| Derived state | Predicate | Allowed next actions |
|---|---|---|
| `connection_needed` | endpoint fields absent and not revoked | Replace Connection, edit safe definition |
| `revoked` | `connection_revoked_at IS NOT NULL` and endpoint fields absent | Replace Connection, edit safe definition |
| `untested` | endpoint configured and no successful test for current version | Test, edit, disable/delete draft |
| `test_failed` | latest current-version test completed with `last_test_ok=false` | Retest, edit, replace/revoke |
| `ready` | endpoint configured, `last_test_ok=true`, `last_tested_version=definition_version`, inactive | Review/activate, edit, replace/revoke |
| `active` | `is_active=true` and activation invariants still resolve | Invoke, test, disable, replace/revoke |
| `disabled` | previously activatable/activated but `is_active=false`, not revoked, current state not better described above | Review/retest/reactivate |
| `stale` | latest successful test version differs from `definition_version` | Retest; activation blocked |
| `offline` | state readable but required app/daemon runtime unavailable | Retry/diagnose; do not rewrite underlying lifecycle |
| `rate_limited` | relevant rolling limit exhausted | Wait until stated retry window |
| `partially_activated` | Action is active but one or more requested bundle stages failed | Retry incomplete stages only |

### Definition-version transitions

Increment `definition_version`, set `is_active=false`, and make the previous test stale when any of these changes:

- Endpoint replacement or revocation.
- Provider or request method.
- Request or query template.
- Any input name, type, required flag, addition, removal, or reordering that affects request meaning.

Do not increment for display-only `name`/`description` edits. Test completion writes `last_tested_version = definition_version`. Activation requires equality.

## Entity: `daemon_custom_action_runs`

### Purpose

Cross-instance invocation claim, rolling-rate-limit source, and safe operational history. This is not an event payload store.

### Fields

| Field | Type | Null | Default | Rules / meaning |
|---|---|---:|---|---|
| `id` | uuid PK | no | `gen_random_uuid()` | Internal row identity. |
| `invocation_id` | text UNIQUE | no | — | Caller-generated transport-attempt identity. Claimed before network send. |
| `action_id` | text FK | no | — | References `daemon_custom_actions.id`, `ON DELETE CASCADE`; cascade is reachable only for safe never-activated draft hard-delete. |
| `source` | text | no | — | `test`, `agent`, or `cron`. |
| `agent_id` | text | yes | null | Required for `agent` and `cron`; null allowed for owner/admin setup tests. Not an FK so history survives fleet lifecycle. |
| `actor_kind` | text | no | — | `user`, `channel`, `system`, or `setup_test`; identifies the authorization path without storing submitted role text or raw channel-user identifiers. |
| `actor_user_id` | uuid | yes | null | Required for user actors and resolved against the current profile/Agent access before execution; null for channel, cron, and setup-test actors. Kept without an FK so safe history survives profile deletion. |
| `actor_channel` | text | yes | null | `telegram` for a channel actor already admitted through the daemon's current allowlist; null otherwise. Raw Telegram user/chat ids are not stored in Action run rows. |
| `status` | text | no | `pending` | `pending`, `ok`, or `error`. |
| `ok` | boolean | yes | null | Null while pending; final boolean after completion. |
| `http_status` | integer | yes | null | Safe provider status code if available. |
| `duration_ms` | integer | yes | null | Null only while pending; non-negative when final. |
| `error_code` | text | yes | null | Fixed internal sanitized code; no raw provider text. |
| `created_at` | timestamptz | no | `now()` | Claim time and rolling-window anchor. |

### Run invariants

- Insert `pending` before decrypt/render/fetch.
- A unique-key conflict is a replay, never permission to fetch again.
- Finalize exactly once to `ok` or `error`.
- Store no args, samples, endpoint, request/query body, response body, ciphertext, IV, or tag.
- Test limits count `source='test'`; runtime limit counts `source IN ('agent','cron')`.
- `source='agent'` requires either a user actor with `actor_user_id` or a channel actor with `actor_channel='telegram'`; `source='cron'` requires `actor_kind='system'`; setup tests require `actor_kind='setup_test'`.
- A submitted role is never stored or trusted; current role and Agent access are loaded before the invocation claim.
- Telegram has no Supabase-profile mapping today; its channel actor is created only after the existing daemon allowlist check, and raw external identifiers are not persisted in the run row.
- A stuck `pending` claim remains ambiguous; cleanup may mark it error after an operational threshold but must never resend automatically.

## Existing entity extension: `agent_fleet_config`

### New field

| Field | Type | Null | Default | Meaning |
|---|---|---:|---|---|
| `custom_action_ids` | text[] | yes | null | Direct Action grants. Null and empty both mean no direct custom Actions. This is intentionally different from `tools=NULL`. |

### Invariants

- Migration performs no backfill; all existing agents gain zero custom Actions.
- Server write routes validate every id against installed Actions; inactive references may remain on existing rows for visible drift but new grants target active Actions.
- `tools=NULL` retains unrestricted static built-in semantics only.
- Runtime direct grant contributes only when the referenced Action is currently active.
- Disabling an Agent does not rewrite the Action; the live agent check prevents invocation.

## Existing entity relationship: `daemon_skills.tools`

The existing text array remains the compatibility field for both static tool ids and installed Action ids.

Rules:

- New/edited values validate against the union of static allowlisted ids and installed custom Action ids.
- An active equipped Skill grants an Action only while the Action is active.
- Inactive/revoked Action ids remain visible as drift in Skill management.
- Hard-delete of an Action is blocked while an active Skill references its id.
- Skill-derived Action ids are resolved independently from the agent's optional static `tools` declaration.

## Existing entity relationship: `autonomy_job_state`

Connected Action evidence uses existing fields:

```text
linked_kind  = 'tool'
linked_ref   = daemon_custom_actions.id
linked_label = current friendly Action name (denormalized for member display)
```

Rules:

- Known Action selection validates the row and active state.
- Manual code-defined `tool` and `api` evidence remains supported and cannot be required to resolve to an Action row.
- Linking Action evidence does not modify `status`; live remains a separate evidence/status decision.
- Rename may refresh known Action label during explicit relink/maintenance, but member reads do not require Deck access.

## Existing scheduler relationship

`generated_cron_id` points to an existing `CronJobConfig.id` in daemon `crons.json`; no database FK is possible or desirable. Under Constitution II's explicit operational-state exception, `crons.json` is authoritative for executable schedule configuration while the Action row stores provenance only. No schedule definition or enabled state is duplicated as competing Supabase truth.

Generated job invariants:

- Deterministic id/provenance permits retry reuse.
- Created with `enabled=false` before database activation.
- Prompt references the Action by friendly intent/id, never endpoint or secret.
- `agentId` names the selected active Agent.
- Scheduler execution passes `source='cron'` and `actor_kind='system'` explicitly; it never infers source or actor from chat keys, prompts, or transcripts.
- Enabling occurs only after database activation and daemon reload verification.
- Disable/revoke attempts to pause the known cron; app-side execution denial is final even when daemon pause is pending.
- Reactivation never silently resumes a paused schedule.

## Activation review record

The review is represented by an activation request and Action state rather than a new standalone table in v1. The request must contain:

- Expected `definitionVersion`.
- Selected direct agent ids or generated/equipped Skill plan.
- Current roles visible for every selected Agent.
- `memberExposureAcknowledged=true` when any selected Agent is visible to members.
- Reviewed input names/sample summary, safe destination host, provider limitations, and schedule intent.
- An `idempotencyKey` for bundle retry.

If durable compliance history becomes a requirement, add an append-only review table in a later migration; do not put secrets/samples into it.

## Transactional activation function

The migration should add one restricted database function for DB-owned bundle work. It is invoked only with service-role credentials; revoke execution from `PUBLIC`, `anon`, and `authenticated`.

Logical inputs:

```text
action id
expected definition version
direct agent ids
optional generated Skill definition/id and equip target
optional origin job evidence
member-exposure acknowledgement already validated by app
activation idempotency key/provenance
```

Atomic effects:

1. Lock the Action row and verify endpoint configured, current successful test, inactive/current definition, and non-revoked state.
2. Verify selected Agent rows are active.
3. Upsert/reuse the deterministic generated Skill when requested.
4. Apply direct Action grants or equip the generated Skill without duplicating array entries.
5. Upsert the origin job's `tool` evidence without changing job status.
6. Set Action active, activation timestamp, and provenance ids.
7. Return the safe Action id and completed database artifact identifiers.

Cron preparation/enabling and daemon reload remain outside this transaction and are reported as separate activation stages.

## Public and secret-bearing projections

### Secret-bearing server projection

May exist only inside server-only crypto/execution code and contains endpoint ciphertext/IV/tag plus request/query templates. It must never cross a route response or daemon boundary.

### Owner/admin safe management projection

```text
id, name, description, provider, method
endpointConfigured, endpointHost
lifecycleState, isActive, activatedAt
definitionVersion, lastTestedVersion, lastTestedAt, lastTestOk, lastTestMessage
lastUsedAt, lastUseOk
inputParams, safe request-template preview
directAgentIds, usedBySkills
originJobId, generatedSkillId, generatedCronId
reloadPending / cronPausePending (operation result only)
```

### Daemon public projection

```text
id, name, description, provider, inputParams
```

No method/template/host is needed by the daemon to select or invoke a tool.

### Deck public projection

```text
id, name, provider, active state
direct and Skill-derived Agent usage
generated Skill/Cron provenance
invocation count, last used time, last sanitized outcome
```

## Indexes and database protections

- Partial/ordinary index on `daemon_custom_actions(is_active)` for public catalog and inventory.
- Descending compound index on `daemon_custom_action_runs(action_id, created_at DESC)` for rate windows and recent status.
- Unique index/constraint on `daemon_custom_action_runs(invocation_id)` for transport deduplication.
- Existing `set_updated_at` trigger on Actions.
- RLS enabled on both tables with no browser policies.
- Check constraints for id syntax, method, source/actor combinations, status, positive definition/key versions, and consistent pending/final fields where practical.
- Activation invariants stay in the service transaction because they span endpoint presence, test version, grants, and related rows.

## Deletion behavior

### Soft disable (default delete action)

- Set inactive.
- Retain definition, encrypted Connection, run history, grants, provenance, and cross-surface drift references.
- Signal daemon reload.
- Pause known generated cron or return pause pending.

### Revoke

- Set inactive.
- Clear ciphertext, IV, tag, and safe host.
- Set revocation time and increment definition version.
- Preserve references/history as drift.
- Require Replace + Test + Review before future activation.

### Hard delete

Allowed only when all are true:

- Never activated.
- Currently inactive.
- No direct agent grant.
- No active Skill reference.
- No generated cron provenance/config dependency.
- No Autonomy evidence link.

Associated test rows may cascade. Otherwise return blockers and guide disable/revoke.

## Migration compatibility

- `custom_action_ids` is nullable and receives no backfill.
- Existing fleet rows, Skill rows, cron files, Autonomy rows, and Deck histories remain valid.
- Existing `tools=NULL` behavior is unchanged for static tools.
- Existing `linked_kind='tool'` rows may be manual tools and are not retroactively reinterpreted as Actions.
- Migration is idempotent and can be applied twice in disposable verification.
