# PRP 01: Guided Capabilities Harness Navigation

> **Epic:** Capabilities Harness Navigation (`capabilities-harness-navigation`)
> **Status:** Implemented on feature branch `feat/007-guided-harness-navigation`
> (2026-08-10); awaiting full-suite/build completion and live validation.
> **Visual decision:** The owner selected **mockup 3 — Progressive onboarding**.
> Preserve the existing Business OS design system; the mockup is direction, not
> a pixel-perfect asset.
> **Branch:** `feat/capabilities-harness-navigation`, from current `main`.

---

## Goal

Reorder and reframe `/capabilities` so a non-technical owner understands the
harness before configuring technical details:

```text
Automations trigger work → Agents perform it → Skills guide the work
```

The current shell renders one undifferentiated tab list in the opposite
conceptual order:

```text
Integrations · Skills · Agents · MCP · Automations · Credentials
```

The replacement gives the operating loop visual priority while leaving every
capability reachable, route-compatible, role-gated, and familiar to experienced
users.

## Verified ground truth

- `src/features/capabilities/types.ts` owns the ordered
  `CAPABILITIES_TABS` list and defaults a missing `?tab=` to
  `integrations`. `CapabilitiesShell` validates query values from that
  list, so the default/order can change without a route migration.
- `src/features/capabilities/components/CapabilitiesShell.tsx` maps the
  current flat list into one `nav`; it has no groups, harness explanation,
  animation, or onboarding state.
- Stable tab ids are `integrations`, `skills`, `agents`, `mcp`,
  `automations`, and `credentials`. Do not rename any id or break an
  explicit deep link.
- Automations render `CronJobList`; their normal target is an Agent. Agent
  authoring is already skills-first: a Skill supplies reusable guidance and
  approved capabilities, while direct tools are deliberately advanced,
  additive access.
- `docs/CAPABILITIES.md` documents the old flat order. It must teach the
  same owner model as the updated page.
- The Guide ontology (`src/features/guide/data/concepts.ts`) models
  `agent → skill → action` but has no Automation concept or
  `automation → agent` edge.
- `src/features/guide/lib/anchors.test.ts` checks the Guide concept's
  bilingual strings and literal tour anchors. New concept data must satisfy
  the actual integrity checks.
- `AGENTS.md` requires `next-intl` for every visible string plus
  `npm run i18n:lint`, typecheck, and build before UI work is complete.

## Product design

### 1. Two groups in one navigation bar

At desktop width, render one semantic `nav` with two clearly separate groups:

```text
HOW WORK GETS DONE
[ Automations ] → [ Agents ] → [ Skills ]          |  INFRASTRUCTURE
                                                      [ Integrations ] [ MCP ] [ Credentials ]
```

| Group | IDs and exact order | Meaning | Presentation |
|---|---|---|---|
| Primary harness | `automations`, `agents`, `skills` | The operating path an owner follows to automate work | Leading/left group, normal active state, journey rail and explanation |
| Infrastructure (setup & access) | `integrations`, `mcp`, `credentials` | Connections, interoperability information, and secret-status inspection | Far right using flexible space, a divider, and a subdued translated group label |

The split is educational only. It must not modify role access, hide a currently
available tab, create a prerequisite sequence, or change a tab's content.

Use a translated `nav` label and translated group labels. Use semantic group
wrappers (for example `role="group"` with an accessible label) while keeping
the existing keyboard-operable tab buttons. Do not make a wizard or a second
sidebar.

### 2. Tab configuration and URL contract

Make group membership explicit in the types module:

```ts
export const PRIMARY_CAPABILITIES_TABS = ['automations', 'agents', 'skills'] as const
export const SECONDARY_CAPABILITIES_TABS = ['integrations', 'mcp', 'credentials'] as const
export const CAPABILITIES_TABS = [
  ...PRIMARY_CAPABILITIES_TABS,
  ...SECONDARY_CAPABILITIES_TABS,
] as const
export const DEFAULT_CAPABILITIES_TAB = 'automations'
```

The complete `CAPABILITIES_TABS` remains the validation source. An unknown
value still falls back safely to the default. Existing explicit URLs such as
`/capabilities?tab=agents` and `/capabilities?tab=integrations` retain their
present behavior; only bare `/capabilities` becomes Automations-first.

### 3. Approved progressive orientation

Add an isolated client component, for example
`CapabilitiesHarnessJourney.tsx`, connected to the primary group only.

It has three layers:

1. **Persistent explanation:** visible translated text:
   “Automations trigger work → Agents perform it → Skills guide the work.”
   It is the source of truth and remains useful with no motion, hover, or
   JavaScript animation.
2. **Three-stop rail:** a small dot/indicator beneath the primary group has one
   stop per tab. It reinforces the relationship but is not a progress bar.
3. **First-visit coach label:** while the bounded intro runs, show the
   translated context for its current stop:

   | Stop | Required message intent |
   |---|---|
   | Automations | “1. Start with work you want repeated.” |
   | Agents | “2. Choose the Agent that performs it.” |
   | Skills | “3. Equip the guidance and capabilities it needs.” |

On the first Capabilities visit of a browser session, the dot moves from left to
right through the three stops, pauses briefly at each, and completes in about
3–4 seconds. It then rests beneath the selected primary tab and never loops.
Clicking Automations, Agents, or Skills moves the resting dot to the selected
tab with a short transition; it never changes tabs itself or replays the coach
sequence.

Persist only a namespaced session flag, for example
`mc_capabilitiesHarnessIntroSeen`. If storage is unavailable, use an
in-memory fallback and never throw or block navigation. Do not add a modal,
sound, automatic router call, flashing effect, large canvas, or an
`aria-live` announcement for decorative movement.

### 4. Accessibility and motion

- With `prefers-reduced-motion: reduce`, render a static rail with its dot
  under the selected primary tab. Start no CSS/JS motion timer.
- Mark the dot, rail, and arrows `aria-hidden`. The persistent visible
  sentence conveys the same relationship independent of animation.
- Do not change focus, trap focus, or intercept keyboard input. Existing tabs
  still activate with Enter/Space and retain a visible focus treatment.
- Preserve text/icon active state in both themes. Position and violet color
  alone must not convey selection or sequence.
- The coach label is supplemental. It cannot be the sole instruction a user
  needs in order to understand or operate the page.

### 5. Responsive behavior

At `md` and above, primary is left and secondary is flush right in the same
bar. At narrower widths:

- primary remains first and preserves Automations → Agents → Skills;
- secondary may wrap to its own visibly separated row inside the same `nav`;
- all six controls remain readable/tappable — do not hide Credentials behind
  clipped horizontal overflow;
- the rail/sentence belong only to primary and must not cross the secondary
  group.

Verify 320px, 375px, 768px, and standard desktop in both locales. This is a
responsive reflow, not a different information architecture.

### 6. Automations-first content orientation

Navigation is the primary deliverable. If the existing Automations list is
empty, refine its owned empty/onboarding state to mirror the harness:

```text
Build your first flow
1. Choose work to repeat
2. Choose an Agent to run it
3. Review the Skills it brings
```

Keep the existing permitted “New automation” path. The card must not create a
cron, choose an Agent, edit a Skill, or weaken owner/admin authorization. A
populated list gets only compact explanatory copy; it must not be obscured by
an onboarding card.

Before implementation, identify the actual empty-state owner in the Cron
feature. Do not duplicate a competing empty state in `CapabilitiesShell`.

### 7. Guide and documentation alignment

Add Automation as a real Guide noun:

- extend `ConceptId` and add a node routed to
  `/capabilities?tab=automations`;
- place it so the execution relationship reads
  `automation → agent → skill → action`;
- add the `automation_agent` edge;
- add bilingual Automation `summary`, `body`, `example`, and `notThis`
  strings plus its bilingual edge label;
- preserve Connection → Action and the dashed Agent → Blueprint declaration
  edge: neither is a step in this simplified harness path.

Update `docs/CAPABILITIES.md` with the two groups and the accurate model:
Automations schedule/trigger work; Agents perform it; Skills provide reusable
instructions and approved capabilities. Update `docs/GUIDE.md` where it
enumerates concepts/relationships. Do not claim a new cross-route tour exists;
this PRP deliberately does not add one.

### 8. Localization

Put all visible text in both `src/messages/en.json` and
`src/messages/es.json`, using clear `capabilities.harness.*` and
`guide.concepts.*` keys. Use the product's established localized terminology;
do not expose unexplained “harness” jargon in UI or hardcode English in JSX.
Do not bundle unrelated legacy translation cleanup into this PRP.

## Files to create or modify

| File | Change |
|---|---|
| `src/features/capabilities/types.ts` | Export explicit primary/secondary groups; retain the complete union and make Automations default. |
| `src/features/capabilities/components/CapabilitiesShell.tsx` | Render the two semantic groups, stable routing, and any literal Guide anchor required by an existing/new tour. |
| `src/features/capabilities/components/CapabilitiesHarnessJourney.tsx` | New isolated rail, session-bounded pointer, coach text, reduced-motion/static behavior, and no-storage fallback. |
| Journey test or pure helper test beside that component | Cover selected-tab mapping, first-view/resting state, reduced motion, and storage failure without timer-flaky tests. |
| `src/features/cron/components/CronJobList.tsx` and confirmed empty-state owner | Add/refine empty-only Automations-first orientation; retain normal populated-list controls. |
| `src/features/guide/data/concepts.ts` | Add Automation node and Automation → Agent edge. |
| `src/features/guide/lib/concept-layout.ts` and tests, if required | Extend deterministic map layout rather than manually positioning a special case. |
| `src/messages/en.json` and `src/messages/es.json` | Add group labels, harness/coach/empty-state copy, Automation concept copy, and edge label. |
| `docs/CAPABILITIES.md` | Replace flat-order documentation with grouped owner model. |
| `docs/GUIDE.md` | Align the concept map/noun list and deep link with Automation. |
| This PRP and epic README | Record the merged PR, commands, and any honest environment-bound verification gap. |

## Deliberately out of scope

- Database migrations, API routes, daemon tools, cron-schema changes, or
  runtime scheduling changes.
- Reassigning existing automations, agents, skills, or Connected Actions.
- Changing skills-first versus advanced direct access.
- External MCP management, secret editing, or Connected Action permissions.
- A looping/gamified animation or mandatory onboarding wizard.
- A new cross-route Guide tour.

## Acceptance criteria

- [ ] Bare `/capabilities` opens Automations; every existing explicit
      `?tab=` URL opens the same content as before.
- [ ] Desktop shows Automations → Agents → Skills as the connected left group,
      and Integrations / MCP / Credentials as a separate right-side group.
- [ ] Visible copy accurately teaches trigger/schedule → perform → guide; it
      never says a Skill schedules/executes work or that every Agent has one.
- [ ] Pointer movement is bounded to one first-visit sequence per session,
      never navigates, and rests on the user-selected primary tab thereafter.
- [ ] Reduced-motion users see no movement but receive the same explanation and
      fully keyboard-operable tabs.
- [ ] Narrow widths preserve primary order, secondary reachability, labels, and
      clear visual separation.
- [ ] Empty Automations orientation uses only the existing authorized creation
      path; populated Automation content remains unobscured.
- [ ] Guide represents Automation → Agent → Skill → Action while preserving
      Connection → Action and Agent → Blueprint truthfully.
- [ ] Documentation and bilingual catalogs teach the same model as the page.

## Verification plan

### Automated

```powershell
npm run typecheck
npm run test
npm run i18n:lint
npm run build
git diff --check
```

Add focused configuration/journey-state tests. The existing Guide concept and
anchor integrity tests must pass. Do not make tests wait for animation time;
extract state calculation or inject clock boundaries.

### Manual browser checks

1. Load bare `/capabilities` in both themes; it opens Automations.
2. Open all six explicit tab URLs and confirm content and privileged actions are
   unchanged.
3. In a fresh browser session, observe one pointer run. It must not change the
   selected pane; reload/navigate in the same session must not cause looping.
4. Select Agents/Skills with mouse, Tab+Enter, and Space; verify focus, route,
   active state, and resting rail.
5. Emulate reduced motion; verify static rail and persistent explanation.
6. Check 320px, 375px, 768px, desktop, English, and Spanish: all tabs are
   legible/reachable and secondary remains separate.
7. Check both populated and empty Automations states.
8. Open `/guide` and inspect Automation → Agent → Skill → Action alongside
   the unaffected Connection → Action and Agent → Blueprint relationships.

## Completion record

Update this header with the merged PR/date and command results in the same
implementation PR. Record browser/accessibility checks honestly if the
environment cannot perform them, then archive the epic only after the scoped
work ships.
