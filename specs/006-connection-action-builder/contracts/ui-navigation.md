# UI and Navigation Contract: Connection → Action

**Feature**: `006-connection-action-builder`

## Surface ownership

| Surface | Responsibility | Mutation allowed |
|---|---|---:|
| Capabilities → Integrations | Connection/Action inventory and full lifecycle | Owner/admin |
| Agent management | Direct Action grants and drift | Owner/admin |
| Skill management | Skill-derived Action grants and drift | Owner/admin |
| Automations | Shared schedule creation/edit/pause/run | Owner/admin |
| Chat | Explain missing Connection, safe handoff, use granted Actions | No Connection mutation |
| Autonomy | Select/link Action evidence, preserve job status rule | Existing role rules; no Connection mutation |
| Guide | Teach concepts and run non-mutating tour | No writes by tour |
| Deck | Safe relationships/status/usage observation | Read-only |
| Credentials | Presence/validity status only | Read-only |

No new Capabilities tab is introduced.

## Integrations inventory

Connected Actions appear as a real section before the existing app/backlog grid.

Required states:

- First-use explanation of Connection vs Action.
- Search by Action name, provider, safe destination host, permitted Agent, and provenance label.
- Cards show provider, friendly name, lifecycle, explicit Agents, last test, last use, and optional Skill/schedule/job provenance.
- Management controls: Test, Review, Disable, Replace Connection, Revoke, safe Delete.
- Missing key and daemon/app offline are distinct from no Actions configured.
- Slack send-only recipe remains visually/textually separate from full Slack backlog.

## Setup route and safe parameters

Base route:

```text
/capabilities?tab=integrations&setup=action
```

Allowed optional parameters:

```text
provider=<slack|discord|zapier|make|n8n|generic>
agent=<active agent id>
job=<known origin job id>
action=<known Action id for detail/resume>
intent=<capped display-only text>
return=<known internal return token>
```

Forbidden parameters include endpoint/url/webhook/token/secret/sample/body/template/header/credential. The parser allowlists keys, caps intent, validates known ids server-side before mutation, and ignores malformed/stale/unauthorized values. Invalid links render the blank setup/inventory rather than a broken overlay.

## Eight-step setup state machine

| Step | Default content | Advance gate |
|---|---|---|
| 1. Outcome | “What should happen?” friendly purpose/name, optional safe origin context | Non-empty purpose/name |
| 2. Provider | Recipe cards and explicit limitations | One supported recipe selected |
| 3. Connection | Provider instructions and write-only URL | Saved encrypted Connection or deliberate draft exit |
| 4. Data | Friendly required fields/chips and safe samples; Advanced hides method/templates/params | Definition valid; required samples present before test |
| 5. Who and when | Agent selection, optional Skill path, shared schedule builder | At least one intended effective grant; schedule valid if present |
| 6. Test | Review minimal real sample and real-effect warning | Current-version test completed successfully |
| 7. Review | Destination/effect/data/provider limitation/roles/grant/schedule/evidence | Member acknowledgement if required; current version unchanged |
| 8. Activate | Explicit human action and structured result | Activation coordinator result |

Back navigation preserves safe draft state but never repopulates/reveals the saved endpoint. Leaving after endpoint save clears the plaintext from browser component state.

## Default vs Advanced disclosure

Default UI must not show:

- MCP/tool ids.
- HTTP method names.
- Raw JSON.
- Template placeholders.
- Schema-library/type jargon.
- Allowlists.
- Cron expressions.

Advanced Generic Webhook may show GET/POST/PUT/PATCH, structured query/body fields, typed parameter definitions, and advanced schedule syntax with explanatory copy. It still never supports custom headers, credentials, raw bodies, dynamic destinations, DELETE, private targets, or arbitrary code.

Every non-secret text/value control is protected by the shared recognized-provider secret validator. A recognized Connection address in a name, description, purpose, input label/description/sample, handoff value, Skill field, or schedule description is rejected before persistence. The error names the field generically, never repeats the value, and links to protected Connection entry. Generic ordinary URLs remain usable and the UI does not claim universal secret recognition.

## Test interaction

- Button copy states that test is real and may trigger downstream automation.
- Recipe supplies the smallest safe labeled sample; Generic requires the owner to confirm their sample.
- Success/failure copy is sanitized; no response body or endpoint.
- Test rate limit displays retry timing without automatic retry.
- Any execution-affecting edit moves the flow back to untested/stale.

## Review interaction

Review must name:

- Provider and safe destination host.
- Exact send/trigger effect and what the recipe cannot do.
- Input fields/data categories sent.
- Direct Agent or Skill-derived grant path.
- Every role able to chat with selected Agents.
- Separate member-exposure warning/checkbox when applicable.
- Human-readable schedule/timezone and initial enabled/disabled decision.
- Origin job evidence and the fact that evidence does not mark the job live.

Review never shows endpoint path/query, encrypted material, raw request body, or technical capability id by default.

## Agent and Skill pickers

- Connected Actions are a separate searchable section from static tools.
- Each option shows friendly Action name, provider, active state, and concise effect.
- “Unrestricted tools” copy explicitly says built-in capabilities only.
- Inactive/revoked/missing selected ids remain visible with drift and a link to Integrations.
- Skill editor stores Action ids in existing `tools` but presents them separately.

## Shared schedule builder

Default presets:

- Daily.
- Weekdays.
- Weekly with day selector.
- Monthly with day selector.
- Local time selector.
- Visible installation timezone.

Advanced exposes a validated custom five-field expression. The same component/copy is used in Action setup, New Automation, and Edit Automation. Bundled schedules are prepared disabled; enabling is a separately reviewed choice.

## Chat handoff and secret guard

- If an external effect is missing, the agent explains the missing Connection and links to the safe setup route.
- Browser composer detects a recognized provider webhook before send and offers “Open Connections.”
- App proxy repeats detection for forged/non-browser clients before forwarding or persistence.
- Telegram/channel ingress redacts before logs/turn persistence.
- Agent receives only that a secret was withheld and must direct an owner/admin to Integrations.
- General guidance always says never paste a webhook URL in chat because generic secrets cannot be recognized perfectly.
- No `create_custom_tool`/`create_action` chat tool and no secret-bearing SSE card.

## Autonomy interaction

- Job brief distinguishes: existing skill/cron capability; missing external Connection; genuine application code.
- Active Actions appear in LinkPicker under display label Actions.
- Selection persists `kind='tool'`, id, and friendly denormalized label.
- Manual Tool/API entry remains available for code-defined artifacts.
- Activation from job returns to the same drawer and links evidence without marking live.

## Guide interaction

Concept graph adds:

```text
Agent → equips Skill → grants Action → uses Connection
Action → can support Evidence
```

Add capability category, definitions/examples/not-confused-with text, icons, edges, and layout in both locales.

Tour `connect-an-action`:

- Whole-tour owner/admin gate.
- Starts in Guide/explanation, routes to Integrations.
- Uses literal unique `data-tour` anchors.
- Opens Add Connection only by the human's click.
- Explains recipes, write-only secret, real Test, Review, Activate.
- Ends before secret entry or mutation with safe handoff chips.
- Unknown/ineligible deep link degrades to plain page.

## Deck interaction

- Action nodes are visually distinct from Agent and Skill nodes.
- Links: direct Agent→Action and Skill→Action; Skill remains linked to equipped Agents by existing graph.
- Node detail shows safe status/provider/grants/provenance/usage/failure summary.
- Click routes to `/capabilities?tab=integrations&action=<id>`.
- Usage copy labels `mcp__business-os__<action>` entries as connected Actions.
- No edit/test/activate control, endpoint, args, payload, or response.

## Contextual exits after activation

- Continue with Agent: new conversation with editable unsent draft.
- View Automation: open exact cron detail.
- Return to Job: reopen exact origin job drawer.
- Manage Agent access: open exact Agent detail.

Only relevant exits appear. Links use safe ids and never carry endpoint/sample/payload.

## Accessibility and responsive contract

- Both Spanish and English message trees remain key-parity complete.
- Both light and dark themes maintain visible status/focus contrast.
- Single-column mobile setup and inventory; no clipped review information.
- Every step/control usable by keyboard.
- Focus moves into setup/review overlays and restores to invoking control on close.
- Status changes, test results, validation blockers, and partial activation are announced.
- Secret field has safe password-like behavior and never offers reveal-after-save.
- Tour anchors and coach marks preserve existing focus/inert rules.

## UI state truth table

| State | Primary label | Disabled controls | Recovery |
|---|---|---|---|
| No endpoint | Connection needed | Test, Activate | Add/replace Connection |
| Untested | Ready to test | Activate | Run real minimal test |
| Failed test | Test failed | Activate | Review sanitized reason, retry/edit |
| Current test | Ready to activate | — | Review and activate |
| Active | Active | — | Use, test, disable, replace, revoke |
| Disabled | Disabled | Runtime use | Review/retest/reactivate |
| Revoked | Revoked | Test/activate/use until replaced | Replace, test, review |
| Stale | Retest required | Activate/use | Test current definition |
| Daemon offline | Runtime unavailable | Availability-dependent actions | Retry/diagnose; preserve app truth |
| Missing key | Connection credentials unavailable | Add/replace/test/activate/execute | Configure stable installation key |
| Partial activation | Schedule/runtime needs attention | Failed stage only | Retry incomplete stage |
| Rate limited | Try again later | Test/use until window | Show retry timing; no automatic storm |
