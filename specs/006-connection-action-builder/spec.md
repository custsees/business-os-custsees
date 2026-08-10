# Feature Specification: Connection & Action Builder

**Feature Branch**: `feat/006-connection-action-builder`  
**Feature Directory**: `specs/006-connection-action-builder`  
**Created**: 2026-08-09  
**Status**: Draft  
**Input**: User description: "Make the custom-tool proposal consistent with the product's existing agent, skill, job, Guide, Capabilities, Autonomy, and Deck standards so a non-technical owner can connect an external outcome without learning tool schemas or exposing secrets."

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Connect a useful external action (Priority: P1)

As a non-technical owner or administrator, I can choose a familiar provider recipe, paste the provider's connection address in a protected field, describe who may use it and what information it needs, send a small real test, review the result in plain language, and activate the Action without seeing internal tool terminology.

**Why this priority**: This is the minimum complete customer outcome. Until a user can safely connect and prove one real action, the feature does not reduce technical burden or create business value.

**Independent Test**: Give a representative non-technical owner a provider-created connection address and ask them to make the Operator agent send a test message. The story passes when the owner completes setup, understands the send-only limitation, and activates the Action without using advanced fields or outside technical help.

**Acceptance Scenarios**:

1. **Given** an owner with no existing Connections, **When** they open Capabilities → Integrations, **Then** they see a plain-language explanation of Connections and Actions plus a clear entry point to connect an Action.
2. **Given** the owner starts setup, **When** they choose Slack, Discord, Zapier, Make, or n8n, **Then** the flow supplies a provider-specific recipe, brief setup instructions, and an explicit statement of what the recipe can and cannot do.
3. **Given** the owner enters a valid connection address, chooses an agent, defines the required information, and sends a successful minimal test, **When** they reach review, **Then** the system summarizes the destination, effect, permitted agent, permitted chat roles, information sent, and optional schedule in plain language.
4. **Given** all activation conditions are satisfied, **When** the owner confirms activation, **Then** the Action becomes available only to the selected agent or Skill and the user sees a truthful active state.
5. **Given** the owner has not completed a current successful test, **When** they try to activate, **Then** activation is blocked and the flow explains exactly what remains.

---

### User Story 2 - Keep secrets and permissions safe (Priority: P1)

As an owner, I can trust that a connection address containing a secret is write-only, that chat never asks for or repeats it, and that an Action is unavailable to every agent unless I grant it explicitly.

**Why this priority**: An approachable setup flow cannot come at the cost of leaking credentials or silently expanding the fleet's ability to cause external side effects.

**Independent Test**: Configure an Action, exercise setup, chat, execution, observability, export, error, and recovery paths with owner, admin, and member accounts, and verify that the secret is never displayed while every permitted and denied invocation matches the explicit grants.

**Acceptance Scenarios**:

1. **Given** a saved Connection, **When** any user revisits its details, **Then** they can see connection status and replacement controls but cannot reveal or copy the stored address.
2. **Given** a user pastes a recognized secret-bearing provider address into chat, **When** they attempt to send it, **Then** the product withholds or redacts the secret and directs an owner or administrator to the protected setup flow.
3. **Given** an active Action granted only to Operator, **When** another agent is used, **Then** that agent cannot discover or invoke the Action.
4. **Given** an agent has unrestricted access to built-in capabilities, **When** no direct or Skill-derived Action grant exists, **Then** the custom Action remains unavailable.
5. **Given** an Action is granted to an agent that members can chat with, **When** an owner reviews activation, **Then** the review names that exposure and requires a separate acknowledgement before activation.
6. **Given** a member can use a permitted agent, **When** the member requests the granted Action, **Then** the Action may run while Connection management and secret metadata remain unavailable to the member.

---

### User Story 3 - Resume a job or chat request that needs a Connection (Priority: P2)

As a user describing an outcome in chat or starting from an Autonomy job, I can be guided to the exact non-secret setup flow and then resume the original work after an owner completes the Connection.

**Why this priority**: The product standard is that users express outcomes and the fleet assembles capabilities. A safe handoff preserves that experience when a credential must be entered outside chat.

**Independent Test**: Start from a job such as “send a weekly leadership summary” with no matching Connection. The story passes when chat explains the missing prerequisite, opens a correctly prefilled setup flow without a secret in the link, and resumes with the original agent/job context after activation.

**Acceptance Scenarios**:

1. **Given** a request requires an external destination that is not connected, **When** an agent evaluates the request, **Then** it explains the missing Connection and offers a safe handoff carrying only provider, purpose, agent, schedule intent, and originating job context.
2. **Given** an owner opens that handoff, **When** setup loads, **Then** the non-secret context is prefilled and the owner still enters the connection address only in the protected UI.
3. **Given** setup originated from a job or chat request, **When** the owner reviews activation, **Then** one review can cover the Action grant, an optional supporting Skill, an optional disabled schedule, and job evidence without creating duplicates.
4. **Given** the setup is completed, **When** the user returns to the originating context, **Then** the product can continue the intended workflow without asking them to restate the goal.
5. **Given** the setup is abandoned, **When** the user returns later, **Then** the draft and its origin context remain understandable and no external effect has been enabled.

---

### User Story 4 - Schedule the Action without cron expertise (Priority: P2)

As a non-technical owner, I can describe when an Action should run using friendly presets and ordinary scheduling choices, while advanced schedule syntax remains optional and clearly separated.

**Why this priority**: Many useful external Actions are recurring. Requiring technical schedule syntax would recreate the same usability barrier this feature is intended to remove.

**Independent Test**: Ask a user to configure “every Friday at 4 PM” and confirm the review shows the same local time, recipient, payload purpose, and initial disabled state before the schedule is enabled.

**Acceptance Scenarios**:

1. **Given** an Action setup includes recurring intent, **When** the owner chooses a common frequency, day, time, and timezone, **Then** the review restates the schedule in ordinary language.
2. **Given** an uncommon schedule is required, **When** an advanced user opens custom scheduling, **Then** they can define it without forcing technical controls on the default journey.
3. **Given** a job-originated bundle includes a schedule, **When** the Action is activated, **Then** the schedule remains disabled until separately confirmed so activation cannot accidentally start recurring external effects.

---

### User Story 5 - Manage lifecycle, failures, and drift honestly (Priority: P2)

As an owner or administrator, I can find every Connection and Action in its established home, understand its real status, replace or revoke the secret, retest changed definitions, and see where inactive or missing Actions affect Agents, Skills, jobs, and schedules.

**Why this priority**: External endpoints expire, definitions change, and dependencies drift. Clear recovery is necessary for ongoing trust after initial setup.

**Independent Test**: Move an Action through draft, failed test, ready, active, disabled, replaced, revoked, unreachable, rate-limited, and partial-activation conditions and verify each surface reports the same actionable truth.

**Acceptance Scenarios**:

1. **Given** a draft has no connection address, **When** it is viewed, **Then** its status says a Connection is needed and test/activation are unavailable.
2. **Given** a definition or connection address changes after testing, **When** the owner revisits it, **Then** the previous test is visibly stale and activation requires a new successful test.
3. **Given** an invocation fails or is rate-limited, **When** the owner inspects the Action, **Then** they see a safe summary, retry guidance, and no secret or sensitive payload.
4. **Given** an active Agent, Skill, job, or schedule refers to an inactive or revoked Action, **When** the related surface is viewed, **Then** it shows a consistent drift warning and a link back to the Action's management location.
5. **Given** the owner revokes a Connection, **When** any agent or schedule later tries to use it, **Then** execution is denied and the product reports that reconnection is required.
6. **Given** an activation bundle succeeds only partly, **When** the owner sees the result, **Then** completed and incomplete items are listed separately and retrying does not duplicate completed artifacts.

---

### User Story 6 - Learn the model and move freely across the product (Priority: P3)

As a user, I can understand how an Agent, Skill, Action, and Connection relate, follow a guided tour into the real setup surface, and move between related objects without encountering conflicting vocabulary or a second management home.

**Why this priority**: Consistent concepts reduce training and support needs, particularly for people who first encounter the feature from Guide, Autonomy, chat, or an Agent editor rather than Integrations.

**Independent Test**: Run the Guide journey in both supported languages and follow links among Guide, Integrations, Agent, Skill, and Autonomy contexts. The story passes when terminology, permissions, status, and ownership remain consistent and the tour performs no write.

**Acceptance Scenarios**:

1. **Given** a user opens Guide, **When** they explore the concept map, **Then** it teaches “Agent equips Skill, Skill can grant Action, Action uses Connection” in plain language.
2. **Given** an eligible owner or administrator runs the “Connect an Action” tour, **When** it reaches the handoff, **Then** it opens the actual Integrations flow without entering a secret or making a change automatically.
3. **Given** a member or a user without the required module follows the same tour link, **When** the destination is unavailable, **Then** the Guide degrades safely without a broken overlay or unauthorized controls.
4. **Given** a user edits an Agent or Skill, **When** they inspect its capabilities, **Then** custom Actions are visibly separate from built-in tools and inactive grants show drift rather than silently disappearing.
5. **Given** a user searches for setup help, **When** results mention Slack or another launch provider, **Then** the send-only recipe is clearly distinguished from a full provider integration.

---

### User Story 7 - Observe outcomes without creating another control plane (Priority: P3)

As an owner or administrator, I can see public Action availability, relationships, recent usage, and safe failure summaries in the Command Deck, while Autonomy can cite an Action as evidence without claiming the underlying job is automatically live.

**Why this priority**: The established product separates configuration, execution evidence, and observability. Preserving those boundaries prevents conflicting state and duplicated management experiences.

**Independent Test**: Activate and invoke an Action, link it to an Autonomy job, and inspect the Deck. The story passes when both surfaces show consistent public metadata and links while neither exposes secrets, payload contents, or mutation controls.

**Acceptance Scenarios**:

1. **Given** an active Action, **When** an owner views the Deck, **Then** they can see its safe name, status, provider, Agent/Skill relationships, usage counts, and a link to Integrations for management.
2. **Given** an Action has failed invocations, **When** it appears in the Deck, **Then** only redacted operational summaries are shown.
3. **Given** an Autonomy job needs external evidence, **When** an eligible user selects evidence, **Then** active Actions are searchable as Action-labeled tool evidence.
4. **Given** an Action is linked as evidence, **When** the link is saved, **Then** the job is not automatically marked live; job status remains a separate explicit decision.
5. **Given** a member can view an Autonomy board but not the Deck, **When** the linked Action is displayed, **Then** the member sees a stable human-readable label without gaining Deck or Connection-management access.

### Edge Cases

- A provider recipe exists, but the customer has not created the corresponding incoming webhook or trigger.
- A connection address is valid in form but belongs to the wrong supported provider host.
- A connection address resolves to a private, local, loopback, metadata, or otherwise unsafe destination.
- A provider redirects a request to an unapproved or private destination.
- A user pastes a recognized webhook secret into chat, a name field, a description, or another non-secret field.
- A generic secret-bearing address cannot be confidently recognized without blocking legitimate ordinary links.
- The connection succeeds during setup but expires, is deleted at the provider, or starts rejecting requests later.
- The Action definition changes after a successful test but before activation.
- The selected agent becomes inactive, is deleted, changes role visibility, or loses its grant before activation.
- A Skill grants an Action but is no longer equipped by any active permitted agent.
- An Action has both a direct agent grant and an inherited Skill grant; removing one path must not remove valid access through the other.
- A member-visible agent is selected after the owner previously reviewed a more restrictive role set.
- Two activation requests or retries arrive nearly simultaneously.
- A retry follows an ambiguous provider timeout where the external system may already have received the request.
- A provider rate limit is reached, including the limit on real setup tests.
- The app is reachable but the agent runtime is temporarily offline, or the runtime is reachable but cannot refresh the current Action definition.
- A recurring schedule reaches its run time while the Action is disabled, revoked, stale, or temporarily unavailable.
- A partial bundle creates the Action but fails to create or link the optional Skill, schedule, or job evidence.
- A user opens an old or malformed prefilled setup link containing unsupported identifiers or attempted secret parameters.
- A recipe is renamed or updated while an existing Action still uses an older definition version.
- Slack's send-only webhook recipe and the backlog item for a full Slack integration appear in the same catalog or search result.
- An advanced generic webhook needs authentication headers, inbound events, multiple endpoints, or arbitrary request logic that v1 does not support.
- An Action is deleted or revoked while still referenced from Agent, Skill, schedule, Autonomy, or Deck history.
- A member can chat with an authorized agent but attempts to reach protected Connection management through a copied deep link.
- A tour is launched in an unsupported role, disabled module, narrow viewport, or different language.

## Requirements *(mandatory)*

### Functional Requirements

#### Product language and ownership

- **FR-001**: The product MUST use **Connection** for the protected external destination and **Action** for the capability that produces an outcome; **tool** MAY appear only in advanced or internal explanatory contexts.
- **FR-002**: Capabilities → Integrations MUST be the single management home for creating, editing, testing, activating, disabling, replacing, revoking, and deleting Connections and Actions.
- **FR-003**: The feature MUST NOT add a separate Capabilities tab or make Guide, Agent, Skill, Autonomy, chat, or Deck into a second management surface.
- **FR-004**: All affected surfaces MUST use consistent names, statuses, permissions, and relationship descriptions in both supported languages.
- **FR-005**: The default experience MUST explain outcomes and limitations in user language without requiring knowledge of tool schemas, request bodies, authentication mechanics, or schedule syntax.

#### Recipe-led setup

- **FR-006**: The initial recipe catalog MUST include Slack send-message, Discord send-message, Zapier trigger, Make trigger, n8n trigger, and an Advanced Generic Webhook.
- **FR-007**: Each recipe MUST state its exact direction and limitation before secret entry; send-only recipes MUST NOT imply read access, workspace browsing, history access, or a full provider integration.
- **FR-008**: Slack's send-only webhook Action MUST remain visibly distinct from the separately planned full Slack integration wherever both could appear.
- **FR-009**: The setup journey MUST progress through purpose, provider, protected Connection entry, who/when/data choices, real minimal test, plain-language review, and activation.
- **FR-010**: The default recipe path MUST expose only the fields needed for the selected outcome; uncommon controls MUST remain in an explicitly advanced path.
- **FR-011**: The system MUST validate provider-specific destination rules where the recipe has a stable public destination pattern.
- **FR-012**: The Advanced Generic Webhook MUST be described as an outbound, public, fixed-destination action with a deliberately narrower safety envelope than arbitrary integration code.
- **FR-013**: One Connection MUST expose exactly one Action in the initial release.

#### Lifecycle and activation truth

- **FR-014**: A newly started Action MUST remain an inactive draft until all activation requirements are satisfied.
- **FR-015**: A draft MUST have distinct, understandable states for no Connection, untested, test failed, ready for review, active, disabled, revoked, stale, temporarily unavailable, rate-limited, and partially activated conditions.
- **FR-016**: A test MUST cause a real, minimal, clearly labeled downstream effect and MUST warn the user before it runs.
- **FR-017**: Real setup tests MUST be rate-limited and MUST avoid sending more data than is needed to prove the Connection.
- **FR-018**: Activation MUST require a currently valid successful test, at least one effective agent grant, a complete review, and any role-exposure acknowledgement required by the selected agent.
- **FR-019**: Changing the Connection, provider recipe, parameters, or outcome definition MUST invalidate the previous test and require retesting before activation.
- **FR-020**: The final review MUST state the destination, effect, permitted agent or Skill, roles able to cause the effect through chat, information sent, schedule if any, and material provider limitations.
- **FR-021**: Disabling or revoking an Action MUST prevent new invocations without erasing the historical record needed for safe observability.
- **FR-022**: Replacing a Connection MUST be available without revealing the previous secret and MUST make prior test evidence stale.

#### Roles and grants

- **FR-023**: Only owners and administrators MUST be able to list management metadata or create, edit, test, activate, disable, replace, revoke, or delete a Connection or Action.
- **FR-024**: Members MUST NOT see mutation controls, protected Connection metadata, or secret-management details.
- **FR-025**: A member MAY cause an active Action to run only by chatting with an agent they are permitted to use and only when that agent has an effective grant for the Action.
- **FR-026**: Every custom Action MUST require an explicit direct agent grant or a grant inherited from an equipped active Skill.
- **FR-027**: Broad or unrestricted built-in-tool access MUST NOT grant any custom Action.
- **FR-028**: Effective access MUST reflect the union of valid direct Action grants and valid grants from equipped Skills, without one grant path incorrectly overriding another.
- **FR-029**: Every attempted external effect MUST authorize the current Action state, current Agent state, and current direct or active-Skill grants. Authenticated app-user turns MUST also authorize the initiating user's current role and access to that Agent; channel turns MUST carry an explicit channel actor admitted through that channel's current authorization boundary; scheduled effects MUST use an explicit system actor context. Delegated turns MUST preserve whichever actor originated them.
- **FR-030**: Selecting an agent available to members MUST trigger a separate, explicit review acknowledgement that members may cause the external effect through that agent.
- **FR-031**: A material change to an agent's audience after review MUST invalidate the prior role-exposure acknowledgement.

#### Secret and outbound safety

- **FR-032**: A Connection secret MUST be write-only after entry; no user, agent, observability surface, response, export, transcript, log, cache, error, link, or notification may reveal it.
- **FR-033**: Secret values MUST remain confined to the protected application boundary responsible for executing the Action and MUST NOT be sent to the conversational agent runtime.
- **FR-034**: The product MUST never ask a user to enter a Connection secret in chat.
- **FR-035**: Recognized secret-bearing provider addresses entered into chat MUST be blocked or redacted before persistence and replaced with guidance to open the protected setup flow.
- **FR-036**: The product MUST acknowledge that generic secret URLs cannot always be detected; it MUST avoid pretending the guard can recognize every possible credential.
- **FR-037**: Outbound execution MUST reject private, local, loopback, link-local, metadata-service, malformed, or otherwise unsafe destinations, including unsafe redirect targets.
- **FR-038**: The initial release MUST NOT accept user-defined authentication headers, bearer tokens, arbitrary executable code, inbound webhooks, or private-network destinations.
- **FR-039**: Operational records MUST contain only redacted metadata needed to understand outcome, timing, safe destination identity, error class, and grant context; request payload contents MUST NOT be retained by default.

#### Execution reliability

- **FR-040**: Each Action invocation MUST be tied to a non-secret unique invocation identity so retries can be recognized.
- **FR-041**: Repeating the same activation or invocation request MUST NOT create duplicate product artifacts or duplicate outbound effects when the provider outcome is known.
- **FR-042**: When a provider timeout leaves the external outcome uncertain, the product MUST report the ambiguity honestly instead of claiming success or automatically retrying in a way that may duplicate the effect.
- **FR-043**: Rate-limited, unavailable, denied, stale, and revoked Actions MUST fail safely with an actionable user-facing explanation.
- **FR-044**: The daemon MAY retain an older secret-free public Action schema during a transient refresh failure, but cached presence MUST NOT authorize an external effect. Every invocation MUST be reauthorized and validated against current application state; if the app or current Action definition cannot be obtained, execution MUST fail closed, and no secret-bearing or locally executable fallback is permitted.

#### Job, chat, Skill, and schedule assembly

- **FR-045**: Chat and job flows MAY recommend a recipe and create a non-secret setup handoff, but MUST NOT create, receive the secret for, test, or activate an Action conversationally.
- **FR-046**: A setup handoff MUST carry only non-secret intent such as provider, purpose, selected agent, schedule intent, return location, and originating job.
- **FR-047**: Unsupported, unauthorized, stale, or malformed handoff values MUST be ignored safely while leaving the base setup page usable.
- **FR-048**: Direct setup from Integrations MUST be able to create and grant the Action without forcing creation of a Skill or schedule.
- **FR-049**: Setup originating from a job or chat request MAY additionally prepare one supporting Skill, one optional schedule, and one job-evidence link in the same review.
- **FR-050**: Any schedule prepared during bundled activation MUST start disabled and require separate confirmation before recurring execution begins.
- **FR-051**: The default schedule builder MUST support common frequency, day, local time, and timezone choices in plain language; custom schedule expressions MUST remain optional and advanced.
- **FR-052**: Bundled activation and retries MUST be idempotent, MUST report partial success precisely, and MUST allow incomplete pieces to be resumed without duplicating completed pieces.

#### Cross-product reflection

- **FR-053**: Agent management MUST show custom Action grants separately from built-in tools and MUST show drift when a referenced Action is inactive or unavailable.
- **FR-054**: Skill management MUST allow an owner or administrator to grant active Actions to a Skill and MUST show drift for inactive grants.
- **FR-055**: Chat MUST explain missing Connections truthfully, MUST not claim a provider is connected merely because a recipe exists, and MUST preserve the user's original outcome through the safe handoff.
- **FR-056**: Autonomy MUST allow an active Action to be selected as Action-labeled tool evidence without automatically changing the job's lifecycle status.
- **FR-057**: Autonomy evidence shown to members MUST retain a stable, human-readable label without granting access to protected management or Deck views.
- **FR-058**: Guide MUST add Connection and Action as first-class concepts and teach the relationship “Agent equips Skill, Skill can grant Action, Action uses Connection.”
- **FR-059**: Guide MUST provide a non-mutating “Connect an Action” journey for eligible owners and administrators that hands off to the real setup flow and degrades safely for ineligible users.
- **FR-060**: The Command Deck MUST remain read-only and show only public Action identity, current availability, Agent/Skill relationships, safe usage summaries, and a deep link to Integrations.
- **FR-061**: The Command Deck MUST NOT display secrets, request payloads, secret-bearing errors, or mutation controls.
- **FR-062**: Search, empty states, help copy, setup review, drift warnings, and status labels across affected surfaces MUST use the same Connection/Action vocabulary.

#### Scope boundaries

- **FR-063**: The initial release MUST NOT support arbitrary code, arbitrary request bodies beyond the defined parameter model, custom authentication headers, OAuth authoring, inbound webhooks, private/LAN targets, or external tool servers.
- **FR-064**: Full provider integrations for Slack, Discord, Google, Notion, or other platforms MUST remain separate work and MUST NOT be represented as delivered by these send-only recipes.
- **FR-065**: The initial release MUST NOT support multiple Actions per Connection, automated secret rotation, automatic Autonomy job activation, or a custom secret-bearing chat card protocol.
- **FR-066**: The feature MUST work consistently for the web and supported desktop experiences, responsive layouts, owner/admin/member role boundaries, and both supported languages without adding a localization exemption.
- **FR-067**: An Action MUST accept no more than 20 declared inputs, limited to text, number, and yes/no values; every input MUST have a unique stable name, human-readable label, purpose description, required/optional state, and a safe sample when required for testing.
- **FR-068**: The system MUST reject undeclared inputs, duplicate names, incomplete required inputs, and any input used to alter the destination, credentials, or structural field names.
- **FR-069**: The Advanced Generic Webhook MUST support only GET, POST, PUT, and PATCH against one fixed public secure destination with structured query or message data; DELETE, arbitrary raw requests, and model-controlled destinations MUST remain unavailable.
- **FR-070**: Normal Action invocations MUST be limited to 30 attempts per Action in any rolling five-minute period, while real setup tests MUST be limited separately to 10 attempts per Action in the same period.
- **FR-071**: Each Action MUST receive a system-generated stable identity that cannot collide with or impersonate any built-in capability or another Action.
- **FR-072**: Safe deletion MUST be blocked while an Action has active Agent, Skill, schedule, or job dependencies; the owner MUST be guided to remove dependencies or use disable/revoke instead.
- **FR-073**: If the installation is missing or has lost the credential protection required for Connections, existing safe metadata MUST remain readable while add, replace, test, activate, and execute operations remain unavailable with an honest configuration message.
- **FR-074**: Installation guidance MUST explain that each installation requires its own protected Connection credential, that it must never be committed or reused across customers, and that losing it makes existing Connections unavailable until replaced.

#### Harness alignment and operational completeness

- **FR-075**: The default non-technical journey MUST NOT expose internal capability identifiers, request methods, raw structured data, template placeholders, validation-library types, allowlist terminology, or schedule expressions.
- **FR-076**: Every active Action MUST appear to the selected agent as one individually named capability, and activation, disablement, revocation, definition changes, and grant changes MUST take effect by the agent's next interaction without requiring an owner to restart a service manually.
- **FR-077**: The same plain-language schedule builder and scheduling vocabulary MUST be used by both the Action setup journey and existing Automations create/edit journeys so users do not learn two scheduling models.
- **FR-078**: Agent and Skill management MUST provide searchable Action selection by friendly name and provider, show a concise permission summary, and retain inactive or revoked selections as visible drift warnings until the user resolves them.
- **FR-079**: Adding connected Actions as Autonomy evidence MUST preserve the existing ability to record manual evidence for shipped tools and application interfaces that have no connected Action record.
- **FR-080**: Capabilities guidance MUST explain that connected Actions join the product's internal capability server alongside built-in tools, that webhook Actions are application-managed outbound calls rather than external tool-server connections, and that connecting arbitrary external tool servers remains unavailable.
- **FR-081**: Every outbound attempt MUST stop after 30 seconds, MUST stop reading after 64 KiB of response data, and MUST follow no more than three redirects, with the full public-destination safety check repeated at every destination.
- **FR-082**: External response content MUST be treated as untrusted text, MUST never be executed or imported, and MUST have echoed Connection values and recognized credentials redacted before it can reach an agent, transcript, or user-visible diagnostic.
- **FR-083**: Introducing the feature MUST grant zero custom Actions to existing Agents or Skills automatically; access begins only through an explicit grant created after the feature is available.
- **FR-084**: The Integrations inventory MUST be searchable and MUST show each Action's friendly name, provider, lifecycle state, permitted agents, last test, last use, and generated Skill/schedule/job provenance without exposing the Connection or payload.
- **FR-085**: After activation, the user MUST receive context-preserving exits to continue with the selected Agent, view the related Automation, return to the originating job, or manage Agent access; any prepared chat message MUST remain editable and unsent until the user submits it.
- **FR-086**: All setup and management journeys MUST remain usable in both themes, at desktop and mobile widths, with keyboard-only navigation, visible focus, restored focus after overlays, and meaningful screen-reader names and status announcements.
- **FR-087**: Recognized secret-bearing provider addresses MUST be rejected before persistence when entered into any non-secret field, including Action names, descriptions, purposes, input labels/descriptions/samples, handoff context, Skill metadata, or schedule descriptions. The response MUST identify the affected field generically and direct the user to protected Connection entry without echoing the rejected value; generic unrecognized URLs remain subject to FR-036's documented detection limitation.

### Key Entities *(include if feature involves data)*

- **Connection**: The protected authorization to send data to one fixed external destination. It owns the write-only secret, provider identity, connection health, replacement/revocation state, and safe destination label. One Connection backs one Action in the initial release.
- **Action**: A named external outcome available to the fleet, such as “Send leadership update.” It owns its purpose, recipe, input definition, lifecycle state, definition version, test validity, safe public metadata, and relationships to grants and usage.
- **Provider Recipe**: A curated setup pattern that defines the provider-specific outcome, minimum information required, destination rules, test behavior, and explicit limitations. Recipes exist before any customer Connection and do not prove that a provider is connected.
- **Action Grant**: An explicit authorization connecting an Action either directly to an Agent or indirectly through a Skill. Grants are independent of built-in tool access and determine effective runtime availability.
- **Activation Review**: The user's recorded confirmation of destination, effect, effective grants, chat-role exposure, data sent, provider limitations, and schedule intent for the current Action definition.
- **Action Test**: A real minimal attempt proving the current Connection and current Action definition. Test validity belongs to a specific definition version and becomes stale after a material change.
- **Action Invocation**: One authorized attempt to perform the external effect. It records a unique identity, safe actor kind/source, outcome metadata, timing, and redacted failure information without retaining secrets, raw channel identifiers, submitted roles, or payload contents.
- **Setup Handoff**: A non-secret link between chat or an Autonomy job and the protected setup flow. It preserves intent and return context but never contains credentials.
- **Activation Bundle**: The optional job/chat-originated assembly of an Action grant, supporting Skill, disabled schedule, and Autonomy evidence under one review, with independently reportable results.
- **Drift Reference**: A relationship from an Agent, Skill, schedule, job, or observability record to an Action that is inactive, revoked, missing, stale, or otherwise unavailable.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: At least 90% of representative non-technical owner/admin testers can configure a launch-provider recipe and reach ready-for-activation in five minutes or less, on their first attempt, without opening advanced controls or receiving technical assistance.
- **SC-002**: In acceptance testing, 100% of activated Actions have a current successful test, at least one effective explicit grant, a completed review, and any required member-exposure acknowledgement.
- **SC-003**: Across setup, chat, execution, failure, observability, export, refresh, and recovery tests, zero Connection secrets appear in user-visible output, links, transcripts, logs, cached definitions, notifications, or diagnostic records.
- **SC-004**: The complete owner/admin/member, Telegram-channel, delegated-origin, and cron-system authorization matrix passes with 100% of unauthorized management/effect attempts denied and 100% of authorized Agent invocations matching current actor rules and direct or Skill-derived grants.
- **SC-005**: An agent with unrestricted built-in capabilities but no custom Action grant discovers and invokes zero custom Actions in all permission tests.
- **SC-006**: Retrying any tested setup or activation step produces zero duplicate Actions, Skills, schedules, grants, or evidence links; known completed outbound effects are not repeated.
- **SC-007**: At least 95% of usability-test participants can correctly explain the difference between an Agent, Skill, Action, and Connection after completing the Guide journey, without facilitator correction.
- **SC-008**: 100% of affected customer-facing states, controls, warnings, and help content are present and semantically equivalent in Spanish and English, with no untranslated fallback text in the supported journeys.
- **SC-009**: Every affected surface identifies Integrations as the management home, and cross-surface review finds zero competing create/edit/activate controls in Guide, Agent, Skill, Autonomy, chat, or Deck.
- **SC-010**: For every supported lifecycle and failure state, all affected surfaces show the same underlying state and provide an actionable next step; no tested failure is presented as success or silently hidden.
- **SC-011**: In provider-comprehension testing, 100% of participants understand that Slack and Discord launch recipes are send-only and do not represent full workspace integrations before activating them.
- **SC-012**: The “Connect an Action” Guide journey completes without making any data change, routes every eligible user to the real setup flow, and produces no broken or unauthorized overlay for ineligible users.
- **SC-013**: Active Actions can be found and linked as Autonomy evidence in every supported catalog mode, while zero such links automatically mark a job live.
- **SC-014**: Deck inspection after successful and failed invocations exposes 100% of the required safe relationship/status information and zero secret or payload values.
- **SC-015**: At least 90% of users presented with a failed test, stale definition, revoked Connection, partial activation, or rate limit can identify the correct recovery action from the displayed guidance without support.
- **SC-016**: With Connection credential protection intentionally unavailable, 100% of tested create, replace, test, activate, and execute attempts are safely blocked, while safe inventory remains readable and every affected surface identifies the configuration problem without exposing protected data.
- **SC-017**: In 100% of activation, disablement, revocation, definition-change, and grant-change tests, the affected Action availability is correct on the authorized agent's next interaction without manual service intervention.
- **SC-018**: The full owner/admin/member acceptance journey passes in Spanish and English, light and dark themes, desktop and mobile widths, and keyboard-only operation, with no missing accessible name, lost focus, or unannounced blocking status.
- **SC-019**: In security acceptance testing, 100% of private-destination, unsafe-redirect, over-time, and over-size responses are stopped within the stated limits, and zero untrusted response content is executed or treated as an instruction.

## Assumptions

- The primary setup actor is an authenticated owner or administrator; members may use granted Actions through permitted agents but do not manage Connections.
- Capabilities → Integrations, Guide, Agent management, Skill management, Autonomy, chat, and Command Deck already exist and retain their current ownership boundaries.
- Spanish remains the default language and English remains the secondary supported language.
- The initial provider recipes rely on provider-generated incoming webhooks or trigger addresses that users can obtain by following short provider instructions.
- A provider recipe represents a curated outbound effect, not a connected account or proof that the provider is available for a particular installation.
- The default journey optimizes for one fixed destination and one clear external outcome; advanced enterprise integration needs remain out of scope.
- Real connection testing is acceptable because the UI warns the owner and labels the test payload clearly before sending it.
- Job and chat handoffs can preserve non-secret intent and a return destination without transferring authority to manage or activate the Action.
- Existing Agent and Skill access rules remain authoritative; this feature adds an explicit Action-grant dimension rather than replacing role or agent access controls.
- Autonomy evidence and Autonomy lifecycle status remain separate concepts; linking an Action proves a capability relationship but not operational maturity.
- Command Deck remains an observability surface, not a configuration surface.
- Historical usage may retain safe labels and outcomes after revocation or deletion, but never the Connection secret or request payload.
- Exact provider availability, limits, and instructions may evolve; each recipe's displayed limitation must remain truthful for the version being used.

## Validation Measurement Protocol

- SC-001, SC-007, SC-011, and SC-015 are release acceptance measures, not claims that may be satisfied through developer inspection or mocked browser checks.
- Their shared minimum cohort is 20 representative owner/administrator participants who have no implementation knowledge and receive no technical assistance beyond the instructions visible in the product.
- The study MUST exercise at least two launch recipes, including Slack or Discord, and record only start/end time, use of Advanced controls, assistance requested, activation-readiness outcome, concept answers, provider-limitation answer, and selected recovery action. Connection addresses, request payloads, and other protected content MUST NOT be retained.
- SC-001 passes at 18/20 or better within five minutes; SC-007 passes at 19/20 or better; SC-011 passes at 20/20; and SC-015 passes at 18/20 or better.
- If the cohort is unavailable, these criteria MUST remain explicitly unverified in the completion report rather than being inferred from automated or developer-run acceptance tests.
