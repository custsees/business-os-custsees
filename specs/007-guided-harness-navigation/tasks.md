# Tasks: Guided Capabilities Harness Navigation

**Input**: Design documents from specs/007-guided-harness-navigation/

**Prerequisites**: plan.md, spec.md, research.md, data-model.md,
contracts/capabilities-navigation.md, quickstart.md

**Tests**: Pure-logic Vitest coverage is required by the plan. Browser
interaction, visual, accessibility, theme, locale, and responsive checks remain
manual because this repository's test runner has no component browser harness.

**Organization**: Tasks are grouped by user story so each increment can be
implemented and validated independently.

## Format: ID, parallel marker, story label, description

- **[P]**: Different file and no dependency on an incomplete task
- **[USn]**: User story mapping from spec.md
- Every task names its exact target file.

## Phase 1: Setup

**Purpose**: No dependency installation, migration, API, or project bootstrap is
needed. The existing Next.js feature folders, Vitest runner, and i18n catalogs
are the approved foundation.

**Checkpoint**: Proceed directly to the shared navigation and orientation
building blocks.

---

## Phase 2: Foundational Building Blocks

**Purpose**: Establish the stable group/route and pure orientation contracts
required by the page stories.

- [X] T001 [P] Add primary/secondary group, complete-union, default-fallback, and explicit-link compatibility tests in src/features/capabilities/types.test.ts
- [X] T002 Implement explicit primary and secondary tab constants, preserve the complete tab union, and make Automations the default in src/features/capabilities/types.ts
- [X] T003 [P] Add state-transition tests for first-session, selected-stop, reduced-motion, and unavailable-storage behavior in src/features/capabilities/lib/harness-journey.test.ts
- [X] T004 Implement typed, pure orientation-state and guarded browser-session helpers in src/features/capabilities/lib/harness-journey.ts

**Checkpoint**: Primary and secondary tab contracts plus non-routing orientation
state are independently testable. User-story UI work can begin.

---

## Phase 3: User Story 1 — Start From the Work to Automate (Priority: P1) MVP

**Goal**: Bare Capabilities opens Automations and clearly presents the
Automations → Agents → Skills work model.

**Independent Test**: Open /capabilities and verify Automations is selected,
the primary destinations appear in order, the persistent explanation is visible,
an empty list offers the existing creation route, and every explicit tab URL
still resolves.

- [X] T005 [P] [US1] Add bilingual primary-group labels, persistent harness sentence, Capabilities subtitle, and empty-Automations copy in src/messages/en.json and src/messages/es.json
- [X] T006 [US1] Render the leading primary group in Automations → Agents → Skills order, preserve all panes and explicit tab routing, and render the persistent explanation in src/features/capabilities/components/CapabilitiesShell.tsx
- [X] T007 [P] [US1] Create an Automation-specific zero-jobs onboarding state with the existing New automation callback in src/features/cron/components/AutomationEmptyState.tsx
- [X] T008 [US1] Replace only the zero-configured-jobs EmptyCatalog branch while retaining loading, error, offline, populated, and filtered-empty states in src/features/cron/components/CronJobList.tsx

**Checkpoint**: User Story 1 is usable without the animated orientation: users
start with Automations, understand the basic model, and can begin an authorized
automation flow.

---

## Phase 4: User Story 2 — Learn the Flow Without Distraction (Priority: P1)

**Goal**: First-time users receive the selected bounded progressive orientation
without the orientation taking control of the page.

**Independent Test**: In a fresh browser session, observe one Automations →
Agents → Skills pointer sequence; select any primary destination while it runs
or after it ends; only the user action changes content. Returning in the same
session does not loop the intro.

- [X] T009 [US2] Build the three-stop rail, coach copy, session-bounded lifecycle, in-memory storage fallback, and selected-stop rendering in src/features/capabilities/components/CapabilitiesHarnessJourney.tsx
- [X] T010 [US2] Integrate CapabilitiesHarnessJourney under the primary group without allowing it to call navigation or mutate tab state in src/features/capabilities/components/CapabilitiesShell.tsx
- [X] T011 [US2] Add scoped rail, stop, coach, one-pass movement, and resting-state styles in src/app/globals.css

**Checkpoint**: User Story 2 supplies the approved mockup-3 orientation while
the primary flow from User Story 1 remains fully usable and user-controlled.

---

## Phase 5: User Story 3 — Keep Setup and Access Separate (Priority: P2)

**Goal**: Integrations, MCP, and Credentials remain quick to reach but read as
setup/access, not as work-flow steps.

**Independent Test**: At desktop width, identify a separate right-side
Integrations → MCP → Credentials group in the same navigation landmark; select
each and confirm original content. At narrow widths, every destination remains
legible and reachable.

- [X] T012 [P] [US3] Add bilingual setup/access group labels and narrow-layout supporting copy, if required by the final visual treatment, in src/messages/en.json and src/messages/es.json
- [X] T013 [US3] Render the secondary Integrations → MCP → Credentials group with semantic group labeling, desktop right alignment/divider, and narrow-width wrapping in src/features/capabilities/components/CapabilitiesShell.tsx
- [X] T014 [US3] Extend the navigation group and responsive styles so the journey rail never crosses the setup/access group and controls are not clipped in src/app/globals.css

**Checkpoint**: User Story 3 preserves all setup/access destinations while making
their role clearly distinct from the primary work path.

---

## Phase 6: User Story 4 — Provide an Accessible Static Equivalent (Priority: P2)

**Goal**: Keyboard and reduced-motion users receive the same explanation
without motion dependence or focus disruption.

**Independent Test**: With reduced motion enabled, open Capabilities and verify
the static selected stop and persistent sentence. Use Tab with Enter and Space
to select every destination; focus remains predictable in both themes.

- [X] T015 [US4] Apply the existing reduced-motion media-query hook, expose only supplemental rail graphics to the accessibility tree, and preserve user-controlled tab focus in src/features/capabilities/components/CapabilitiesHarnessJourney.tsx
- [X] T016 [US4] Add reduced-motion overrides and theme-safe focus/selected-state styling for the harness rail and grouped navigation in src/app/globals.css

**Checkpoint**: User Story 4 makes the same conceptual model available with no
timed motion and no dependence on color alone.

---

## Phase 7: User Story 5 — Confirm the Model in the Guide (Priority: P3)

**Goal**: The Guide teaches Automation → Agent → Skill → Action without
rewriting the distinct Connection and Agent Blueprint relationships.

**Independent Test**: Open Guide, select Automation, follow its app link, and
inspect its relationship to Agent, Skill, and Action. Confirm Connection →
Action and the dashed Agent → Blueprint declaration remain present.

- [X] T017 [P] [US5] Add the Automation concept, Automations route, safe grid position, Automation → Agent edge, and ConceptId coverage in src/features/guide/data/concepts.ts
- [X] T018 [P] [US5] Add an Automation icon and include Automation in the rendered not-this distinction set in src/features/guide/lib/concept-icons.ts and src/features/guide/components/DefinitionPanel.tsx
- [X] T019 [US5] Add bilingual Automation name, summary, body, example, not-this text, category, and automation-agent edge labels in src/messages/en.json and src/messages/es.json
- [X] T020 [US5] Extend deterministic Guide layout and relationship coverage for Automation → Agent while preserving existing Connection → Action and Agent → Blueprint assertions in src/features/guide/lib/concept-layout.test.ts and src/features/guide/lib/anchors.test.ts

**Checkpoint**: User Story 5 gives the durable Guide the same correct model the
Capabilities navigation teaches.

---

## Phase 8: Polish, Documentation, and Verification

**Purpose**: Align product documentation and complete all required quality
checks after all desired stories land.

- [X] T021 [P] Update grouped Capabilities navigation, Automations-first model, and skills-first wording in docs/CAPABILITIES.md
- [X] T022 [P] Update the Guide noun list, Automation relationship, and relevant deep-link guidance in docs/GUIDE.md
- [X] T023 Update completion status and implementation evidence in PRPs/epics/capabilities-harness-navigation/README.md and PRPs/epics/capabilities-harness-navigation/01-guided-harness-navigation.md
- [ ] T024 Run focused Vitest coverage plus npm run test, npm run i18n:lint, npm run typecheck, npm run build, and git diff --check; record results in specs/007-guided-harness-navigation/quickstart.md
- [ ] T025 Perform and record the quickstart browser matrix—first-session behavior, every explicit URL, keyboard, reduced motion, 320px/375px/768px/desktop, both locales, both themes, and empty/populated Automations—in specs/007-guided-harness-navigation/quickstart.md
- [ ] T026 Conduct the five-participant first-use check for SC-001, SC-002, SC-005, and SC-006, or explicitly record the owner-approved deferral and unverified status in specs/007-guided-harness-navigation/spec.md and PRPs/epics/capabilities-harness-navigation/01-guided-harness-navigation.md

---

## Dependencies and Execution Order

### Phase Dependencies

- Phase 2 blocks all implementation because it establishes the stable navigation
  and orientation contracts.
- User Story 1 depends on T001–T002; User Story 2 depends on T003–T004 and
  the primary group from User Story 1.
- User Story 3 depends on the grouped shell from User Story 1.
- User Story 4 depends on the journey component from User Story 2.
- User Story 5 depends only on existing Guide contracts and can run after
  Phase 2 in parallel with the UI stories.
- Polish begins after the desired stories. T023 follows actual implementation;
  T024 follows code/documentation completion; T025 and T026 are live
  validation and may remain explicitly unverified if the required environment
  or participants are unavailable.

### User Story Completion Order

1. **US1 (P1)** — establishes the usable Automations-first entry point.
2. **US2 (P1)** — adds the approved progressive orientation to that entry point.
3. **US3 (P2)** — completes the separated setup/access navigation group.
4. **US4 (P2)** — completes reduced-motion and keyboard-equivalent behavior.
5. **US5 (P3)** — aligns the durable Guide model.

### Parallel Opportunities

- T001 and T003 can run in parallel.
- T005 and T007 can run in parallel after Phase 2.
- T012 can run while T009–T011 are being completed, but T013 must serialize
  with the other CapabilitiesShell edits.
- T017 and T018 can run in parallel; T019 follows their final concept ids.
- T021 and T022 can run in parallel after final wording is accepted.

## Parallel Example: Guide Work

~~~text
Task: T017 Add Automation concept and edge in src/features/guide/data/concepts.ts
Task: T018 Add Automation icon and definition-panel distinction in
      src/features/guide/lib/concept-icons.ts and
      src/features/guide/components/DefinitionPanel.tsx
~~~

## Implementation Strategy

### MVP First

1. Complete T001–T008.
2. Validate bare and explicit Capabilities URLs plus populated/empty
   Automations.
3. Deliver the Automations-first primary group and non-animated explanation
   before adding optional visual orientation.

### Incremental Delivery

1. Add US1 and validate the owner model.
2. Add US2 and validate bounded motion.
3. Add US3 and US4 to complete grouping and accessibility behavior.
4. Add US5 to make Guide and page truth consistent.
5. Complete documentation and run automated/live verification.

### Format Validation

All 26 tasks use the required checkbox, sequential task ID, story label for
story phases, and exact file path format.
