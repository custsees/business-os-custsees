# Implementation Plan: Connection & Action Builder

**Branch**: `feat/006-connection-action-builder` | **Date**: 2026-08-09 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/006-connection-action-builder/spec.md`

## Summary

Add a recipe-led Connection → Action experience inside Capabilities → Integrations so a non-technical owner/admin can connect one fixed public webhook outcome, run a real minimal test, review permissions/data/schedule in plain language, and activate one individually named agent capability. Supabase remains the source of truth for Action definitions, encrypted endpoint material, explicit grants, and metadata-only run records. The daemon receives and caches only public Action schemas, constructs per-turn MCP tools for the current agent's effective grants, and delegates every external effect back to the app for current-state authorization, rendering, rate limiting, deduplication, and hardened outbound execution.

The design extends existing patterns instead of adding a parallel harness:

- Capabilities → Integrations owns CRUD; Guide teaches; chat hands off; Autonomy links evidence; Deck observes.
- `agent_fleet_config.custom_action_ids` is a new explicit grant axis; `tools: null` continues to mean unrestricted **static** tools only.
- `daemon_skills.tools` may grant active Action ids, including when the agent's static `tools` field is null.
- The existing per-turn `business-os` MCP server factory receives dynamic Action tools; no shared MCP singleton and no opaque generic webhook dispatcher are introduced.
- The existing reload signal and periodic refresh update public schemas/grants, while the app execute route rechecks live state for every external effect.
- The existing cron subsystem remains the constitution-authorized daemon-owned operational store; Supabase retains only Action-side cron provenance. Bundled activation prepares a disabled cron first, commits database-owned artifacts atomically, reloads the daemon, then enables the cron.
- The existing Guide tour engine, Deck inventory/graph, Autonomy evidence model, `useAskAgent()` draft handoff, bilingual catalogs, and owner/admin route gates are reused.

## Technical Context

**Language/Version**: TypeScript 5.7+ for app and daemon; SQL/PostgreSQL for append-only Supabase migration; Node.js 22 runtime types; React 19 UI

**Primary Dependencies**: Next.js 16 App Router, Supabase SSR/JS 2.49+, next-intl 4.13+, Zod 4.3+, Claude Agent SDK, Croner 9, cron-parser 4.9, Node built-ins (`crypto`, `dns`, `net`, `http`, `https`), Tailwind CSS 4, Tauri 2

**Storage**: Supabase/PostgreSQL for `daemon_custom_actions`, `daemon_custom_action_runs`, grants, and activation provenance; existing daemon `crons.json` as the sole authority for executable schedule configuration under Constitution II's operational exception; daemon disk cache for public Action definitions only, never endpoints/templates/secrets

**Testing**: Vitest 4 for app pure/unit/contract tests; Node test runner through `tsx --test` for daemon tests; repository validation scripts; typecheck, i18n lint, production build, and scoped manual/live acceptance

**Target Platform**: Next.js Node server deployed on web/VPS; Node daemon on the installation host; browser and Tauri desktop clients through server-side routes; Spanish and English; desktop and mobile responsive layouts

**Project Type**: Full-stack web application plus in-repository agent daemon and optional desktop shell

**Performance Goals**: Activated/disabled/revoked/grant changes visible by the next agent turn after successful reload; setup ready for activation within five minutes for representative non-technical users; outbound call total timeout 30 seconds; response stream capped at 64 KiB; inventory/search remains interactive at installation-scale Action counts

**Constraints**: Endpoint secret is write-only and app-only; recognized provider secrets are rejected from every public metadata field; no secret-bearing daemon config/cache/transcript/log; owner/admin management with member runtime access only through an authorized Agent and trusted user/channel/system actor; app users are rechecked against current role/Agent access while Telegram retains its existing daemon allowlist boundary; explicit direct or Skill-derived Action grant required; public HTTPS fixed destinations only in production; maximum 20 flat typed inputs; maximum three fully revalidated redirects; 30 calls/Action/5 minutes and 10 tests/Action/5 minutes; no arbitrary headers/code/OAuth/inbound/private-network targets; no automatic job-live transition; no provider-level business idempotency claim; synthesis/Deck Recall receives zero connected Actions

**Scale/Scope**: Six launch recipes; one Connection per Action; two new tables plus one fleet column and one transactional activation function; seven user journeys; app, daemon, Capabilities, Agents, Skills, Automations, chat, Autonomy, Guide, Deck, deployment/docs, and bilingual copy; implementation split into ten independently verifiable workstreams

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

### Pre-design gate

| Principle / constraint | Result | Plan evidence |
|---|---|---|
| I. Agent-first architecture | PASS | Active Actions become real per-agent MCP tools; chat/job flows preserve outcome intent and hand off only the secret-entry/review step that requires a human. Runtime execution is agent/API operable. |
| II. Supabase source of truth | PASS | Definitions, encrypted secrets, grants, tests, activation state, and run metadata live in Supabase. Daemon cache contains public schemas only and cannot execute locally. Existing `crons.json` is the constitution-authorized authority for operational scheduler configuration; Supabase stores only its provenance. |
| III. Modular feature isolation | PASS | New UI and pure browser-safe logic live under `src/features/custom-actions/`; privileged operations use server routes. Autonomy additions retain existing module 404 behavior. No new Capabilities tab or duplicate control plane. |
| IV. Mandatory bilingual UI | PASS | Every new UI/tour/status/error string is added to both catalogs; no literal JSX strings and no new i18n allowlist exemption. |
| V. Strict typing and append-only DB | PASS | One later idempotent migration; Zod validation at every untrusted boundary; mirrored app/daemon types updated; no new `any`; required typecheck/build gates retained. |
| Privileged client boundary | PASS | Browser/Tauri clients never read/decrypt endpoints or mutate privileged tables directly; all management/execution uses server-side routes. |
| Model agnosticism | PASS | No model id change or new hardcoded model reference. |
| Contract consistency | PASS | HTTP, runtime, activation, and UI/navigation contracts are defined under `contracts/` and must be reflected in `docs/`. |

No constitutional violation requires a complexity exception.

### Post-design gate

Phase 1 design preserves every pre-design result:

- The data model gives Supabase authority over all security-relevant state and restricts both new tables to service-role access.
- The daemon contract is public-metadata-only and uses the app as the final authorization/execution boundary.
- The activation coordinator separates the existing disk scheduler from database work without pretending they share a transaction.
- The UI contract assigns exactly one owner for configuration and reuses established Guide, Autonomy, Deck, and draft-handoff conventions.
- The quickstart includes constitution-required typecheck/build/i18n gates plus daemon and security tests.

**Post-design result: PASS. No unresolved planning questions.**

## Project Structure

### Documentation (this feature)

```text
specs/006-connection-action-builder/
├── spec.md
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── checklists/
│   └── requirements.md
└── contracts/
    ├── http-api.md
    ├── runtime-and-grants.md
    ├── activation-bundle.md
    └── ui-navigation.md
```

### Source Code (repository root)

```text
supabase/migrations/
└── <timestamp>_daemon_custom_actions.sql

src/
├── app/api/
│   ├── settings/actions/
│   │   ├── route.ts
│   │   └── [id]/
│   │       ├── route.ts
│   │       ├── test/route.ts
│   │       ├── activate/route.ts
│   │       └── revoke/route.ts
│   ├── openclaw/
│   │   ├── custom-actions-config/route.ts
│   │   ├── custom-actions/execute/route.ts
│   │   ├── agents-config/route.ts
│   │   └── action/route.ts
│   ├── settings/agents/{route.ts,[id]/route.ts}
│   ├── settings/skills/{route.ts,[id]/route.ts}
│   ├── capabilities/credentials/route.ts
│   └── chat/stream/route.ts
├── features/
│   ├── custom-actions/
│   │   ├── components/
│   │   │   ├── ConnectedActionsSection.tsx
│   │   │   ├── ActionCard.tsx
│   │   │   ├── ActionSetupFlow.tsx
│   │   │   ├── ActionReviewScreen.tsx
│   │   │   └── ConnectedActionsPicker.tsx
│   │   ├── hooks/useCustomActions.ts
│   │   ├── lib/{recipes,setup-params}.ts
│   │   └── types.ts
│   ├── capabilities/components/tabs/{IntegrationsTab,CredentialsTab,McpTab}.tsx
│   ├── agents-admin/
│   ├── skills-admin/
│   ├── cron/components/{ScheduleBuilder,NewCronJobModal,CronJobDetailModal}.tsx
│   ├── autonomy/{components/board,lib,types}/
│   ├── guide/{data,lib,types,components}/
│   ├── deck/{types,lib,components}/
│   └── chat/{components,hooks}/
├── lib/
│   ├── custom-actions/
│   │   ├── crypto.ts
│   │   ├── schema.ts
│   │   ├── template.ts
│   │   ├── safe-fetch.ts
│   │   ├── execute.ts
│   │   └── activation.ts
│   ├── agent-fleet-validation.ts
│   └── agent-fleet-seed.ts
└── messages/{es,en}.json

daemon/
├── src/
│   ├── agent/
│   │   ├── custom-actions-config.ts
│   │   ├── custom-actions.ts
│   │   ├── registry-core.ts
│   │   ├── registry.ts
│   │   ├── agents-config.ts
│   │   ├── engine.ts
│   │   ├── system-prompt.ts
│   │   └── tools/index.ts
│   ├── scheduler/run-job.ts
│   ├── deck/{inventory,types}.ts
│   ├── http/routes/agents.ts
│   ├── channels/telegram/handlers.ts
│   ├── security.ts
│   └── security-preamble.ts
└── test/

docs/
├── CAPABILITIES.md
├── GUIDE.md
├── AUTONOMY-MAP.md
├── AGENT-TAXONOMY.md
├── COMMAND-DECK.md
├── AGENT-SERVER.md
├── I18N.md
└── MULTI-DEPLOYMENT.md
```

**Structure Decision**: Keep the existing full-stack/daemon split. User-facing feature code is isolated under `src/features/custom-actions`; server-only security/execution primitives live under `src/lib/custom-actions`; thin App Router endpoints compose those primitives; daemon additions follow its existing agent registry/tool/deck folders. Cross-surface edits are limited to the established ownership seams listed above.

## Implementation Strategy

### Workstream 1 — Pure security primitives

1. Define strict Action, input, recipe, activation, and execution schemas with stable error codes.
2. Implement versioned app-only authenticated encryption and key readiness checks.
3. Implement structured token validation/rendering; never interpolate keys, destination, credentials, or raw serialized data.
4. Implement a Node-only safe outbound client using public-address resolution, address pinning, manual redirect validation, total timeout, streaming response cap, and exact-secret/provider-pattern redaction.
5. Reject recognized Connection secrets from every public metadata field at the shared server-validation boundary without echoing the rejected value.
6. Unit-test IPv4/IPv6/private ranges, DNS rebinding resistance, redirects, timeout, response cap, template typing, metadata-secret rejection, and encryption failure sanitization.

### Workstream 2 — Schema and management API

1. Add the two service-role-only tables, explicit indexes/constraints/trigger, `custom_action_ids`, and the activation RPC in one append-only migration.
2. Add owner/admin list/create/detail/patch/disable/delete/test/revoke routes whose response projection is allowlisted and secret-free.
3. Generate immutable snake_case ids server-side after checking static tool, SDK tool, delegation/question tool, and existing Action namespaces.
4. Invalidate the current test and disable active Actions on execution-affecting changes.
5. Return `reloadPending` and cron-pause state honestly rather than converting daemon failures into blanket success.

### Workstream 3 — App-owned execution

1. Resolve the live Action, live Agent, active Skills, and direct grants server-side for every call; for app-user actors also resolve the current profile role and Agent access, accept Telegram channel actors only after the existing daemon allowlist boundary, require an explicit cron system actor, and preserve actor kind across delegation.
2. Validate arguments and claim the unique invocation row before any network effect.
3. Enforce independent test/runtime rolling limits from metadata-only run rows.
4. Decrypt and render only after authorization; use the safe outbound client; finalize metadata without payloads or response bodies.
5. Suppress concurrent/completed transport retries and return an explicit ambiguous-result error when delivery cannot be proven.

### Workstream 4 — Dynamic daemon catalog and scoping

1. Fetch active public Action schemas before custom Skills and fleet rows on boot/reload; cache only that safe projection.
2. Extend fleet parsing with `customActionIds` and split resolved static tools from Skill tool ids so unrestricted static access cannot swallow or erase custom grants.
3. Compute effective tools as static grants + active direct Actions + active Skill-derived Actions + optional delegation.
4. Build one dynamic SDK tool per effective Action and append it to a fresh per-turn `business-os` MCP server.
5. Pass explicit `{agentId, source, actor}` into the server factory; app chat supplies authenticated user context, Telegram supplies an allowlisted channel actor, `scheduler/run-job.ts` supplies cron/system context without chat-key inference, and delegated turns preserve their originating actor.
6. Give ephemeral synthesis/Deck Recall an empty connected-Action catalog regardless of Agent grants.
7. Keep execution app-owned; cached public schemas may remain visible while an unavailable or incompatible current app definition makes every effect fail closed.

### Workstream 5 — Integrations setup and review

1. Add Connected Actions above the existing app/backlog grid without adding a tab.
2. Implement searchable inventory, honest offline/key-missing states, recipe cards, and the eight-step setup flow.
3. Keep endpoint entry write-only and clear it from component state after save/navigation.
4. Require real minimal test, current-version review, explicit grants, and member-exposure acknowledgement.
5. Render structured partial activation results and context-preserving exits.

### Workstream 6 — Agent and Skill harness

1. Thread `customActionIds` through every fleet select/parser/cache/type/seed path with null/empty = no direct Actions.
2. Add a separate searchable Connected Actions picker; never mix Actions into unrestricted static tools.
3. Validate Skill tools against static ids plus installed Action ids even when the daemon is offline by falling back to Supabase.
4. Preserve inactive/revoked references as drift warnings and block unsafe hard deletion.

### Workstream 7 — Activation bundle and scheduling

1. Reuse one `ScheduleBuilder` in Action setup and current Automation create/edit forms.
2. For job/chat bundles, create/reuse a deterministic disabled cron before database activation.
3. Commit Action activation, generated Skill, effective grant/equip, and Action evidence in one database transaction.
4. Reload and verify intended availability, then enable the cron only when explicitly reviewed.
5. Make every stage idempotent and resumable using Action provenance plus an activation idempotency key.

### Workstream 8 — Chat and Autonomy

1. Add shared recognized-provider webhook detection/redaction before browser send, app proxy forwarding/persistence, Telegram text/caption/transcript ingress, diagnostics, and every public Action/Skill/schedule metadata write.
2. Update system guidance and job briefs to distinguish available capability, missing Connection, and genuine custom code.
3. Use only capped non-secret setup parameters and editable unsent `useAskAgent()` handoffs.
4. Add active Actions to Autonomy's searchable evidence inventory as display “Action” / stored `tool`, while preserving manual tool/API entry and separate live-status rules.

### Workstream 9 — Guide and Deck

1. Expand the concept graph with Skill, Action, Connection, capability category, edges, icons, layout tests, and bilingual definitions.
2. Register guarded `connect-an-action`, literal tour anchors, safe deep-link fallback, and a non-mutating end state.
3. Extend mirrored Deck inventory types with safe custom Action metadata, usage counts, provenance, and relationships.
4. Add Action nodes/links and deep links to Integrations; never add Deck mutation controls or secret/payload fields.
5. Prove Deck Recall/ephemeral synthesis receives no connected Action tools and cannot create an invocation or external effect.

### Workstream 10 — Documentation and complete verification

1. Add app-only key status/configuration, per-installation generation/backup guidance, and recovery consequences.
2. Update all named product/daemon/taxonomy/Guide/Deck/Autonomy/i18n/operator docs.
3. Run static, unit, contract, integration, production-build, and catalog checks.
4. Execute the manual matrix with live provider, real member account, both locales/themes, responsive widths, keyboard/screen reader, daemon offline/reload, and Tauri where credentials/environments permit.
5. Execute the four measured usability criteria only with the specification's minimum 20-person cohort and non-secret evidence protocol.
6. Report every unverified live path explicitly, including unavailable usability cohorts.

## Dependency Order and Parallelization Boundaries

```text
security primitives ──► schema/API ──► execution ──► daemon dynamic tools
                              │              │                │
                              ├──► setup UI ─┴──► Agent/Skill harness
                              │                        │
                              └──► friendly scheduling ─┐
                                                       ├──► activation bundle
                                      Agent/Skill ─────┘           │
                         chat/Autonomy ◄───────────────────────────┤
                         Guide/Deck ◄──────────────────────────────┘
                                      │
                                      └──► docs + full verification
```

- Pure schema/template/crypto/network tests can proceed independently once shared types are fixed.
- Guide and much of UI copy can proceed after vocabulary/state enums stabilize.
- Daemon dynamic-tool work depends on the public config/execute contracts, not on the setup UI.
- Activation orchestration depends on management/execution APIs and current cron semantics.
- Full cross-surface tests wait for scoping, activation, and observability to converge.

## Risk Controls

| Risk | Control |
|---|---|
| Secret escapes through a convenient shared type or broad select | Separate secret-bearing server type from browser/daemon public projections; explicit select lists; negative serialization tests with sentinel values. |
| Secret is pasted into public name/description/sample metadata | Reuse recognized-provider detection at every server write boundary; reject generically before persistence and never echo the submitted value. |
| `tools: null` grants all Actions | Separate `customActionIds` and resolved Skill Action ids from static allowlist logic; exhaustive truth-table tests. |
| App user loses Agent access between turn start and external effect | Propagate authenticated user identity, reload current role/Agent access app-side, and preserve actor context across delegation. Telegram remains separately bounded by its current daemon allowlist. |
| DNS rebinding or redirect bypass | Resolve all addresses, reject any non-public answer, pin the socket lookup, and repeat validation for each manual redirect. |
| Duplicate downstream effect | Claim invocation id before fetch; distinguish pending/completed/ambiguous; never claim provider-level idempotency. |
| Partial DB/cron activation looks successful | Disabled-first cron, one DB transaction, structured stage results, reload verification, explicit retry. |
| Stale daemon catalog | Reload on mutation plus periodic refresh; app reauthorizes every execution; fail closed when app unavailable. |
| Deck Recall gains side-effect tools through the selected Agent | Pass an empty Action catalog to ephemeral synthesis and assert zero discovery/invocation in daemon tests. |
| Full Slack backlog becomes misleading | Separate recipe language, card state, search copy, and docs; send-only limitation in provider and review steps. |
| Existing Agent/Skill data gains privilege | Nullable no-backfill column and explicit-grant tests; shipped/static semantics unchanged. |
| Cross-surface vocabulary drifts | Shared status/type helpers, mirrored-contract tests, bilingual catalog parity, docs update in same workstream. |
| Broad epic becomes one unreviewable change | Ten dependency-ordered, independently typecheck-clean workstreams; tasks phase should split them into small vertical slices. |

## Verification Gates

Each workstream must pass its targeted tests before integration. Before implementation completion, all of the following are required:

```powershell
npm run typecheck
npm run typecheck -w daemon
npm run test
npm run test -w daemon
npm run i18n:lint
npm run validate:autonomy
npm run verify:catalog-seam
npm run build
```

Additionally:

- Apply the new migration twice in a disposable/local Supabase environment and confirm the second pass is safe.
- Search API responses, browser state, logs, daemon caches, transcripts, Deck payloads, and run rows for a sentinel endpoint secret; expected matches: zero outside the encrypted columns during the controlled test.
- Prove the full static/direct/Skill-derived grant truth table for owner/admin/member-visible agents.
- Prove Action availability changes on the next turn and app-offline execution fails closed.
- Prove cached-schema discovery never authorizes execution against unavailable or incompatible current state.
- Prove scheduler turns report `cron` with a system actor, Telegram carries a channel actor only after its allowlist check, delegated turns preserve the origin actor, and app-user role removal before invocation is denied.
- Prove ephemeral synthesis/Deck Recall discovers and invokes zero connected Actions.
- Run the 20-participant protocol for SC-001/007/011/015 or report those criteria explicitly unverified.
- Run the quickstart scenarios in [quickstart.md](quickstart.md).

## Complexity Tracking

No constitution violations require justification. The broad cross-surface blast radius is inherent to the feature's explicit consistency requirement; it reuses existing ownership boundaries and does not introduce another application, datastore, configuration surface, or daemon-side secret store.
