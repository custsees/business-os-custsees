# Phase 0 Research: Connection & Action Builder

**Feature**: `006-connection-action-builder`  
**Date**: 2026-08-09  
**Status**: Complete — no unresolved clarifications

## Research method

The design was checked against the validated feature specification, approved PRP 06, repository constitution, current migrations, App Router endpoints, Capabilities/Agent/Skill/Automation UI, daemon registry/tool server, chat proxy and Telegram ingress, Autonomy evidence flow, Guide tour engine, Deck inventory/graph, bilingual catalogs, and operational documentation. Decisions below describe the current-code seam being extended, the selected approach, and rejected alternatives.

## Decision 1 — User vocabulary and control-surface ownership

**Decision**: The product exposes **Connection** (where data may be sent) and **Action** (what outcome the agent may produce). Capabilities → Integrations is the only create/edit/test/activate/revoke surface. “Tool” remains an advanced/internal term. Guide teaches, chat hands off, Agent/Skill screens grant, Autonomy records evidence, and Deck observes.

**Rationale**: `CapabilitiesShell` already separates configuration from Deck observability, and `IntegrationsTab` already enforces that an actionable card must work today. A new tab or second CRUD surface would violate the repository's configure-vs-observe standard and make non-technical users learn an implementation noun.

**Alternatives considered**:

- Add a “Tools” or “Actions” Capabilities tab — rejected because it duplicates Integrations ownership and exposes runtime jargon.
- Create Actions through chat — rejected because chat is not a safe secret-entry or activation-confirmation boundary.
- Put CRUD in Deck — rejected because Deck is explicitly read-only observability.

## Decision 2 — Supabase authority and one-to-one v1 model

**Decision**: Store one Action and its one fixed Connection in `daemon_custom_actions`; store metadata-only attempts in `daemon_custom_action_runs`; add direct grants to `agent_fleet_config.custom_action_ids`. Both new tables are RLS-enabled with no browser policies and are accessed only by service-role server routes.

**Rationale**: The app already makes Supabase authoritative for `agent_fleet_config` and `daemon_skills`; the daemon keeps only the constitution's documented operational exceptions, including scheduler configuration, and never stores Action definitions or Connection secrets. A combined row enforces the initial one-Connection/one-Action product without introducing a premature reusable-credential abstraction.

**Alternatives considered**:

- Separate Connections and Actions tables in v1 — rejected as unnecessary normalization for a deliberately one-to-one launch scope.
- Store definitions or endpoints in daemon JSON — rejected by the constitution and multi-installation model.
- Add browser RLS policies — rejected because desktop and privileged owner/admin paths already require server-side service routes.

## Decision 3 — App-only authenticated encryption

**Decision**: Encrypt the complete endpoint URL in the app server with a stable, per-installation 32-byte base64 key and authenticated encryption (AES-256-GCM), using a fresh random IV and stored authentication tag for every write. Responses expose only `endpointConfigured` and a safe host label. Replacement is write-only; revoke clears encrypted fields.

**Rationale**: The endpoint commonly contains the credential. It must be recoverable for execution but never readable by browser, daemon, Deck, logs, or transcripts. Versioned envelope fields allow future rotation without weakening v1.

**Alternatives considered**:

- Hash the endpoint — rejected because outbound execution needs the original destination.
- Send the secret to the daemon — rejected because it would create secret-bearing config, cache, and transcript risks.
- Use a provider access token entered in headers — rejected from v1 because arbitrary authentication expands the security model substantially.
- Automated rotation now — rejected; replacement/retest is sufficient for v1, while key versioning preserves a future path.

## Decision 4 — Curated recipes plus a bounded advanced path

**Decision**: Ship Slack message, Discord message, Zapier trigger, Make trigger, n8n trigger, and Advanced Generic Webhook recipes. Inputs are a flat list of at most 20 unique `string | number | boolean` parameters. Templates are parsed structured values; tokens are allowed only in string values and query values. Unknown arguments and undeclared tokens are rejected.

**Rationale**: Recipes eliminate request-method/body work for common outcomes while preserving a useful advanced escape hatch. A flat schema maps cleanly to model tool input, UI chips/fields, samples, validation, and safe deterministic rendering.

**Alternatives considered**:

- Arbitrary JSON/text templates — rejected because they expose technical detail and create injection/escaping ambiguity.
- Nested schemas/arrays/files — deferred because they complicate both non-technical authoring and model reliability.
- Dynamic host/path tokens — rejected because the model must never control the network destination.
- One generic `call_webhook` action selector — rejected because individually named tools are easier for the model and clearer in transcripts/Deck.

## Decision 5 — Server-generated immutable Action identifiers

**Decision**: Generate snake_case Action ids from the friendly name, add deterministic collision suffixes, and reject any collision with static Business OS tools, SDK built-ins, delegation/question tools, or existing Actions. The id is immutable and absent from the default UI.

**Rationale**: The id becomes an MCP tool name, grant reference, transcript key, Skill tool id, and Autonomy evidence ref. Silent shadowing is both a reliability and privilege-boundary failure.

**Alternatives considered**:

- User-entered ids — rejected as technical and collision-prone.
- Mutable ids following display-name edits — rejected because it would break references/history.
- UUID MCP names — rejected because model selection and observability need meaningful stable names.

## Decision 6 — Hardened outbound transport with socket pinning

**Decision**: Use a server-only client built on Node `http`/`https` primitives. In production require HTTPS; reject URL credentials; normalize host; resolve all A/AAAA records; reject the destination if any answer is non-public; pin the request's lookup callback to a validated address while retaining the original hostname for Host/TLS verification; handle at most three redirects manually and repeat the full validation each time; enforce 30 seconds total and abort after 64 KiB streamed response.

**Rationale**: Existing `daemon/src/security.ts::validateUrl()` only checks literal strings and ordinary fetch follows redirects. Preflight DNS without pinning is vulnerable to rebinding. Node's request-level lookup hook allows the app to prove and use the same address without adding a second network library.

**Alternatives considered**:

- Reuse ordinary `fetch()` after URL validation — rejected because DNS and redirects can change the destination.
- Allow redirects automatically — rejected because every destination must be revalidated.
- Allow private/LAN endpoints — rejected for v1 due SSRF and installation-network access risk.
- Run outbound requests in the daemon — rejected because it would require the daemon to receive secrets/templates.

## Decision 7 — Treat provider responses as hostile, bounded text

**Decision**: Read response bytes as a bounded stream, decode to text only, redact exact endpoint echoes and recognized credential patterns in the app, label the result untrusted, and never execute/import it. The daemon's existing injection scanner observes the returned text but does not make the response trusted.

**Rationale**: A provider can reflect credentials, return oversized data, or return prompt-injection content. The result is useful as status/context, not executable code or authoritative instruction.

**Alternatives considered**:

- Return parsed provider JSON wholesale — rejected because shape/size/secrets are uncontrolled.
- Store response bodies for replay/Deck — rejected because metadata is sufficient and payload retention increases exposure.
- Trust curated providers — rejected because webhook targets and downstream automations remain customer-controlled.

## Decision 8 — Metadata-only deduplication and rolling limits

**Decision**: Insert a unique `invocation_id` run row in `pending` state before the network effect. A concurrent replay receives `invocation_in_progress`; a completed replay receives `duplicate_suppressed` with recorded status and does not send again. Limit normal calls to 30/Action/rolling five minutes and tests separately to 10/Action/rolling five minutes. Store no args, rendered body, endpoint, or response body.

**Rationale**: A database claim works across app instances and protects transport retries. Separate test limits prevent the setup UI from bypassing runtime limits. An ambiguous provider timeout must remain ambiguous because a response body is not retained and provider-level idempotency is not guaranteed.

**Alternatives considered**:

- In-memory limits/dedup — rejected because they fail across processes/restarts.
- Automatic retry after timeout — rejected because it can duplicate a real external effect.
- Claim business idempotency — rejected because launch providers do not share one idempotency contract.

## Decision 9 — Two authorization boundaries

**Decision**: The daemon scopes which dynamic tools are visible to the current Agent and propagates a trusted turn actor. The app execute route independently reloads the current active Action, Agent, equipped active Skills, and direct/Skill grants for every invocation. For an authenticated app-user actor it also reloads the current profile role and current access to the Agent. Telegram uses a distinct channel actor admitted by its existing daemon allowlist rather than pretending a Supabase identity mapping exists. Cron uses an explicit system actor, and delegated turns preserve whichever actor originated them.

**Rationale**: Daemon state may be stale during refresh/reload failures. A bearer token proves the caller is the installation daemon, not that a supplied `agentId` currently owns the external side effect or that the originating user's role still permits that Agent. The app chat proxy, not browser input, introduces the authenticated user id; the app resolves the current role rather than trusting a submitted role string.

**Alternatives considered**:

- Trust the daemon's `agentId` and allowlist — rejected because stale or forged state would cross the effect boundary.
- Trust a submitted role string — rejected because it can be stale or forged; app-user turns carry an authenticated user id and the app resolves current access, Telegram carries an already-allowlisted channel actor, and cron uses an explicit system actor.

## Decision 10 — Static tools and custom Actions are separate grant axes

**Decision**: Preserve `tools: null` as unrestricted static built-ins only. Direct custom grants live in `customActionIds`. Skill tool lists may contain installed Action ids. Registry resolution must keep `resolvedSkillToolIds` separate from the optional static tool declaration so Skill-derived Actions still resolve when static tools are unrestricted.

Effective tools are:

```text
static built-ins allowed by existing tools semantics
∪ active direct customActionIds
∪ active Action ids in equipped active Skills
∪ delegation tool when canDelegateTo is non-empty
```

**Rationale**: Current `registry-core.ts` sets `resolvedToolIds` to `undefined` when `e.tools` is absent and therefore discards the explicit Skill union because all current Skill tools are already included in unrestricted static access. Reusing that behavior for Actions would either erase valid Skill grants or make unrestricted mean all external effects.

**Alternatives considered**:

- Put direct Action ids in `agent.tools` — rejected because null semantics would become dangerous and UI would mix internal/static with external effects.
- Make unrestricted include every Action — rejected because existing agents would gain new external side effects without consent.
- Require a direct grant even when a Skill grants the Action — rejected because it defeats reusable Skills and creates duplicate permission truth.

## Decision 11 — Public Action catalog fetch order and offline behavior

**Decision**: On daemon cold load and refresh, fetch active public Actions first, then Skills, then fleet rows, then compute effective grants. Cache only `{id,name,description,provider,inputParams}`. On refresh failure keep the current in-memory public catalog, and on cold boot use the public cache if available. Cached presence is discovery-only: execution always calls the app, which validates the current Action definition and actor authorization and fails closed when current state cannot be obtained.

**Rationale**: Skills and fleet rows can reference Action ids, so the active Action namespace must exist before grant resolution. This mirrors existing remote/cache discipline without creating a secret-bearing local fallback.

**Alternatives considered**:

- Fetch fleet first and reconcile later — rejected because one reload could expose inconsistent grants.
- Cache request templates/endpoints for offline execution — rejected by the app-owned effect boundary.
- Drop all Action definitions on transient refresh failure — rejected because it causes avoidable next-turn drift; current public state is safe to retain while execution remains live-checked.

## Decision 12 — One dynamic MCP tool per Action, built per turn

**Decision**: Convert every effective public Action schema to a Zod-backed SDK tool named with its Action id. `createBusinessOsServer()` accepts the current Agent's dynamic tools plus `{agentId, source, actor}` and returns a fresh server per turn, preserving the concurrency fix already documented in `tools/index.ts`. Handlers generate invocation ids and call the app execute contract through the existing authenticated client. App chat uses a user actor, Telegram uses a channel actor after its allowlist check, and scheduler turns pass `source='cron'` with a system actor explicitly. Ephemeral synthesis/Deck Recall receives an empty Action definition list regardless of Agent grants so that the observability surface remains read-only.

**Rationale**: The current engine already creates one MCP server per turn to avoid shared server state across concurrent crons. Extending the factory is the natural seam and preserves meaningful tool names for model selection and Deck usage.

**Alternatives considered**:

- Global dynamic server singleton — rejected due existing concurrency hazard.
- Rebuild/restart daemon after activation — rejected because current registry reload already supports hot fleet/Skill changes.
- Generic dispatcher tool — rejected for model selection, transcript clarity, and grant granularity.

## Decision 13 — Direct and bundled activation are different honest flows

**Decision**: Direct Integrations activation creates/grants only the Action. Job/chat-originated activation may also create/reuse one generated Skill, equip it or apply direct grants, prepare one disabled cron, and link Action evidence. Database-owned changes occur in one restricted transaction; cron creation/enabling and daemon reload are staged with explicit per-artifact results.

**Rationale**: Supabase and `crons.json` cannot participate in one transaction. Creating ceremonial Skills/crons for every direct Action would add noise. Disabled-first scheduling prevents a partial activation from running prematurely.

**Alternatives considered**:

- Pretend the whole bundle is atomic — rejected because the scheduler is a separate disk-backed subsystem.
- Enable cron before database activation — rejected because it could run without grants/current Action.
- Always generate a Skill — rejected when a direct grant is the simpler truthful artifact.
- Roll back a successfully activated on-demand Action if cron enabling fails — rejected; retain usable work and report “schedule needs attention.”

## Decision 14 — Shared friendly schedule builder

**Decision**: Extract a `ScheduleBuilder` used by Action setup and existing Automation create/edit UI. Default controls cover daily, weekdays, weekly, monthly, day, local time, and visible installation timezone. Generated expression stays hidden; advanced custom expression remains validated and optional.

**Rationale**: Existing cron forms expose raw schedule syntax. A second non-technical scheduler only inside Actions would leave the harness inconsistent and force users to relearn scheduling when they follow a contextual exit.

**Alternatives considered**:

- Keep raw cron in Automations — rejected by the alignment requirement.
- Store a second schedule representation — rejected; the shared builder compiles to the existing scheduler contract.
- Auto-enable bundled schedules — rejected because recurring external effects require separate confirmation.

## Decision 15 — Safe chat/job handoff and inbound secret defense

**Decision**: Chat may recommend a recipe and link to `/capabilities?tab=integrations&setup=action` with capped non-secret intent only. Known Slack/Discord/Zapier/Make webhook shapes are detected before browser send, app-proxy forwarding, Telegram/channel persistence, and diagnostic logging; recognized values are replaced with a redaction marker and the owner is sent to Connections. Generic URLs remain a documented detection limitation.

**Rationale**: The repo already uses `useAskAgent()` and query-param drafts that never auto-send. Layered ingress guards protect ordinary mistakes without claiming impossible universal secret detection.

**Alternatives considered**:

- A new secret-bearing SSE QuestionCard — rejected because it expands the chat protocol and persistence surface.
- Rely only on system-prompt instructions — rejected because users and channels can still submit a secret before the model sees it.
- Block every high-entropy URL — rejected because it would break legitimate chat links and produce excessive false positives.

## Decision 16 — Preserve current cross-surface boundaries

**Decision**:

- Agent and Skill editors get a separate searchable Connected Actions picker plus drift warnings.
- Autonomy lists known active Actions as selectable display “Actions” persisted as `linked_kind='tool'`, while retaining manual tool/API evidence and never auto-marking live.
- Guide adds Skill, Action, Connection and a role-gated non-mutating `connect-an-action` tour using literal anchors.
- Deck adds safe Action nodes, Agent→Action and Skill→Action links, counts/provenance/failures, and deep links to Integrations; no mutation.
- MCP copy explains internal built-ins + connected Actions versus unsupported external MCP servers.

**Rationale**: These are the current product contracts documented in `CAPABILITIES.md`, `AUTONOMY-MAP.md`, `GUIDE.md`, and `COMMAND-DECK.md`. The feature should extend their vocabulary and data, not redraw their responsibilities.

**Alternatives considered**:

- New Action library inside Deck — rejected as a second control plane.
- Store a new Autonomy evidence kind `action` — rejected because `tool` is the stable database/runtime kind and “Action” is display vocabulary.
- Remove manual tool evidence once Actions are searchable — rejected because code-defined tools have no Action row.

## Decision 17 — Installation readiness and credential status

**Decision**: Add app-side `CUSTOM_ACTIONS_ENCRYPTION_KEY` readiness to the existing Credentials response/group. When absent/invalid, safe Action inventory remains readable but add/replace/test/activate/execute are blocked. Documentation requires a unique key per installation and backup/restore alongside other installation secrets.

**Rationale**: The key is consumed only by the app, so daemon credential status cannot truthfully report it. Read-only degradation lets an owner diagnose an installation without risking new writes.

**Alternatives considered**:

- Hide the entire feature when the key is missing — rejected because “not configured” is useful and distinct from “not installed.”
- Generate/rotate a key automatically at runtime — rejected because ephemeral or changed keys would strand existing encrypted Connections.

## Decision 18 — Test strategy and live-verification honesty

**Decision**: Use pure/unit tests for crypto, schemas, public-field secret rejection, template rendering, safe network behavior, grant/actor truth tables, state transitions, setup params, recipes, schedule conversion, Guide layout/anchors, Deck graph, and Autonomy evidence. Use route/contract tests for authorization and secret-free projections; daemon tests for load order, dynamic tools, cron source, synthesis exclusion, reload, and offline behavior. Retain a manual matrix for real provider effects, genuine member role, browser accessibility/themes/locales, live Supabase migration/RLS, and Tauri/server packaging. Run SC-001/007/011/015 only through the specification's 20-participant protocol and leave them unverified when that cohort is unavailable.

**Rationale**: The repo has both Vitest and daemon Node tests but no full browser harness. The standing project convention is to prove contracts automatically and explicitly report live paths that the environment cannot exercise.

**Alternatives considered**:

- Treat build/typecheck as sufficient — rejected because the highest risks are authorization, secret leakage, SSRF, and state-machine behavior.
- Claim mocked provider tests prove live Slack/Zapier behavior — rejected because setup/test effects and provider policies are external.

## Resolved unknowns

| Topic | Resolution |
|---|---|
| Feature home | Existing Integrations tab; no new tab |
| Providers | Slack, Discord, Zapier, Make, n8n, Generic |
| Secret boundary | App-only authenticated encryption; write-only APIs |
| Grant semantics | Separate direct Action ids plus Skill-derived active Action ids |
| Unrestricted agent semantics | All static tools, zero custom Actions without explicit grant |
| Dynamic tool shape | One named tool per Action, fresh server per turn |
| Outbound client | Node request primitives with DNS validation and pinned lookup |
| Idempotency | Invocation claim protects transport replay only |
| Activation atomicity | DB transaction plus staged disabled cron/reload/enable |
| Scheduling | Shared friendly builder, raw expression advanced only |
| Autonomy kind | Persist `tool`, display Action, preserve manual tool/API |
| Chat creation | Safe non-secret handoff only; no chat create/activate tool |
| Offline behavior | Public catalog may remain; execution and mutations fail closed |
| Runtime actor | Authenticated app user, allowlisted Telegram channel actor, or explicit cron system actor; delegated turns preserve origin |
| Synthesis behavior | Empty connected-Action catalog; Deck Recall remains read-only |
| Scheduler authority | `crons.json` owns executable cron configuration under the constitution's operational exception; Supabase stores provenance only |
| Usability measures | Minimum 20-person non-secret protocol; never inferred from developer testing |
| Localization/accessibility | Both locales/themes/widths plus keyboard/focus/screen reader |

There are no remaining planning questions blocking Phase 1 design.
