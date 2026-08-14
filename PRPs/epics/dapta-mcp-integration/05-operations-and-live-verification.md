# PRP 05: Provider Operations and Live Dapta Verification

> **Epic:** Dapta MCP Integration (`dapta-mcp-integration`)
> **Status:** The automatable half is implemented and verified 2026-08-14
> (migration, run log, rate limiter, health check, drift detection, UI
> warning states, Deck usage panel — all typecheck/test/build-verified). The
> thirteen-step live Dapta acceptance run this PRP's own text says makes it
> "not complete" is genuinely blocked: no owner-supplied Dapta workspace key
> exists in this environment. See "Ground truth from implementation" below
> for every real finding and deliberate scope decision made while building
> the rest.
> **Dependencies:** PRP 04.
> **Branch:** `feat/mcp-provider-operations`, off `main` after PRP 04 merges.
> **Supersedes:** `PRPs/epics/mcp-app-connections/06-operational-hardening.md`,
> which is still marked not started. Implement this provider-neutral version,
> not both.

## Ground truth from implementation

- **`finishMcpRun` always logs `status: 'unknown'`, never a real ok/error —
  by design, not by omission.** Real investigation (reading
  `translate.ts`'s actual message-stream handling, not assuming) confirmed
  this daemon's SDK stream translator has no case for the `user`-role
  messages that carry `tool_result` blocks — its `tool_start`/`tool_done`
  events are about the ASSISTANT's tool_use content block finishing (the
  model is done writing the call's input), not about the call actually
  returning. This PRP's own text anticipates exactly this ("If the SDK does
  not expose enough correlation to record a trustworthy final status, log a
  single completed/unknown outcome rather than inventing success") — that
  fallback is what shipped. A future pass adding real `tool_result`
  correlation (a `case 'user':` handler keyed by `tool_use_id`, entirely
  additive to `translate.ts`'s existing contract) can start passing a
  genuine outcome to the same `finalizeMcpConnectionRun` this PRP already
  built and tested.
- **No new stored procedures for health or drift.** Both run once a day,
  single-threaded, one row per connection — there is no concurrent-writer
  race the way `activate_mcp_connection`'s grant write has, so plain
  service-role reads/writes (mirroring `upsertDaptaConnection`'s own
  pattern) were used instead of adding transactional ceremony with no real
  correctness need.
- **The daemon's `check_mcp_connections_health` tool is a thin trigger; all
  real work runs app-side.** The daemon has no MCP client of its own outside
  the Agent SDK's internal remote-HTTP-server handling, and no Supabase
  credential — so rather than teach it either, the tool is a single `POST
  /api/openclaw/mcp-connections/health-check`, and the actual probing
  (Dapta's `validateDaptaKey`, Composio's connected-account status check)
  and drift discovery run in the same app-side lib that already holds each
  provider's client code (PRP 02/03).
- **Three new pure-decision modules exist purely because of the
  `server-only` package's transitive-import behavior**, the same class of
  fix PRP02/03 already established: `drift-decision.ts`,
  `health-decision.ts`, and `rate-limit-policy.ts` hold zero I/O and zero
  imports from anything `server-only`-marked, so `computeDaptaDrift`,
  `decideHealthUpdate`, and `directEffectSubLimit` stay directly
  unit-testable; `drift.ts`/`health.ts`/`runs.ts` keep the marker and do the
  actual Supabase/provider I/O, importing the pure decision from its
  sibling file.
- **Rate-limit gate ordering matches this PRP's own explicit rule
  precisely**: for `commit`/`direct_effect`, the rate-limit check (and run
  log write) happens strictly AFTER a human approves — a declined approval
  consumes zero quota, because the provider was never called. For every
  other policy (no human gate at all), it happens immediately. Both paths
  reuse the same `remoteToolIndex()` (PRP 04's `remoteApprovalToolIndex`,
  broadened here since the rate limiter and run log need metadata for
  every granted tool, not only the approval-gated subset) and fail OPEN on
  any network problem talking to the app — a logging outage must never be
  why a real tool call gets blocked.
- **Composio's health probe reuses `findLatestConnectedAccount`**
  (mcp-app-connections epic, already shipped) rather than a new MCP client
  call against the session endpoint — this PRP's own text explicitly
  accepts "a provider-supported session-status check if it proves the same
  credential path" as an alternative to a live tool call, and this already
  asks Composio directly whether the connected account is still active
  without touching any toolkit action.
- **The Deck panel is a small addition to the existing Usage view, not a
  new Deck section** — one new bearer-gated-by-session route
  (`GET /api/deck/mcp-runs`), one hook, and one card appended to
  `UsageView.tsx` — deliberately scoped down from a full new dashboard
  given this PRP's already-large automatable surface; "remote calls by
  provider/connection/tool/agent with counts and success/unknown/failure"
  is satisfied without a new page.
- **`.env.example` and `DEPLOY.md` were not touched** — no new environment
  variable exists (the rate limits are hardcoded policy, not
  env-configurable, matching this PRP's own "generous default plus optional
  provider override" as a code-level override map, not a deployment
  knob), and `DEPLOY.md` doesn't enumerate individual migrations or cron
  jobs for anything else either, so there was nothing concrete to add
  without inventing content that doesn't match the file's existing style.
- **`configuration_review_required` is cleared by the existing PUT
  configuration route (PRP 03), not a new "acknowledge drift" endpoint** —
  that route already re-discovers live and recomputes `allowed_tools`
  before persisting, which is exactly the "owner/admin reviews and
  re-saves" this PRP's drift rules ask for.

---

## Goal

Make remote MCP connections safe to leave running: metadata-only run history,
per-connection rate limiting, credential health, live tool-definition drift,
and a real Dapta workspace smoke test. The controls apply to Composio and
Dapta through one provider-aware operations layer.

## Why this PRP replaces the previous hardening plan

The old PRP proposed `composio_connection_runs`, a Composio-only limiter, and
a Composio-specific health cron. None has shipped. Creating them now would
immediately force a second parallel Dapta run table and daemon path.

Use the same intended behavior under generic names and provider adapters. The
old Calendar migration is unaffected.

## Run log

Append migration `20260813010000_mcp_connection_runs.sql` with
`public.mcp_connection_runs`:

| Column | Notes |
|---|---|
| `id uuid` | Primary key. |
| `invocation_id text unique` | Tool-use id; never provider payload. |
| `connection_id text` | Nullable FK to `mcp_connections(id)` with `on delete set null`; provider/server/name snapshots retain audit meaning if a row is ever deleted. Normal Remove only revokes the row. |
| `provider`, `server_name`, `tool_name` | Metadata snapshots. |
| `policy` | Policy at call time. |
| `source` | `agent` or `cron`. |
| actor fields | Same legal user/channel/system constraints as custom-action runs. |
| `status`, `ok`, `duration_ms`, `error_code` | Lifecycle only. |
| `agent_id`, `chat_session_id` | Safe correlation where available. |
| `created_at` | Indexed by connection/tool/time. |

Never persist inputs, outputs, preview tokens, API keys, URLs, headers,
transcripts, meeting titles, phone numbers, recipients, or prompt text.

Remote MCP calls execute inside the Agent SDK, so the daemon does not own an
HTTP wrapper around each call. Use SDK stream/tool lifecycle events to write a
pending/start row and finalize it when the matching result/error arrives. If
the SDK does not expose enough correlation to record a trustworthy final
status, log a single completed/unknown outcome rather than inventing success.
Document the proven event contract in code and tests.

Writes go through a bearer-gated app API; the daemon still has no Supabase
credential.

## Rate limit

Enforce a hard rolling-hour limit per connection before a remote tool call.
The gate belongs beside `makeCanUseTool()` because that is the last host-owned
point before execution.

- Share the existing algorithm, not mutable singleton state from app code.
- Configure a generous default plus optional provider override.
- Count every non-health tool attempt that passes basic grant/policy checks;
  a denied human approval does not consume provider quota because no provider
  call occurred.
- Scope by connection, not agent.
- The denial names the connection, limit, and reset time in the caller's
  locale and instructs the model not to retry in a loop.
- A provider may set a lower direct-effect sub-limit. Dapta
  `create_voice_agent` gets a particularly conservative ceiling because it is
  billable and non-idempotent.

Surface current-hour usage/limit in the connection configuration modal and
Deck. No dollar-cost claim is made; Dapta credits and Composio billing are
provider concepts not normalized here.

## Health and key lifecycle

Create a provider-neutral daily cron `mcp-connection-health`, registered in
the installation cron template at a non-colliding minute.

Provider probes:

- **Dapta:** initialize + `list_agents(limit: 1)` with stored endpoint/header;
  reject embedded JSON `error` content even when HTTP 200/MCP `isError:false`,
  then discard response content.
- **Composio:** use the cheapest already-allowed read through the stored
  session endpoint, or a provider-supported session-status check if it proves
  the same credential path. Do not call a mutating action.

Classify results:

- auth/revocation failures require consecutive failures before setting
  `expired`, deactivating, making configured grants ineffective, and notifying
  owner; do not erase the grant arrays on a health failure, so a repaired
  credential can be deliberately reactivated without reconstructing intent;
- timeout, `429`, and `5xx` record a transient failure and do not deactivate;
- success clears the consecutive-failure counter and updates validation time;
- malformed credential envelope skips only that connection and raises a
  credential-health notification without exposing detail.

Health calls are exempt from customer rate limits but logged as health
metadata, not ordinary successful work.

Dapta rotation remains test-before-swap from PRP 02. Add a stale-key warning
only from actual auth failures; Dapta does not expose key age, so do not invent
one.

## Tool-definition drift

Dapta advertises `tools.listChanged`, but the long-lived daemon connection is
not the policy authority. The app owns classification and runs a daily
authenticated discovery:

1. compute the current fingerprint from name + input schema hash + local
   policy;
2. compare with `catalog_fingerprint`;
3. removed selected tool -> remove it from the effective projection and show
   `configuration_changed` warning;
4. newly discovered tool -> classify as `restricted`, do not select;
5. schema-changed selected read/preview/write -> keep it unavailable until an
   owner/admin saves a reviewed configuration;
6. update safe discovery metadata only after applying those fail-closed rules.

Do not silently rewrite a customer's selected pack into whatever Dapta now
advertises. Packs are presets; persisted allowed tools are grants.

Composio may use the same fingerprint machinery later, but this PRP must not
force its live catalog into Dapta's exact drift rules if the provider already
version-controls sessions differently.

## Deck and connection UI

- Connection card warning states: credential expired, health transient,
  policy review required, rate limited.
- Configuration modal: usage/limit, last healthy check, discovered version,
  drift warning with review action.
- Deck usage: remote calls by provider/connection/tool/agent with counts and
  success/unknown/failure; no input/output drilldown.
- Owner notification: provider + connection + action needed, no secret or
  workspace content.

Members may see safe operational status for tools they can use, but credential
management and cross-agent grant/run data remain owner/admin-only.

## Live Dapta acceptance run

This PRP is not complete until an owner supplies a disposable/test Dapta
workspace key and observes the real flow. Record server version/tool count in
the PRP status block; never commit the key or workspace data.

Required sequence:

1. Invalid key is rejected by the workspace-scoped probe.
2. Valid key connects and the discovered fingerprint is stored.
3. Configure guidance plus at least one safe-read pack and grant one test
   agent.
4. Without daemon restart, ask that agent for a harmless workspace read.
5. Confirm an ungranted agent cannot discover/call the tool.
6. Run one Dapta preview operation; verify no QuestionCard and no write.
7. Attempt the matching commit and choose No; verify no write.
8. In the disposable workspace, choose an owner-approved reversible or
   cleanable commit, approve it, verify the write, and clean it up manually if
   Dapta exposes no delete tool.
9. Attempt the same commit from a cron-context harness; verify denial before
   the provider call.
10. Verify `get_flow_webhook_url` is absent from the mounted list.
11. Rotate to a second test key if the Dapta workspace lifecycle permits it;
    otherwise verify rotation against a mock and record why live rotation was
    unavailable.
12. Remove Dapta locally; verify daemon access disappears while the UI clearly
    says Dapta-side revocation is separate.
13. Inspect application/daemon logs and run rows for secret/content leakage.

Do not create a real voice agent during this smoke test unless the owner gives
a second explicit approval acknowledging billing and duplicate risk.

## Files to create / modify

| Area | Files |
|---|---|
| Migration | `supabase/migrations/20260813010000_mcp_connection_runs.sql` plus health/drift columns/RPCs |
| App operations | `src/lib/mcp-connections/{runs,health,rate-limit,drift}.ts`, provider probe methods |
| Bearer APIs | daemon run lifecycle, health result, usage/config projection routes |
| Daemon | tool lifecycle correlation, limiter, health cron, registry refresh |
| UI/Deck | connection warnings/usage, Deck remote usage types/components |
| Cron/config | registered provider-neutral health job, environment defaults |
| Docs | `docs/CAPABILITIES.md`, `daemon/README.md`, `DEPLOY.md`, `.env.example`, `AGENTS.md` |

## Verification

Automated:

- Run-row constraints and metadata-only serializer tests.
- Sentinel input/output/header/token values never reach a run row or log.
- Limiter ceiling/reset/connection scope and direct-effect sub-limit.
- Declined approval consumes no rate quota; executed preview/read does.
- One transient health failure leaves active; consecutive auth failures
  deactivate and notify once; recovery clears warning.
- Drift tests: added unknown restricted, removed selected disabled,
  schema-changed selected review-required, unchanged fingerprint no-op.
- Provider failure isolation: Dapta outage does not remove Composio and vice
  versa.
- Health cron registered exactly once and reload-safe.
- `npm run typecheck`, `npm test`, `npm test -w daemon`,
  `npm run i18n:lint`, `npm run build`.

Manual/live:

- Complete and record all thirteen steps above.
- Browser QA warning and usage states in both locales/themes.
- Push notification received on a controlled auth-failure test if owner
  devices are available.

## Cannot verify without owner/external state

- A real Dapta key/test workspace.
- A real notification subscription.
- A real Supabase migration/RLS round trip.

Those must be recorded distinctly in the status block. A missing owner device
may remain a known live gap; the valid-key read and remote approval smoke test
may not be waived because they prove the central integration contract.
