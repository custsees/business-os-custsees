# Tasks: Connection & Action Builder

**Input**: Design documents from `specs/006-connection-action-builder/`

**Prerequisites**: `plan.md`, `spec.md`, `research.md`, `data-model.md`, `contracts/`, `quickstart.md`

**Tests**: Required. The specification and quickstart define security, authorization, contract, lifecycle, daemon, cross-surface, accessibility, and live acceptance tests. Within each story, write the listed tests first and confirm they fail for the intended missing behavior before implementation.

**Organization**: Tasks are grouped by user story. Shared security/storage primitives are foundational because every story depends on the same write-only Connection boundary and Action identity.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel because it targets different files and does not depend on another incomplete task in the same group.
- **[Story]**: Maps the task to a user story from `spec.md`.
- Every implementation task names the exact file or directory it changes.

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Establish the feature boundaries and configuration surface without changing runtime behavior.

- [X] T001 Create the custom-actions browser-safe feature skeleton and exported types in `src/features/custom-actions/types.ts`, `src/features/custom-actions/index.ts`, and `src/features/custom-actions/{components,hooks,lib}/`
- [X] T002 [P] Create the server-only custom-actions module boundary with a `server-only` guard in `src/lib/custom-actions/index.ts` and empty module files named in `plan.md`
- [X] T003 [P] Add documented app-only `CUSTOM_ACTIONS_ENCRYPTION_KEY` configuration with safe generation/backup comments in `.env.example`
- [X] T004 [P] Add daemon public-cache path/config plumbing without secret fields in `daemon/src/config.ts` and `daemon/.env.example`
- [X] T005 Confirm baseline commands pass before feature code and record any pre-existing failures in `specs/006-connection-action-builder/quickstart.md`

**Checkpoint**: Feature directories and environment contract exist; no user-visible or runtime behavior has changed.

---

## Phase 2: Foundational Security and Storage (Blocking Prerequisites)

**Purpose**: Build the shared schema, cryptography, safe rendering, transport, persistence, and secret-detection primitives required by every user story.

**⚠️ CRITICAL**: No user-story implementation begins until this phase is complete and its tests pass.

### Tests first

- [X] T006 [P] Add strict Action/input/recipe schema tests covering 20-input limit, primitive types, names, samples, methods, unknown args, and reserved fields in `src/lib/custom-actions/schema.test.ts`
- [X] T007 [P] Add encryption tests for round-trip, random IVs, invalid/missing key, authentication failure, key version, and sanitized errors in `src/lib/custom-actions/crypto.test.ts`
- [X] T008 [P] Add structured-template tests for typed token substitution, embedded tokens, undeclared tokens, object-key tokens, query values, and destination immutability in `src/lib/custom-actions/template.test.ts`
- [X] T009 [P] Add outbound-safety tests for IPv4/IPv6 ranges, mixed DNS answers, pinned lookup, redirects, URL credentials, HTTPS enforcement, timeout, 64-KiB cap, and redaction in `src/lib/custom-actions/safe-fetch.test.ts`
- [X] T010 [P] Add known-provider webhook detection/rejection tests for Slack, Discord, Zapier, Make, false positives, generic limitations, and every public Action/Skill/schedule metadata field named by FR-087 in `src/lib/custom-actions/secrets.test.ts`
- [X] T011 [P] Add lifecycle-state, definition-version, test-validity, and public-projection tests in `src/lib/custom-actions/state.test.ts` and `src/lib/custom-actions/projection.test.ts`

### Implementation

- [X] T012 Add the idempotent Actions/runs/grants schema including source/actor invariants, RLS-without-browser-policies, indexes, trigger, constraints, and restricted activation function in `supabase/migrations/20260809020000_daemon_custom_actions.sql`
- [X] T013 Implement shared Zod schemas, stable error codes, input limits, provider/method enums, trusted user/channel/system actor shapes, FR-087 public-field secret rejection, and secret/public TypeScript projections in `src/lib/custom-actions/schema.ts`
- [X] T014 Implement versioned AES-256-GCM encryption, key readiness checks, write-only envelope handling, and sanitized failures in `src/lib/custom-actions/crypto.ts`
- [X] T015 Implement parsed JSON/query token validation and one-pass typed rendering in `src/lib/custom-actions/template.ts`
- [X] T016 Implement public-address classification and DNS-resolution helpers, including IPv4-mapped IPv6 and mixed-answer rejection, in `src/lib/custom-actions/network.ts`
- [X] T017 Implement the Node-only pinned outbound client with manual redirect revalidation, 30-second total timeout, 64-KiB stream cap, response redaction, and untrusted-text result in `src/lib/custom-actions/safe-fetch.ts`
- [X] T018 Implement shared known-provider secret detection, exact-value redaction, safe markers, and non-secret diagnostic helpers in `src/lib/custom-actions/secrets.ts`
- [X] T019 Implement immutable Action-id generation and complete reserved-id collision checks in `src/lib/custom-actions/ids.ts`
- [X] T020 Implement derived lifecycle state, definition-change classification, activation readiness, and allowlisted public projections in `src/lib/custom-actions/state.ts` and `src/lib/custom-actions/projection.ts`
- [X] T021 Run the foundational unit suites and `npm run typecheck`; fix only feature-related failures in `src/lib/custom-actions/` and `supabase/migrations/20260809020000_daemon_custom_actions.sql`

**Checkpoint**: Secrets can be encrypted/decrypted only server-side; Action definitions can be validated/rendered; outbound execution cannot escape public fixed destinations; schema is ready for service-role APIs.

---

## Phase 3: User Story 1 — Connect a Useful External Action (Priority: P1) 🎯 MVP

**Goal**: An owner/admin completes a provider recipe, enters a write-only Connection, runs a real minimal test, reviews a direct Agent grant, activates, and uses one individually named Action.

**Independent Test**: Give a representative non-technical owner a disposable provider webhook and ask them to activate “Send leadership update” for Operator. They must finish within five minutes without Advanced controls, and Operator must receive the Action on the next turn while an ungranted Agent does not.

### Tests first

- [X] T022 [P] [US1] Add recipe catalog tests for all six providers, fixed request shapes, host rules, samples, and send-only limitations in `src/features/custom-actions/lib/recipes.test.ts`
- [X] T023 [P] [US1] Add owner/admin management contract tests for safe list/create/detail/test/activate responses, FR-087 secret rejection from every public metadata category without value echo, and member denial in `src/app/api/settings/actions/actions-routes.test.ts`
- [X] T024 [P] [US1] Add execution tests for invocation claim, user/channel/system actor-source invariants, current-schema revalidation against cached callers, normal/test rate windows, argument validation, safe fetch delegation, metadata-only rows, and duplicate suppression in `src/lib/custom-actions/execute.test.ts`
- [X] T025 [P] [US1] Add public daemon-config contract tests proving active safe fields only and sentinel-secret exclusion in `src/app/api/openclaw/custom-actions-config/route.test.ts`
- [X] T026 [P] [US1] Add daemon public Action parser/cache tests proving malformed-entry rejection and zero secret/template/cache fields in `daemon/test/custom-actions-config.test.ts`
- [X] T027 [P] [US1] Add daemon dynamic-tool tests for one strict named tool per Action, app execute payload with preserved actor/source, unique invocation id, untrusted result, per-turn MCP isolation, explicit scheduler cron context, delegated user/channel preservation, and zero synthesis/Deck Recall Action tools in `daemon/test/custom-actions-tools.test.ts`
- [X] T028 [P] [US1] Add direct-grant registry tests for restricted/unrestricted static tools, active/inactive Actions, qualification, deduplication, and next-turn reload in `daemon/test/custom-actions-registry.test.ts`
- [X] T029 [P] [US1] Add setup-flow state tests for default disclosure, real-test gate, current-version review, direct activation, and plaintext clearing in `src/features/custom-actions/lib/setup-state.test.ts`

### Server and runtime implementation

- [X] T030 [US1] Implement service-role Action list/create/detail queries with FR-087 public-field rejection and explicit safe column projections in `src/lib/custom-actions/repository.ts`
- [X] T031 [US1] Implement metadata-only invocation claiming, actor-source validation, current app-user role/Agent access resolution, trusted Telegram channel handling without fabricated profile mapping, cron system authorization, rolling limits, live direct-grant authorization, current-schema validation, render/fetch/finalize, and safe results in `src/lib/custom-actions/execute.ts`
- [X] T032 [US1] Implement direct activation validation and restricted database-function invocation in `src/lib/custom-actions/activation.ts`
- [X] T033 [US1] Implement owner/admin `GET/POST /api/settings/actions` in `src/app/api/settings/actions/route.ts`
- [X] T034 [US1] Implement owner/admin safe detail and display-only update support in `src/app/api/settings/actions/[id]/route.ts`
- [X] T035 [US1] Implement the real current-version setup test route in `src/app/api/settings/actions/[id]/test/route.ts`
- [X] T036 [US1] Implement direct-grant activation, daemon reload signaling/verification, and honest structured success or reload-pending response in `src/app/api/settings/actions/[id]/activate/route.ts`
- [X] T037 [P] [US1] Implement bearer-only active public definitions in `src/app/api/openclaw/custom-actions-config/route.ts`
- [X] T038 [US1] Implement bearer-only app-owned runtime execution in `src/app/api/openclaw/custom-actions/execute/route.ts`
- [X] T039 [US1] Thread nullable/no-backfill `customActionIds` through Agent create/read/update/select/seed paths and signal daemon reload after every successful direct-grant mutation in `src/app/api/settings/agents/route.ts`, `src/app/api/settings/agents/[id]/route.ts`, `src/app/api/openclaw/agents-config/route.ts`, and `src/lib/agent-fleet-seed.ts`
- [X] T040 [US1] Implement public Action fetch/parse/cache with safe-only serialization in `daemon/src/agent/custom-actions-config.ts`
- [X] T041 [US1] Refactor registry core to preserve declared static ids, resolved Skill ids, direct Action ids, and effective Action ids separately in `daemon/src/agent/registry-core.ts`
- [X] T042 [US1] Implement Action-first→Skill→fleet load order, coherent publish, discovery-only warm-refresh retention/public cache fallback, and registry getters while preserving app-owned current-definition authorization in `daemon/src/agent/registry.ts` and `daemon/src/agent/agents-config.ts`
- [X] T043 [US1] Implement strict dynamic SDK Action tool construction and authenticated app execution wrapper in `daemon/src/agent/custom-actions.ts`
- [X] T044 [US1] Extend the per-turn MCP factory and qualification/category metadata for dynamic Actions in `daemon/src/agent/tools/index.ts`
- [X] T045 [US1] Pass trusted `{agentId, source, actor}` and effective Action definitions into ordinary/delegated MCP turns, preserve the originating user or channel actor across delegation, pass explicit cron/system context from `daemon/src/scheduler/run-job.ts`, and force empty Action definitions for ephemeral synthesis/Deck Recall in `daemon/src/agent/engine.ts` and `daemon/src/scheduler/run-job.ts`
- [X] T046 [US1] Extend `GET /agents/config` with safe Action catalog/category and effective tool visibility in `daemon/src/http/routes/agents.ts`

### UI implementation

- [X] T047 [P] [US1] Implement the six recipe definitions, provider instructions/limitations keys, default samples, and Advanced boundaries in `src/features/custom-actions/lib/recipes.ts`
- [X] T048 [P] [US1] Implement typed management/test/activation state and fetch actions in `src/features/custom-actions/hooks/useCustomActions.ts`
- [X] T049 [US1] Implement `ConnectedActionsSection`, `ActionCard`, `ActionSetupFlow`, and `ActionReviewScreen` and mount them before the backlog grid in `src/features/custom-actions/components/` and `src/features/capabilities/components/tabs/IntegrationsTab.tsx`
- [X] T050 [US1] Add all US1 recipe/setup/test/review/activation/empty/offline strings in `src/messages/es.json` and `src/messages/en.json`
- [X] T051 [US1] Add app-owned encryption-key configured status and disable unsafe mutations when unavailable in `src/app/api/capabilities/credentials/route.ts` and `src/features/capabilities/components/tabs/CredentialsTab.tsx`
- [X] T052 [US1] Update internal MCP copy and derive count from static tools plus active Actions in `src/features/capabilities/components/tabs/McpTab.tsx`
- [ ] T053 [US1] Run US1 tests, app/daemon typechecks, i18n lint, and the direct recipe quickstart; record live-provider limitations in `specs/006-connection-action-builder/quickstart.md`

**Checkpoint**: MVP direct setup is fully functional and independently demonstrable with one disposable provider endpoint.

---

## Phase 4: User Story 2 — Keep Secrets and Permissions Safe (Priority: P1)

**Goal**: Prove zero secret disclosure and enforce current direct or Skill-derived grants across owner/admin/member, chat, daemon, and runtime paths.

**Independent Test**: Exercise a sentinel Connection through every management/runtime/error/observability path and the full role/grant truth table; find zero secret matches and zero unauthorized external effects.

### Tests first

- [X] T054 [P] [US2] Expand the complete direct/Skill-derived/unrestricted/inactive/missing grant truth table and prove synthesis receives zero connected Actions in `daemon/test/custom-actions-registry.test.ts`
- [X] T055 [P] [US2] Add app final-authorization tests for live Agent, active equipped Skill, direct-vs-Skill union, current owner/admin/member access, access removal before invocation, allowlisted Telegram channel context, delegated actor preservation, cron system actor, invalid actor/source combinations, stale daemon request, and revoked/disabled Action in `src/lib/custom-actions/authorization.test.ts`
- [X] T056 [P] [US2] Add Agent/Skill API validation, per-grant-mutation reload signaling, reload-pending, and drift tests, including daemon-offline Supabase fallback and no-backfill behavior, in `src/lib/agent-fleet-validation.test.ts` and `src/app/api/settings/skills/skills-actions.test.ts`
- [X] T057 [P] [US2] Add member-exposure review tests using live `visible_to_roles` and acknowledgement invalidation in `src/lib/custom-actions/activation.test.ts`
- [X] T058 [P] [US2] Add web composer/app-proxy/Telegram secret-ingress tests proving pre-forward/pre-persistence redaction and ordinary-URL allowance in `src/features/chat/lib/connection-secret-guard.test.ts` and `daemon/test/webhook-secret-guard.test.ts`
- [X] T059 [P] [US2] Add sentinel rejection/negative-serialization tests across every FR-087 public metadata field, management, runtime, Agent/Skill capabilities, daemon cache, Deck-shaped metadata, and errors in `src/lib/custom-actions/secret-leak.test.ts`

### Implementation

- [X] T060 [US2] Implement reusable current user/channel/system actor handling, app-user Agent-access checks, and direct-or-equipped-active-Skill grant resolution in `src/lib/custom-actions/authorization.ts` and call it for every execution in `src/lib/custom-actions/execute.ts`
- [X] T061 [US2] Extend tool allowlist validation to static ids plus installed Actions with strict Supabase fallback when daemon is offline in `src/lib/agent-fleet-validation.ts`
- [X] T062 [US2] Update custom Skill create/edit/delete routes to reject recognized Connection secrets from public Skill metadata, validate Action ids, signal daemon reload after every successful Action-grant mutation, and return safe active/drift metadata in `src/app/api/settings/skills/route.ts` and `src/app/api/settings/skills/[id]/route.ts`
- [X] T063 [US2] Update `create_skill` validation to accept existing active Actions but never create/connect them in `src/app/api/openclaw/action/route.ts` and `daemon/src/agent/tools/skills-admin.ts`
- [X] T064 [US2] Implement separate searchable Connected Actions grants and drift links in Agent forms/details using `src/features/custom-actions/components/ConnectedActionsPicker.tsx` and `src/features/agents-admin/`
- [X] T065 [US2] Implement separate searchable Action grants, provider summaries, and inactive-reference drift in `src/features/skills-admin/`
- [X] T066 [US2] Enforce member-exposure acknowledgement from live Agent role visibility and stale it after audience changes in `src/lib/custom-actions/activation.ts` and `src/app/api/settings/actions/[id]/activate/route.ts`
- [X] T067 [US2] Add shared recognized-webhook blocking before web send/app proxy forwarding and inject the authenticated app user id into trusted daemon turn context in `src/features/chat/components/ChatPanel.tsx`, `src/features/chat/hooks/useChat.ts`, and `src/app/api/chat/stream/route.ts`
- [X] T068 [US2] Add defense-in-depth webhook redaction before Telegram/channel logging or turns and create an explicit Telegram channel actor only after the existing allowlist check, without inventing a Supabase profile mapping, in `daemon/src/security.ts` and `daemon/src/channels/telegram/handlers.ts`
- [X] T069 [US2] Add agent security guidance to never request webhook secrets and to use the Integrations handoff in `daemon/src/security-preamble.ts` and `daemon/src/agent/system-prompt.ts`
- [X] T070 [US2] Add US2 grant/member/secret/drift copy in both catalogs in `src/messages/es.json` and `src/messages/en.json`
- [ ] T071 [US2] Run the authorization matrix and sentinel-secret audit from `specs/006-connection-action-builder/quickstart.md`; fix feature leaks and document any live member/channel gap there

**Checkpoint**: Management and runtime authority are distinct, unrestricted static access never grants Actions, Skill grants work, and recognized/seated secrets do not cross public boundaries.

---

## Phase 5: User Story 4 — Schedule the Action Without Cron Expertise (Priority: P2)

**Goal**: Provide one reusable plain-language schedule builder for Actions and existing Automations, with advanced syntax optional.

**Independent Test**: Configure “every Friday at 4 PM” from both Action setup and Automation editing and confirm identical local-time review/output with the bundled cron initially disabled.

### Tests first

- [X] T072 [P] [US4] Add preset↔expression conversion tests for daily, weekdays, weekly, monthly, timezone, and invalid/custom expressions in `src/features/cron/lib/schedule-builder.test.ts`
- [X] T073 [P] [US4] Add schedule-builder interaction/state tests for default disclosure, Advanced mode, validation, and round-trip editing in `src/features/cron/components/ScheduleBuilder.test.ts`

### Implementation

- [X] T074 [US4] Implement pure schedule preset parsing/formatting and human-readable review helpers in `src/features/cron/lib/schedule-builder.ts`
- [X] T075 [US4] Implement accessible shared presets/day/time/timezone/Advanced UI in `src/features/cron/components/ScheduleBuilder.tsx`
- [X] T076 [US4] Replace raw default schedule inputs with `ScheduleBuilder` in `src/features/cron/components/NewCronJobModal.tsx` and `src/features/cron/components/CronJobDetailModal.tsx`
- [X] T077 [US4] Integrate the same builder and human-readable schedule summary into `src/features/custom-actions/components/ActionSetupFlow.tsx` and `ActionReviewScreen.tsx`
- [X] T078 [US4] Add schedule-builder and review strings to `src/messages/es.json` and `src/messages/en.json`
- [ ] T079 [US4] Run schedule unit/UI tests and both scheduling quickstart paths from `specs/006-connection-action-builder/quickstart.md`

**Checkpoint**: Action and Automation scheduling share one non-technical model and advanced users retain validated custom expressions.

---

## Phase 6: User Story 3 — Resume a Job or Chat Request Needing a Connection (Priority: P2)

**Goal**: Preserve non-secret outcome context from chat/Autonomy, optionally assemble Skill/schedule/evidence, activate idempotently, and return to the original work.

**Independent Test**: Start “send a weekly leadership summary” from an Autonomy job with no Connection, complete protected setup, activate Skill + disabled-first schedule + Action evidence, retry, and resume the same job/chat without duplicates or restating intent.

### Tests first

- [X] T080 [P] [US3] Add setup-query allowlist/capping/stale-id/secret-parameter rejection tests in `src/features/custom-actions/lib/setup-params.test.ts`
- [X] T081 [P] [US3] Add activation coordinator tests for schedule-preparation failure, DB rollback, reload failure, enable failure, same-key retry, and different-plan conflict in `src/lib/custom-actions/activation.test.ts`
- [X] T082 [P] [US3] Add transactional bundle contract tests for generated Skill, equip/direct grant, evidence-without-live, and set semantics in `src/lib/custom-actions/activation-rpc.test.ts`
- [X] T083 [P] [US3] Add bilingual job-brief tests for existing capability, missing Connection, and genuine custom-code cases in `src/features/autonomy/lib/job-brief.test.ts`
- [X] T084 [P] [US3] Add continuation-link tests proving correct destination, editable-unsent chat draft, and absence of secret/sample/template data in `src/features/custom-actions/lib/continuations.test.ts`

### Implementation

- [X] T085 [US3] Implement safe allowlisted setup query parsing and internal return-token handling in `src/features/custom-actions/lib/setup-params.ts`
- [X] T086 [US3] Implement staged validation→disabled-cron→DB transaction→reload verification→optional-enable orchestration with structured results in `src/lib/custom-actions/activation.ts`
- [X] T087 [US3] Extend activation route parsing/response for generated Skill, schedule, origin job, idempotency, and `200/207` results in `src/app/api/settings/actions/[id]/activate/route.ts`
- [X] T088 [US3] Add deterministic disabled-first cron prepare/reuse/enable/pause helpers through existing scheduler contracts, preserving `crons.json` as the constitution-authorized schedule authority and Supabase as provenance only, in `src/lib/custom-actions/cron-coordinator.ts` and `src/lib/cron-daemon-proxy.ts`
- [X] T089 [US3] Validate known Action `tool` evidence while preserving manual code-tool/API behavior in `src/app/api/openclaw/action/route.ts`
- [X] T090 [US3] Update bilingual Autonomy job briefs to generate safe missing-Connection handoffs and resume instructions in `src/features/autonomy/lib/job-brief.ts`
- [X] T091 [US3] Read setup/origin context in the wizard, render one bundle review, and resume partial/completed activation in `src/features/custom-actions/components/ActionSetupFlow.tsx` and `ActionReviewScreen.tsx`
- [X] T092 [US3] Implement context-preserving exits using existing unsent-draft behavior in `src/features/custom-actions/lib/continuations.ts`, `src/shared/hooks/useAskAgent.ts`, and related Action result components
- [X] T093 [US3] Add US3 handoff/bundle/partial/continuation strings in `src/messages/es.json` and `src/messages/en.json`
- [ ] T094 [US3] Run bundle failure injection, retry-idempotency, and job/chat resume scenarios from `specs/006-connection-action-builder/quickstart.md`

**Checkpoint**: Missing Connections become safe resumable setup work; optional artifacts assemble honestly and retry without duplication.

---

## Phase 7: User Story 5 — Manage Lifecycle, Failures, and Drift Honestly (Priority: P2)

**Goal**: Support replace/disable/revoke/delete/retest/recover flows and show consistent truthful state across dependent surfaces.

**Independent Test**: Move one Action through every supported lifecycle/failure state, including daemon offline and partial cron pause, and confirm Integrations, Agents, Skills, schedules, Autonomy, and Deck-shaped metadata agree on state and recovery.

### Tests first

- [X] T095 [P] [US5] Add PATCH invalidation, display-only edit, reload signaling, and reload-pending tests in `src/app/api/settings/actions/action-update.test.ts`
- [X] T096 [P] [US5] Add soft-disable/revoke/hard-delete blocker and reload signaling tests for Agent, Skill, cron, and Autonomy dependencies in `src/app/api/settings/actions/action-delete.test.ts`
- [X] T097 [P] [US5] Add activation/disable/revoke/definition-edit/direct-grant/Skill-grant reload assertions plus reloadPending/cronPausePending/offline/partial state tests in `src/lib/custom-actions/lifecycle.test.ts`
- [X] T098 [P] [US5] Add inventory filtering/search/state-priority tests in `src/features/custom-actions/lib/inventory.test.ts`

### Implementation

- [X] T099 [US5] Complete execution-affecting PATCH invalidation, optimistic version conflict, safe replacement, disable, dependency-aware hard delete, and per-success daemon reload signaling with honest pending results in `src/app/api/settings/actions/[id]/route.ts`
- [X] T100 [US5] Implement revoke clearing, definition increment, immediate disable, cron pause attempt, daemon reload signaling, and reload-pending result in `src/app/api/settings/actions/[id]/revoke/route.ts`
- [X] T101 [US5] Implement shared dependency/drift inspection across Agent grants, Skill tools, generated cron, and Autonomy evidence in `src/lib/custom-actions/dependencies.ts`
- [X] T102 [US5] Implement lifecycle and safe last-test/last-use cards, search, filters, management controls, confirmation/focus restoration, and recovery guidance in `src/features/custom-actions/components/ConnectedActionsSection.tsx` and `ActionCard.tsx`
- [X] T103 [US5] Surface consistent inactive/revoked/missing Action drift with Integrations deep links in `src/features/agents-admin/`, `src/features/skills-admin/`, and `src/features/cron/components/`
- [X] T104 [US5] Return and render distinct daemon-offline, key-missing, reload-pending, cron-pause-pending, rate-limit, ambiguous-delivery, and partial-activation states in `src/features/custom-actions/hooks/useCustomActions.ts` and `src/features/custom-actions/components/`
- [X] T105 [US5] Add complete lifecycle/failure/recovery strings and semantic status announcements to `src/messages/es.json` and `src/messages/en.json`
- [ ] T106 [US5] Run the lifecycle/drift/offline matrix from `specs/006-connection-action-builder/quickstart.md` and record any runtime-dependent gap

**Checkpoint**: Every lifecycle operation is recoverable, dependencies never disappear silently, and partial/offline conditions are not reported as success.

---

## Phase 8: User Story 6 — Learn the Model and Move Freely (Priority: P3)

**Goal**: Teach Agent→Skill→Action→Connection consistently and provide a guarded, non-mutating tour into the real setup flow.

**Independent Test**: Run the concept map and `connect-an-action` in both locales as owner/admin/member, follow cross-surface links, and confirm vocabulary/permissions remain consistent and the tour performs no write.

### Tests first

- [X] T107 [P] [US6] Extend concept node/edge/layout tests for Skill, Action, Connection, capability category, readable dimensions, and Action→Evidence in `src/features/guide/lib/concept-layout.test.ts`
- [X] T108 [P] [US6] Extend tour anchor/gating/progress tests for literal unique anchors, owner/admin whole-tour gate, safe unknown link, and no automatic mutation in `src/features/guide/lib/anchors.test.ts`, `step-gating.test.ts`, and `tour-progress.test.ts`
- [X] T109 [P] [US6] Add bilingual concept/tour message-key parity assertions in `src/features/guide/lib/anchors.test.ts`

### Implementation

- [X] T110 [US6] Add `skill`, `action`, and `connection` concept ids, capability category, routes, and correct edges in `src/features/guide/types/index.ts` and `src/features/guide/data/concepts.ts`
- [X] T111 [US6] Add concept icons and expand deterministic graph layout for the new nodes/edges in `src/features/guide/lib/concept-icons.ts` and `src/features/guide/lib/concept-layout.ts`
- [X] T112 [US6] Add `connect-an-action` Journey/Tour ids, owner/admin gating, real routes, literal anchors, click-only Add Connection step, and non-mutating handoff in `src/features/guide/types/tour.ts`, `data/journeys.ts`, and `data/tours.ts`
- [X] T113 [US6] Add literal Connected Actions/Add Connection tour anchors and accessible focus targets in `src/features/custom-actions/components/ConnectedActionsSection.tsx` and `ActionSetupFlow.tsx`
- [X] T114 [US6] Add bilingual definitions, examples, not-confused-with copy, edge labels, journey card, steps, and handoff chips in `src/messages/es.json` and `src/messages/en.json`
- [X] T115 [US6] Audit shared Connection/Action/Skill/tool wording in Capabilities search/empty/help/MCP copy in `src/features/capabilities/` and both message catalogs
- [ ] T116 [US6] Run Guide concept/layout/anchor tests and the locale/role/non-mutating tour matrix from `specs/006-connection-action-builder/quickstart.md`

**Checkpoint**: Users can learn the model and navigate to the sole management surface without conflicting concepts or tour-caused writes.

---

## Phase 9: User Story 7 — Observe Outcomes Without Another Control Plane (Priority: P3)

**Goal**: Make Actions searchable as Autonomy evidence and visible in read-only Deck relationships/usage while preserving manual evidence and never exposing protected data.

**Independent Test**: Activate/invoke an Action, link it to a job, inspect it as owner/admin in Deck and as member in Autonomy, and confirm safe metadata/links with no automatic live status or mutation/secret fields.

### Tests first

- [X] T117 [P] [US7] Add Autonomy known-Action selection, manual tool/API preservation, denormalized member label, inactive drift, and no-status-change tests in `src/features/autonomy/components/board/LinkPicker.test.tsx` and `src/features/autonomy/lib/suggest-links.test.ts`
- [X] T118 [P] [US7] Add daemon Deck Action inventory and Recall/synthesis tests for direct/Skill relationships, provenance, usage counts, safe last result, secret/payload exclusion, zero connected-Action discovery, and zero invocation/external effect in `daemon/test/deck-custom-actions.test.ts`
- [X] T119 [P] [US7] Add app mirrored-type and graph-model tests for Action nodes, direct Agent links, Skill links, orphan/drift handling, and Integrations deep links in `src/features/deck/lib/graph-model.test.ts`
- [X] T120 [P] [US7] Add Deck overview/Recall contract tests proving owner/admin gate, daemon-offline behavior, safe `customActions` projection, and read-only synthesis tool scope in `src/app/api/deck/overview/route.test.ts`

### Autonomy implementation

- [X] T121 [US7] Extend Autonomy types and live inventory shaping with safe known Action entries while retaining manual tool/API representation in `src/features/autonomy/types/index.ts` and `src/features/autonomy/lib/suggest-links.ts`
- [X] T122 [US7] Add searchable Actions section, known-row validation, denormalized labels, drift state, and unchanged status behavior in `src/features/autonomy/components/board/LinkPicker.tsx` and `LinkedArtifact.tsx`
- [X] T123 [US7] Extend `link_job` known-Action validation and member-safe state response without weakening manual tool/API evidence in `src/app/api/openclaw/action/route.ts` and `src/app/api/autonomy/state/route.ts`

### Deck implementation

- [X] T124 [US7] Add mirrored `DeckCustomActionInfo` and inventory fields in `daemon/src/deck/types.ts` and `src/features/deck/types/index.ts`
- [X] T125 [US7] Build safe Action inventory, direct/Skill-derived effective agents, provenance, transcript invocation counts, and sanitized last-use metadata in `daemon/src/deck/inventory.ts`
- [X] T126 [US7] Extend Deck graph construction with distinct Action nodes and Agent→Action/Skill→Action links in `src/features/deck/lib/graph-model.ts`
- [X] T127 [US7] Render Action nodes/details and route clicks to Integrations without mutation controls in `src/features/deck/components/map/ForceGraph.tsx` and `src/features/deck/components/map/MapView.tsx`
- [X] T128 [US7] Update Deck Home/usage labels and mock inventory to identify dynamic tool calls as connected Actions in `src/features/deck/components/home/`, `src/features/deck/components/usage/UsageView.tsx`, and `src/features/deck/lib/mock.ts`
- [X] T129 [US7] Add Autonomy/Deck Action/evidence/drift/usage strings in `src/messages/es.json` and `src/messages/en.json`
- [ ] T130 [US7] Run Autonomy evidence/member and Deck relationship/usage/deep-link scenarios from `specs/006-connection-action-builder/quickstart.md`

**Checkpoint**: Autonomy and Deck reflect the real Action safely while configuration remains solely in Integrations.

---

## Phase 10: Polish, Documentation, and Cross-Cutting Verification

**Purpose**: Align every operational guide, close accessibility/desktop/security gaps, and execute the complete acceptance suite.

- [X] T131 [P] Document Connected Actions lifecycle, provider limitations, Agent/Skill grants, schedule handoff, and MCP distinction in `docs/CAPABILITIES.md`
- [X] T132 [P] Document Skill→Action→Connection concepts and `connect-an-action` tour id/gating in `docs/GUIDE.md`
- [X] T133 [P] Document missing-Connection job briefs, known Action evidence, manual tool/API preservation, and no-auto-live rule in `docs/AUTONOMY-MAP.md`
- [X] T134 [P] Document Connection/Action/Skill/tool/Blueprint vocabulary boundaries in `docs/AGENT-TAXONOMY.md`
- [X] T135 [P] Document read-only Action inventory/map/usage and safe-data exclusions in `docs/COMMAND-DECK.md`
- [X] T136 [P] Document public Action config, trusted app-user/Telegram-channel/cron-system actor propagation, scheduler source, synthesis exclusion, execute contract, discovery-only cache behavior, load order, scoping, app-owned effects, and offline behavior in `docs/AGENT-SERVER.md` and `daemon/README.md`
- [X] T137 [P] Document bilingual coverage/no exemption and new translation namespaces in `docs/I18N.md`
- [X] T138 [P] Document per-installation encryption key generation, backup/restore, loss consequences, deployment, template isolation, and Constitution II's narrowly scoped daemon scheduler-state exception in `README.md`, `DEPLOY.md`, and `docs/MULTI-DEPLOYMENT.md`
- [X] T139 Update the operator contract to say Connections are reviewed in Integrations and agents may use but never create/receive their secrets in `AGENTS.md`
- [ ] T140 Audit keyboard navigation, visible/restored focus, screen-reader names/live regions, mobile layout, and both themes across `src/features/custom-actions/components/`, Agent/Skill pickers, Guide, Autonomy, and Deck
- [X] T141 Run app/daemon typechecks, all tests, i18n lint, autonomy/catalog validators, production build, and `git diff --check` using commands in `specs/006-connection-action-builder/quickstart.md`
- [X] T142 Apply the migration twice against a disposable/live Supabase project and verify RLS, no browser policies, no backfill grants, restricted activation function, indexes, and existing-row compatibility per `specs/006-connection-action-builder/data-model.md`
- [ ] T143 Execute the FR-087 public-field/sentinel-secret, outbound-safety, duplicate/rate, cached-schema fail-closed, cron-source/system-actor, app-user access, Telegram channel-actor, delegation, synthesis exclusion, per-mutation reload/offline, and partial-activation acceptance matrix in `specs/006-connection-action-builder/quickstart.md`
- [ ] T144 Execute real-provider, both-locale/theme/mobile/keyboard/screen-reader, Guide, Autonomy, and Deck browser acceptance; record results in `PRPs/completed/epics/fleet-self-service-authoring/06-custom-tool-creation-feasibility.md`
- [X] T144a [Deferred by product decision 2026-08-10] Record genuine-member/multi-user acceptance and the minimum 20-participant SC-001/007/011/015 usability protocol as out of the current release-validation scope. They remain unverified and must be reopened before a multi-user rollout.
- [X] T145 [Deferred by product decision 2026-08-10] Record Tauri desktop build/smoke verification as out of the current release-validation scope. Do not install Rust/MSVC/WebView2 solely for this release; reopen before desktop distribution.

**Checkpoint**: All automated gates pass; every available live path is verified; unavailable live paths are reported honestly; docs and product vocabulary match shipped behavior.

---

## Dependencies & Execution Order

### Phase dependencies

- **Phase 1 — Setup**: No dependencies.
- **Phase 2 — Foundation**: Depends on Phase 1; blocks every user story.
- **Phase 3 — US1 MVP**: Depends on Phase 2.
- **Phase 4 — US2 Security**: Depends on US1's management/runtime contracts but can begin test authoring while late US1 UI work finishes.
- **Phase 5 — US4 Scheduling**: Depends only on Phase 2 and the Action setup shell from US1; can run in parallel with most US2 work.
- **Phase 6 — US3 Handoff/Bundle**: Depends on US1 activation/runtime, US2 grant semantics, and US4 shared scheduling.
- **Phase 7 — US5 Lifecycle**: Depends on US1 management and US2 authorization; can overlap late US3 UI once coordinator contracts stabilize.
- **Phase 8 — US6 Guide**: Depends on stable vocabulary/routes from US1/US5; its data/layout/tests can start earlier.
- **Phase 9 — US7 Observability**: Depends on active Action runtime/inventory from US1/US2; Autonomy backend integration also consumes US3 evidence behavior.
- **Phase 10 — Polish**: Depends on every story selected for delivery.

### User-story completion graph

```text
Foundation
   └── US1 Direct Connection/Action MVP
         ├── US2 Secret + permission safety
         │      ├── US5 Lifecycle/drift
         │      └── US7 Autonomy/Deck observability
         └── US4 Friendly scheduling
                └── US3 Job/chat bundle and resume

US6 Guide/navigation starts after US1 routes/vocabulary stabilize and completes
after US5 states and US7 links are final.
```

### Entity and contract ownership

- `daemon_custom_actions`, `daemon_custom_action_runs`, encryption/template/network primitives: Foundation.
- Direct setup/test/execute/public config/direct grants/dynamic tools: US1.
- Skill-derived grants, member exposure, chat/channel guards: US2.
- Shared schedule representation/UI: US4.
- Activation bundle, provenance, generated artifacts, safe handoff: US3.
- Replace/disable/revoke/delete/drift/partial recovery: US5.
- Concept/tour contracts: US6.
- Autonomy evidence and Deck public inventory: US7.

## Parallel Opportunities

### Foundation

After T001–T004, tests T006–T011 can be written in parallel. Schema, crypto, template, network, secret detection, and state/projection implementations target separate files and can proceed in parallel after their contracts are agreed; T017 depends on T015–T016/T018.

### US1

Public config tests/implementation, daemon parser/tool tests, recipe catalog, and UI hook can proceed in parallel after the management schemas stabilize. Dynamic registry publication waits for public Action parsing and Agent field threading. The setup UI waits for management/test/activation endpoints but not for all daemon tests.

### US2

Grant truth-table, API validation, ingress guard, and sentinel serialization tests target distinct boundaries. Agent picker, Skill picker, and channel guard implementation can proceed in parallel after shared authorization/validation helpers land.

### US4

Pure schedule conversion and component interaction tests can be developed in parallel; Action and Automation integration should follow the shared component.

### US3

Safe setup params, job brief, continuation links, and activation failure tests are parallel. Coordinator implementation waits for their contracts plus US4 schedule output.

### US5

Update/delete, lifecycle/offline, and inventory tests can run in parallel. Lifecycle UI waits for route behavior; cross-surface drift can proceed after dependency inspection exists.

### US6

Concept graph/layout and tour registry/gating are separate until message catalogs and rendered anchors are joined.

### US7

Autonomy and Deck test/implementation streams are mostly independent and converge only for shared safe Action identity/labels.

### Polish

Documentation tasks T131–T138 are parallel after behavior stabilizes. Live acceptance tasks require automated gates and appropriate credentials/environments.

## Parallel Execution Examples

### User Story 1

```text
Parallel batch A:
- T022 recipe catalog tests
- T025 public config route tests
- T026 daemon public cache tests
- T029 setup state tests

Parallel batch B after contracts:
- T037 public config route
- T040 daemon public config loader
- T047 recipe catalog
- T048 browser data hook
```

### User Story 2

```text
Parallel batch:
- T054 registry grant matrix
- T055 app authorization tests
- T056 Agent/Skill validation tests
- T058 ingress secret tests
- T059 sentinel serialization tests
```

### User Story 3

```text
Parallel batch before coordinator:
- T080 setup-param tests
- T082 activation RPC tests
- T083 job-brief tests
- T084 continuation tests
```

### User Story 6

```text
Parallel batch:
- T107 concept layout tests/implementation stream
- T108 tour gating/anchor tests/implementation stream
```

### User Story 7

```text
Parallel streams:
- T117, T121–T123 Autonomy evidence
- T118–T120, T124–T128 Deck observability
```

## Implementation Strategy

### MVP first

1. Complete Setup and Foundation.
2. Complete US1 direct setup end to end.
3. Stop and run its independent test with one disposable provider endpoint.
4. Do not expose the MVP beyond controlled testing until US2 permission/secret hardening also passes; US1 is the product slice, US2 closes the production safety gate.

### Production-safe incremental delivery

1. **Foundation + US1 + US2** → direct connected Actions with production-grade secret/grant safety.
2. **US4** → consistent non-technical scheduling in Actions and Automations.
3. **US3** → safe job/chat-originated bundle and continuation.
4. **US5** → full lifecycle/recovery/drift management.
5. **US6** → Guide model and tour.
6. **US7** → Autonomy/Deck reflection.
7. **Polish** → docs, accessibility, full live matrix, deployment readiness.

### Checkpoint policy

- Each phase must pass its targeted tests, app and daemon typechecks where affected, and `git diff --check`.
- Database changes must remain append-only.
- UI phases must keep Spanish/English catalogs in parity and pass i18n lint.
- Never advance past a secret-leak, grant-boundary, SSRF, or duplicate-effect failure.
- Report environment-dependent acceptance honestly; do not substitute static inspection for a live provider/member/browser/Tauri path.

## Notes

- `[P]` means file-level independence, not permission to ignore the phase gate.
- Tests are listed before implementation intentionally; confirm the intended failure before making them pass.
- No task adds a `create_custom_tool` chat tool, secret-bearing SSE card, external MCP server authoring, OAuth authoring, inbound webhook, private-network target, arbitrary code, or automatic job-live transition.
- Commit only when requested or when the configured optional Git hook is explicitly invoked.
