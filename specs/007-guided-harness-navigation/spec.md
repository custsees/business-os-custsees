# Feature Specification: Guided Capabilities Harness Navigation

**Feature Branch**: `feat/007-guided-harness-navigation`  
**Created**: 2026-08-10  
**Status**: Draft  
**Input**: Approved product PRP: `PRPs/epics/capabilities-harness-navigation/01-guided-harness-navigation.md`

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Start from the work to automate (Priority: P1)

An owner or administrator opens Capabilities and immediately lands on
Automations. They can see that an automation starts recurring work, an Agent
performs that work, and Skills guide how the Agent performs it.

**Why this priority**: This is the core mental model selected by the owner. If
the relationship is not clear before configuration begins, the reordered
navigation has not delivered its value.

**Independent Test**: A first-time participant can open Capabilities, state the
three-part relationship in their own words, and reach Automations without
needing an explanation from an administrator.

**Acceptance Scenarios**:

1. **Given** an owner or administrator opens Capabilities without choosing a
   destination, **When** the page loads, **Then** Automations is the selected
   destination and the primary navigation presents Automations, Agents, and
   Skills in that order.
2. **Given** the primary navigation is visible, **When** a user reads its
   explanation, **Then** it communicates that Automations trigger or schedule
   work, Agents perform it, and Skills guide the work.
3. **Given** a user arrives at an existing direct link to a specific
   Capabilities destination, **When** it loads, **Then** the requested
   destination remains selected and its existing content is available.

---

### User Story 2 - Learn the flow without being distracted (Priority: P1)

A non-technical owner sees a brief progressive orientation that points through
Automations, Agents, and Skills. It helps them understand the relationship but
does not navigate, create, edit, or require them to follow a mandatory wizard.

**Why this priority**: The chosen visual direction adds guidance, not merely a
different tab order. The guidance must remain calm and safe in a configuration
surface.

**Independent Test**: In a fresh browser session, a participant can observe the
orientation, keep control of the selected destination throughout, and use the
primary destinations immediately.

**Acceptance Scenarios**:

1. **Given** a user visits Capabilities for the first time in a browser
   session, **When** the orientation appears, **Then** it moves through only
   Automations, Agents, and Skills once and ends in a stable state.
2. **Given** the orientation is playing or has completed, **When** the user
   selects a primary destination, **Then** only the user's selection changes
   the displayed content.
3. **Given** the user revisits Capabilities in the same browser session,
   **When** the page loads, **Then** the introductory movement does not loop
   or repeatedly demand attention.

---

### User Story 3 - Reach setup surfaces without confusing them for workflow steps (Priority: P2)

An experienced owner can still find Integrations, MCP, and Credentials quickly,
but recognizes that they are setup and access surfaces rather than the three
steps used to get work done.

**Why this priority**: These existing destinations remain important; grouping
must clarify their role without reducing reachability or changing
authorization.

**Independent Test**: A participant can find each setup/access destination from
Capabilities and distinguish it from the primary work-flow group.

**Acceptance Scenarios**:

1. **Given** a desktop-width Capabilities page, **When** the navigation
   renders, **Then** Integrations, MCP, and Credentials appear as a visibly
   separated group on the same navigation bar.
2. **Given** a user selects any setup/access destination, **When** it opens,
   **Then** its existing information and permitted actions are unchanged.
3. **Given** a user views Capabilities on a narrow screen, **When** all
   destinations cannot fit in one line, **Then** every destination remains
   readable and reachable while the primary and setup/access groups remain
   distinguishable.

---

### User Story 4 - Use the explanation with accessibility preferences (Priority: P2)

A keyboard user or a user who prefers reduced motion receives the same
understanding of the harness and can select every destination without losing
focus or relying on motion.

**Why this priority**: The animation is supplementary guidance. It must never
become a barrier to operation or the only way to learn the product model.

**Independent Test**: With reduced motion enabled, a participant can use
Capabilities solely with keyboard navigation and correctly identify the
three-part relationship from visible non-moving information.

**Acceptance Scenarios**:

1. **Given** reduced motion is preferred, **When** Capabilities opens,
   **Then** the directional indicator is static and the explanatory text
   remains available.
2. **Given** a keyboard user moves through the destinations, **When** they
   select a destination with standard keyboard controls, **Then** focus stays
   predictable and the selected destination changes only in response to that
   action.
3. **Given** either visual theme is active, **When** a destination is
   selected, **Then** its selected state is distinguishable without relying
   only on color or motion.

---

### User Story 5 - Confirm the model in the Guide (Priority: P3)

A user who needs more context can open the Guide and see Automation connected
to Agent, Skill, and Action, while Connections and Agent Blueprints retain
their distinct meanings.

**Why this priority**: The page-level explanation and the product Guide must
not teach conflicting models.

**Independent Test**: A participant can use the Guide to explain the path from
an Automation to an Action and can distinguish it from a Connection and an
Agent Blueprint.

**Acceptance Scenarios**:

1. **Given** a user opens the Guide, **When** they inspect the concepts,
   **Then** Automation is available and links to the Automations destination.
2. **Given** a user follows the relevant Guide relationships, **When** they
   read the explanations, **Then** they see Automation leading to Agent,
   Agent to Skill, and Skill to Action.
3. **Given** the Guide displays Connections and Agent Blueprints, **When** a
   user compares them with the harness path, **Then** they are not presented
   as interchangeable workflow steps.

### Edge Cases

- A malformed or unknown Capabilities destination must fall back to the
  Automations landing destination without leaving the page blank.
- If introductory orientation state cannot be remembered, the user still sees
  the explanation, retains control of navigation, and is never blocked.
- If the Automations list is empty, the page offers a clear authorized starting
  action without implying that an Automation, Agent, or Skill has already been
  created.
- If the Automations list contains existing work, orientation does not obscure
  or replace that content.
- On narrow screens or in either supported language, labels must not become
  clipped, hidden, or reachable only through an undiscoverable gesture.
- Existing bookmarks to every explicit Capabilities destination continue to
  work, including destinations that show limited content for the current role.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The Capabilities landing destination MUST be Automations when a
  user does not specify a destination.
- **FR-002**: The primary Capabilities navigation MUST present Automations,
  Agents, and Skills in that exact order.
- **FR-003**: The page MUST display a persistent, understandable explanation
  of the relationship: Automations trigger or schedule work, Agents perform
  it, and Skills guide the work.
- **FR-004**: The primary group MUST include a brief progressive orientation
  that traverses the three primary destinations once per browser session and
  then becomes stable.
- **FR-005**: The orientation MUST not select destinations, move keyboard
  focus, perform a write, or require completion before the user can navigate.
- **FR-006**: Integrations, MCP, and Credentials MUST remain available in the
  same navigation area as a visually and semantically separate setup/access
  group, in that exact order.
- **FR-007**: All existing explicit Capabilities destination links MUST remain
  valid and show the same destination content as before the change.
- **FR-008**: On a narrow display, all six destinations MUST remain readable,
  reachable, and grouped according to their primary or setup/access role.
- **FR-009**: Users who prefer reduced motion MUST receive a non-moving
  orientation state and the same visible explanatory information.
- **FR-010**: Keyboard users MUST retain predictable focus and standard
  destination activation throughout the navigation.
- **FR-011**: Selected and unselected destinations MUST remain distinguishable
  in supported visual themes without relying solely on color or motion.
- **FR-012**: An empty Automations state MUST reinforce the three-step model
  and use only the existing authorized action for creating an Automation.
- **FR-013**: A populated Automations state MUST remain fully usable and must
  not be hidden or displaced by introductory content.
- **FR-014**: The Guide MUST define Automation as a concept that leads to an
  Agent, which leads to a Skill, which leads to an Action.
- **FR-015**: The Guide MUST continue to distinguish Connections and Agent
  Blueprints from the primary Automation-to-Action path.
- **FR-016**: All new or changed user-facing explanation, labels, and Guide
  content MUST be available in both supported languages.
- **FR-017**: The change MUST preserve current authorization boundaries; a
  navigation reordering or orientation state MUST not expose an action to a
  user who could not access it previously.

### Key Entities

- **Primary harness group**: The three owner-facing destinations—Automations,
  Agents, and Skills—that communicate how recurring work is carried out.
- **Setup and access group**: Integrations, MCP, and Credentials—existing
  destinations needed to configure or inspect the environment, but not steps
  in every workflow.
- **Harness orientation**: A short, non-blocking explanation that visually
  reinforces the relationship among the primary harness destinations.
- **Guide concept relationship**: The explanatory path from Automation to
  Agent, Skill, and Action, alongside distinct Connection and Blueprint
  relationships.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: In a moderated first-use check with at least 5 representative
  owners or administrators, at least 4 participants can identify the correct
  Automations → Agents → Skills relationship within 60 seconds of opening
  Capabilities, without facilitator explanation.
- **SC-002**: In the same check, at least 4 of 5 participants can reach
  Automations, Agents, Skills, Integrations, MCP, and Credentials from
  Capabilities without a failed navigation attempt.
- **SC-003**: 100% of checked explicit links to the six Capabilities
  destinations open the intended destination after release.
- **SC-004**: 100% of the defined keyboard, reduced-motion, narrow-screen,
  theme, and language acceptance checks complete without a blocked
  destination or loss of visible explanatory information.
- **SC-005**: At least 4 of 5 first-use participants describe the setup/access
  group as separate from the three-part work-flow group after interacting with
  the page.
- **SC-006**: The primary orientation completes without changing the user's
  selected destination in 100% of observed first-visit checks.

## Assumptions

- Automations is the approved default for the bare Capabilities URL; explicit
  destination links remain the compatibility contract.
- The short orientation is helpful as a first-visit aid but must not repeat
  continuously in a browser session.
- Existing owner/admin and member access rules remain authoritative and are not
  changed by this feature.
- The current two supported languages and both supported visual themes remain
  in scope.
- A small representative first-use check is sufficient for this release; a
  larger usability cohort is not required before implementation.
- The existing Guide is the right durable place to explain the full concept
  relationship; a new cross-application guided tour is outside this feature.

