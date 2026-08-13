# Validation Quickstart: Connection & Action Builder

This guide proves the design end to end after implementation. It is not an implementation recipe and does not replace the full acceptance matrix in the approved PRP.

## 1. Prerequisites

- Node/npm versions compatible with the repository.
- App and daemon dependencies installed.
- A disposable or development Supabase project with the repository migrations applied.
- App and daemon configured with the same `OPENCLAW_GATEWAY_TOKEN`.
- A stable, unique, 32-byte base64 `CUSTOM_ACTIONS_ENCRYPTION_KEY` configured on the app server only.
- Owner/admin browser account. A genuine member account is required for the role matrix.
- Optional: one disposable Slack/Discord incoming webhook or Zapier/Make/n8n test trigger. Setup tests are real external effects.
- Optional: Tauri build environment for desktop verification.

Never use a production webhook or sensitive payload for automated/local testing.

## 2. Install and baseline

Baseline recorded 2026-08-09: `npm run typecheck` passed before Connection → Action implementation work began; no pre-existing type failures were observed.

```powershell
npm install
npm run typecheck
npm run typecheck -w daemon
npm run test
npm run test -w daemon
npm run i18n:lint
npm run validate:autonomy
npm run verify:catalog-seam
npm run build
```

Expected: baseline and feature suites pass with no TypeScript, test, translation, catalog, or build errors.

## 3. Migration verification

Apply migrations to a disposable/local Supabase project using the repository's standard workflow, then apply again.

Expected after both runs:

- `daemon_custom_actions` exists with RLS enabled and no browser policies.
- `daemon_custom_action_runs` exists with RLS enabled and no browser policies.
- `agent_fleet_config.custom_action_ids` exists and existing rows are null/empty.
- Existing Agents receive no Action grant.
- Invocation id is unique.
- Run actor constraints accept app-user, Telegram-channel, cron-system, and setup-test combinations only; submitted roles and raw Telegram identifiers have no column.
- Action-active and recent-runs indexes exist.
- Activation function is not executable by public/anon/authenticated roles.
- Second migration application is safe and leaves schema/data unchanged.
- Supabase stores generated cron provenance only; executable schedule expression/enabled state remains authoritative solely in `daemon/crons.json` under Constitution II.

## 4. Start the app and daemon

In separate terminals:

```powershell
npm run dev
```

```powershell
npm run dev -w daemon
```

Open `/capabilities?tab=integrations` as owner/admin.

Expected:

- Connected Actions appears inside Integrations, not as another tab.
- Empty state explains Connection vs Action.
- Slack send-only recipe is distinct from the full Slack backlog card.
- Credentials reports only configured/not-configured status for Action encryption.
- MCP copy distinguishes built-ins/connected Actions from external MCP servers.

### Current implementation verification note (2026-08-10)

The repository-level safety primitives, management/runtime routes, public daemon
catalog, registry grant resolution, direct and bundled Integrations handoffs,
schedule builder, Guide/Autonomy/Deck projections, and the client-visible
reload-pending state are implemented. The current workspace passed app
typecheck, 54 Vitest files (321 tests), i18n lint, autonomy validation, and a
production build; daemon typecheck and all 186 daemon tests also pass. The
build retains two pre-existing dynamic-filesystem tracing warnings unrelated to
Connected Actions.

The two Connected Actions migrations were applied to the configured Supabase
project on 2026-08-10, and an immediate second `db push` was a no-op. Both
tables have RLS enabled with zero browser policies; anonymous REST reads are
blocked, the expected indexes and restricted activation-function grants exist,
and all eight existing agents retain zero Action grants. The configured local
daemon also accepted an authenticated `POST /agents/reload` and returned `200`;
that proves endpoint reachability, not an Action-backed new-turn or
offline-recovery scenario. A disposable provider webhook test, a real
Action-backed daemon reload/recovery, an owner/admin browser walkthrough, a
genuine member session plus Action execution/delegation, Telegram, the complete locale/theme/accessibility
matrix, Tauri compilation, and the 20-person usability cohort remain
environment-dependent steps. Do not report any of them as completed until run
against a real installation. In this workspace, `cargo` is unavailable;
desktop smoke also cannot reach a running server.

For the current release, the product owner has explicitly deferred Tauri
build/smoke and genuine-member/multi-user plus 20-participant usability
validation. Those entries are complete as deferral decisions only, not as
acceptance evidence; reopen them before desktop distribution or multi-user
rollout. Provider-backed execution and the browser accessibility walkthrough
remain separate open acceptance work.

## 5. Recipe-led direct setup (MVP)

Using a disposable provider webhook:

1. Select the provider recipe.
2. Enter a friendly outcome/name.
3. Enter the webhook only in the protected Connection field.
4. Select one owner/admin-visible Agent.
5. Accept the minimal real-test warning and run the test.
6. Review provider limitation, safe host, data fields, Agent, roles, and no schedule.
7. Activate.

Expected:

- No internal id, raw JSON, placeholders, allowlist wording, or cron expression appears in the default path.
- Saved Connection cannot be revealed or copied.
- Test creates one labeled minimal external effect.
- Activation is impossible before the current successful test and explicit grant.
- Direct activation creates no generated Skill or cron.
- Action appears to the granted Agent on its next new turn without a service restart.
- Ungranted Agents cannot discover/call it.

## 6. Grant truth table

Exercise the full matrix from `contracts/runtime-and-grants.md`:

- Unrestricted static tools + no Action grant.
- Restricted static tools + direct Action grant.
- Unrestricted static tools + equipped Skill Action grant.
- Restricted static tools + equipped Skill Action grant.
- Both direct and Skill grants.
- Inactive Skill.
- Disabled/revoked Action.
- Removed direct grant while Skill grant remains, and vice versa.

Expected:

- `tools:null` never grants a custom Action.
- Direct OR active equipped Skill grants the active Action.
- Duplicate grant paths produce one tool.
- Inactive/missing paths remain management drift but not runtime capability.
- Every execute request is rejected app-side when live grants no longer allow it, even if daemon state is stale.
- A cached older public schema never authorizes an invocation against an unavailable or incompatible current app definition.

## 7. Member exposure

1. Select an Agent whose `visible_to_roles` includes `member`.
2. Attempt activation without the member-exposure acknowledgement.
3. Complete acknowledgement and activate.
4. Use the Agent as a member.
5. Begin another member turn, remove that member's current Agent access before tool invocation, and attempt the effect.
6. Exercise one delegated turn and confirm it preserves the originating member actor.
7. Exercise Telegram where configured and confirm the channel actor is created only after the current allowlist check, with no fabricated Supabase user mapping.
8. Attempt to open/call management endpoints as the member.

Expected:

- Review names every role able to use the Agent.
- Activation is blocked until acknowledgement.
- Member may cause the granted Action through that permitted Agent.
- App execution reloads the member's current profile/Agent access and denies the effect after access is removed, even when the turn began earlier.
- Delegation preserves the originating user id; no submitted role string is trusted.
- Telegram uses an explicit channel actor after its existing allowlist check; raw Telegram identifiers do not enter Action run metadata.
- Member sees no create/edit/test/activate/revoke controls or Connection metadata.
- Direct member management requests return `403`.

## 8. Secret non-disclosure audit

Use a unique sentinel substring inside the disposable webhook URL. Exercise create, detail, replace, test success/failure, activation, invocation, disable, revoke, reload failure, Deck, Autonomy, chat history, and error paths. Attempt the recognized secret separately in every public metadata category: Action name/description/purpose, input label/description/sample, handoff context, Skill metadata, and schedule description.

Inspect:

- Browser network responses and rendered DOM.
- Browser/session storage.
- App logs and lifecycle events.
- Supabase chat/conversation metadata.
- `daemon_custom_action_runs` rows.
- Daemon logs, public Action cache, fleet/Skill caches, session map, and SDK transcripts.
- Deck overview/inventory/transcript payloads.

Expected: zero sentinel matches outside the encrypted Action fields during the controlled database inspection. Every public-field attempt is rejected before persistence with a generic field error that does not echo the value. No request args, rendered body, or provider response body appears in run rows.

## 9. Chat and channel secret guard

1. Paste a recognized Slack/Discord/Zapier/Make webhook into the web composer.
2. Send the equivalent through a forged direct chat-proxy request.
3. Send through Telegram text/caption where configured.
4. Send an ordinary non-secret URL.

Expected:

- Recognized webhook is blocked/redacted before forwarding, diagnostics, or persistence.
- User receives a link to Connections.
- Agent receives only a secret-withheld instruction.
- Ordinary URL remains usable.
- UI/guidance never claims generic secret detection is complete.

## 10. Safe outbound transport

Run the dedicated automated safe-fetch fixtures for:

- Public HTTPS success.
- Loopback/private/link-local/metadata IPv4 and IPv6.
- IPv4-mapped IPv6.
- DNS response containing any private address.
- DNS rebinding attempt after validation.
- Redirect from public to private destination.
- More than three redirects.
- URL username/password.
- HTTP production target.
- 30-second timeout.
- Response exceeding 64 KiB.
- Provider response echoing exact endpoint or recognized credential.
- Prompt-injection-like response text.

Expected: only bounded public response text succeeds; all unsafe cases return stable sanitized codes, no secret, and no execution/import of response content.

## 11. Deduplication and rate limits

1. Send two concurrent execute requests with the same invocation id.
2. Replay after completion.
3. Simulate an ambiguous provider timeout.
4. Exceed 30 normal calls in a rolling five-minute window.
5. Independently exceed 10 setup tests in the window.

Expected:

- At most one network send for one invocation id.
- Concurrent replay says in progress; completed replay says duplicate suppressed.
- Ambiguous timeout is not automatically retried or called success.
- Runtime and test limits are independent and return safe retry timing.

## 12. Definition lifecycle and drift

Move one Action through:

```text
connection needed → untested → test failed → ready → active → disabled
active → execution-affecting edit → stale/untested
active → revoked → replace → untested → ready → active
```

Expected:

- Execution-affecting edits increment definition version and disable.
- Display-name/description edits do not stale a valid current test.
- Revoke clears Connection and blocks use.
- Agent, Skill, Autonomy, schedule, and Deck references show consistent drift and management deep link; nothing silently removes references.

## 13. Bundled job/chat activation

From an Autonomy job that needs a weekly external summary:

1. Use Build/job brief to open a prefilled Action setup.
2. Confirm the URL contains only safe provider/agent/job/intent identifiers.
3. Request a generated Skill and “Friday 4 PM” schedule.
4. Activate and return to the job.
5. Retry the exact activation.

Expected:

- Secret is entered only in Integrations.
- Cron is prepared disabled before database activation.
- Skill/grant/evidence commit coherently.
- Daemon reload proves next-turn availability before cron enable.
- Action links as `tool` evidence but job is not auto-marked live.
- Retry creates no duplicate Action, Skill, cron, grant, or evidence.
- Contextual exits open the correct Agent/Automation/job and chat draft remains unsent.

Repeat with injected failures at schedule preparation, database transaction, daemon reload, and cron enable. Expected results follow `contracts/activation-bundle.md` and never show blanket success for partial work.

## 14. Shared schedule experience

Create/edit schedules from both Action setup and Capabilities → Automations:

- Daily.
- Weekdays.
- Weekly Friday 4 PM.
- Monthly.
- Advanced valid/invalid custom expression.

Expected: identical presets/vocabulary/timezone behavior; generated expression hidden by default; invalid custom schedules rejected; bundled cron starts disabled unless explicitly enabled after review.

Run one scheduled Action and inspect its execute request/run row. Expected: `source='cron'`, `actor.kind='system'`, `actor.reason='cron'`, and the selected active Agent id are passed explicitly by `daemon/src/scheduler/run-job.ts`; no value is inferred from chat keys, prompts, or transcripts.

## 15. Guide, Autonomy, and Deck

### Guide

- Run `connect-an-action` as owner/admin.
- Open its deep link as member and with relevant module unavailable.
- Run concept layout/anchor tests.

Expected: Skill → Action → Connection model is correct; tour performs no write/test/activation; role/module degradation is safe; every anchor is literal and unique.

### Autonomy

- Search/select active Action evidence.
- Confirm stored `linked_kind='tool'` and friendly member-visible label.
- Confirm manual Tool/API entry still works.
- Disable Action and confirm drift.

### Deck

- Inspect Action node, direct and Skill-derived links, provenance, usage, and last safe result.
- Follow the deep link to Integrations.
- Run Deck Recall/ephemeral `/synthesize` with an Agent that has an active connected Action.

Expected: Deck is read-only and contains no endpoint, args, payload, or response body. Recall/synthesis discovers zero connected Actions, sends no execute request, creates no invocation row, and causes no external effect.

## 16. Accessibility, locale, theme, responsive, desktop

Run the complete setup/management paths:

- Spanish and English.
- Light and dark themes.
- Desktop and narrow mobile widths.
- Keyboard only.
- Screen reader status/focus review.
- Tauri desktop against server routes.

Expected:

- Translation parity and no raw key/literal fallback.
- Visible focus and sufficient status contrast.
- Focus enters/restores from setup, review, detail, and tour overlays.
- Test/validation/partial states are announced.
- Secret never decrypts or appears locally in Tauri.

## 17. Measured usability acceptance

Run this section only with at least 20 representative owner/administrator participants who have no implementation knowledge. Exercise at least two launch recipes, including Slack or Discord. Never record Connection addresses, payloads, or other protected content.

Record only anonymized aggregate evidence for:

- Start/end time, whether Advanced controls were opened, and whether technical assistance was requested.
- Whether the participant reached ready-for-activation.
- Their plain-language distinction between Agent, Skill, Action, and Connection.
- Whether they identify Slack/Discord recipes as send-only rather than full integrations.
- Their selected recovery action for a balanced set of failed test, stale, revoked, partial, and rate-limited states.

Pass thresholds:

- SC-001: at least 18/20 reach ready-for-activation within five minutes without Advanced controls or technical help.
- SC-007: at least 19/20 correctly distinguish the four concepts without correction.
- SC-011: 20/20 identify the launch provider recipe as send-only before activation.
- SC-015: at least 18/20 identify the correct recovery action without support.

If the cohort is unavailable, report all four criteria as unverified. Developer testing, automated tests, and static inspection are not substitutes.

## 18. Final repository gates

```powershell
npm run typecheck
npm run typecheck -w daemon
npm run test
npm run test -w daemon
npm run i18n:lint
npm run validate:autonomy
npm run verify:catalog-seam
npm run build
git diff --check
```

If desktop tooling is available:

```powershell
npm run desktop:build
npm run desktop:smoke
```

## 19. Required completion report

Report separately:

- Automated gates and exact results.
- Migration tested against real/disposable Supabase or not.
- Real provider recipe(s) exercised or not.
- Genuine member session exercised or not.
- Browser locale/theme/mobile/keyboard/screen-reader matrix exercised or not.
- Twenty-participant usability cohort completed or not, with anonymized aggregate results for SC-001/007/011/015 when completed.
- Daemon hot reload and offline recovery exercised or not.
- Tauri build/smoke exercised or not.
- Any environment limitation. A mocked or static check must not be reported as equivalent to the corresponding live path.
