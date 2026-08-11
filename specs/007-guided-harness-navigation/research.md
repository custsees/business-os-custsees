# Research: Guided Capabilities Harness Navigation

## Decision 1: Represent the tab groups explicitly

**Decision**: Retain one complete tab set for validation while exporting primary
Automations, Agents, Skills and secondary Integrations, MCP, Credentials groups.

**Rationale**: Current query validation derives from one list. Explicit groups
preserve every route while making the owner-facing sequence deliberate.

**Alternatives considered**:
- Reorder one flat list only: cannot express a distinct setup/access group.
- Rename ids or redirect existing links: breaks bookmarks and Guide links.

## Decision 2: Keep orientation bounded and supplementary

**Decision**: Show a first-session three-stop visual orientation that never
controls routing, alongside persistent explanatory text.

**Rationale**: The selected mockup uses motion to orient new users, but the
configuration surface must remain calm, accessible, and under user control.

**Alternatives considered**:
- Continuous looping motion: distracting and not approved.
- Mandatory wizard or automatic tab selection: conflicts with user intent.

## Decision 3: Reuse media-query and storage resilience patterns

**Decision**: Reuse the existing SSR-safe reduced-motion query pattern and
guard browser-session storage access. Isolate state mapping as pure logic.

**Rationale**: The repository already uses both patterns. Node-based Vitest can
verify pure behavior without introducing a browser test framework.

**Alternatives considered**:
- CSS-only motion: cannot own first-session or storage-failure behavior.
- A new saved preference: unnecessary because OS reduced-motion is authoritative.

## Decision 4: Keep empty onboarding in the Cron feature

**Decision**: Replace only CronJobList's zero-jobs generic empty branch with
an Automation onboarding state. Keep populated and filtered-empty branches.

**Rationale**: CronJobList owns loading, offline, create, filters, and empty
states. The shell should not duplicate Cron data-state decisions.

**Alternatives considered**:
- A shell-level onboarding card for every Automation view: could obscure jobs.
- Changing shared EmptyCatalog globally: other catalog empty states differ.

## Decision 5: Complete the Guide ontology

**Decision**: Add Automation → Agent to the current Agent → Skill → Action
path, retaining Connection → Action and dashed Agent → Blueprint.

**Rationale**: The Guide currently omits the first relationship the revised
Capabilities navigation teaches.

**Alternatives considered**:
- Add prose only: leaves the map incomplete and unprotected by its tests.
- Treat Connections or Blueprints as work-flow steps: product model is wrong.

## Decision 6: Preserve established navigation visuals

**Decision**: Retain existing navigation item and active-state language, adding
only minimal rail and coach styling. Wrap the secondary group on narrow widths.

**Rationale**: Existing styling already provides focus and theme behavior.
Wrapping preserves reachability better than compressed or clipped navigation.

**Alternatives considered**:
- A bespoke side rail or wizard: contradicts the selected same-bar design.
- Permanent horizontal clipping: fails readable/reachable mobile navigation.

