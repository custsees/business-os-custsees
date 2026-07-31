# SkillTree in our system — build reference for Claude Code

**Read this first. Do not write application code until Phase 0 is complete and its output is approved.**

You are adding a SkillTree-style capability to an existing codebase: a browsable map of AI job-to-be-done across departments, with two linked views. The reference material is complete and verified. The unknown is *our* system — you will discover that yourself, then produce EPICs, then PRPs, then build.

---

## 0. Decisions already made

| Decision | Value |
|---|---|
| Scope | **Both views** — CHART and MAP — plus shared data layer and view switcher |
| Integration | **New route inside the existing app**, reusing its shell, auth and nav |
| Data | **Seed from `skilltree_jobs_canonical.json` + reconcile with jobs already in our system** |
| Stack | **Unknown — discover it in Phase 0.** Do not assume React, Tailwind, or anything else |

Everything in this document is stack-agnostic on purpose. Translate it into our conventions once you know them; do not import the original's implementation choices wholesale.

---

## 1. Reference material in this folder

| File | What it is | When you need it |
|---|---|---|
| `skilltree_jobs_canonical.json` | **Primary input.** All 165 jobs + 78 skills, one normalised schema | Data layer, every view |
| `skilltree_chart_rebuild_spec.md` | CHART view: layout math, tokens, DOM anatomy, interactions | Building CHART |
| `screenshots/` (20 images) | CHART visual reference, every component and state | Building CHART |
| `skilltree_map_rebuild_spec.md` | MAP view: polar layout, state machine, node states, physics constants | Building MAP |
| `screenshots-map/` (17 images) | MAP visual reference | Building MAP |
| `skilltree_autonomous_jobs.md` | 94 autonomous jobs, human-readable | Content review, copy |
| `skilltree_human_assisted_jobs.md` | 35 assisted jobs + upgrade shortlist | Content review |
| `skilltree_human_led_jobs.md` | 36 human-led jobs + the 5 archetypes | Content review |

The two `_rebuild_spec.md` files contain real extracted values — hex colours, radii, angles, grid templates, class names. Treat them as ground truth for behaviour and proportion. Treat them as *suggestions* for styling: our design system wins where they conflict.

---

## 2. Phase 0 — Discovery (do this first)

Produce `discovery.md`. Do not skip items; write "not found" where that is the answer.

### 2.1 Stack and conventions
- Language(s), framework, version. Build tool. Package manager.
- Component model and file layout conventions. Where does a new page/route live?
- Styling approach: CSS modules, Tailwind, styled-components, plain CSS, a design-system package?
- Existing design tokens — colour scale, spacing scale, type scale, radii, shadows, dark-mode mechanism.
- Testing setup: runner, component tests, e2e. What does "done" look like in this repo?
- Lint/format config and any commit conventions.

### 2.2 Routing, shell, auth
- How routes are declared. Where nav entries are registered.
- The app shell: does a new page inherit a header/sidebar automatically?
- Auth/permission model. Is this page gated? By role?

### 2.3 Data layer
- Where does persistent data live? DB, ORM, migrations, schema conventions.
- How does the client fetch data? REST, GraphQL, RPC, server components, a query library?
- Caching/invalidation conventions.
- Where would a per-user preference (like "job status") be stored today?

### 2.4 **Existing jobs in our system — the critical unknown**
This is the highest-risk item. Find and document:
- Where are our current jobs/processes/tasks defined? Table, file, service?
- What is their schema? Field-by-field.
- Do they have: a department/owner concept? an automation-status concept? linked tools or agents?
- **How many are there, and how many plausibly overlap with the 165 seeded jobs?**
- Is there a stable identifier we can match on, or only names?

Output a field-by-field mapping table: `our field → canonical field`, marking each as `direct`, `derived`, `missing-in-ours`, `missing-in-theirs`.

### 2.5 Stop and report
End Phase 0 with a short written recommendation covering:
1. Proposed data strategy (see §4 — pick one, justify it).
2. Anything in §2.4 that blocks progress.
3. Any place where the original's design conflicts with our design system.

**Wait for approval before writing EPICs.**

---

## 3. Canonical data model

From `skilltree_jobs_canonical.json`. This is already normalised — the two original views disagreed on enum wording and job coverage, and those conflicts are resolved here.

```ts
type Autonomy     = 'manual' | 'assisted' | 'autonomous';
type Presentation = 'staged' | 'always_on';
type Wave         = 1 | 2 | 3 | 4 | null;

interface Department { id: string; name: string; color: string; sub: string; }

interface Skill {
  id: string; name: string;
  description: string;
  requires: string;         // e.g. "Apollo, Exa (optional · degrades gracefully)" | "No API keys"
}

interface Job {
  id: string;               // "sales--icp-definition" — stable, slug of department + name
  department: string;
  group: string;            // team (CHART) / function (MAP)
  name: string;
  autonomy: Autonomy;
  wave: Wave;               // null ⟺ presentation === 'always_on'
  stage: string | null;     // "Foundation" | "Capture" | "Generate" | "Orchestrate"
  presentation: Presentation;
  archetype: string | null; // always_on only: Strategy|Relationships|Judgment|Quality|Taste
  what_it_does: string;
  replaces: string;
  why_it_stays_human: string;
  ladder: { manual: string; assisted: string; autonomous: string };
  current_rung: Autonomy;   // === autonomy
  skills: string[];         // skill ids
  skill_names: string[];
  tools: string[];
  how_to_run: string;
}
```

### Invariants — enforce these in a validator

1. `wave === null` ⟺ `presentation === 'always_on'` ⟺ `stage === null`.
2. `always_on` jobs always have `autonomy === 'manual'` and a non-null `archetype`.
3. `always_on` jobs have empty `ladder`, `replaces`, `how_to_run`, `skills`. **The MAP cannot render them** (no wave ⇒ no tree position).
4. Every id in `job.skills` resolves in `skills[]`.
5. `job.id` is unique.

### Verified totals — use as test fixtures

| | Count |
|---|---|
| Departments | 7 |
| Jobs | 165 |
| — `autonomous` | 94 |
| — `assisted` | 35 |
| — `manual` | 36 |
| — `staged` (has wave) | 137 |
| — `always_on` | 28 |
| Skills | 78 |

Per department: Sales 26 · Deals 28 · Marketing 27 · Operations 23 · Intelligence 21 · Customer 18 · Back Office 22.

### The trap that caught the original

The source site holds always-on jobs in a separate array from staged jobs, and its own summary copy gets the counts wrong on **three of seven departments** as a result. Our canonical file merges them into one list with a `presentation` discriminator. Any code that filters jobs must decide explicitly whether it includes `always_on` — never implicitly.

---

## 4. Data strategy — pick one in Phase 0

Our data is "JSON files **and** jobs already present in the system". That is a merge, and merges need a rule. Recommend one of:

**A. Seed-and-own.** Import the 165 as first-class rows; our existing jobs are matched and merged into them; the JSON is a one-time migration. *Best when our existing jobs are few or clearly a subset.*

**B. Reference-plus-overlay.** The 165 stay read-only reference content shipped with the app; our jobs link to a canonical job by id and carry our own state. *Best when our jobs are numerous, authoritative, and differently shaped.*

**C. Two collections, one view.** Both render on the same board, visually distinguished (e.g. a "custom" marker). No merging. *Best when overlap is genuinely low.*

Whichever you pick, specify:
- **Match key.** Prefer an explicit mapping table over fuzzy name matching. If you must fall back to names, normalise case/punctuation and **report** every fuzzy match for human confirmation rather than applying it silently.
- **Conflict rule.** When our record and the seed disagree on a field, which wins? Recommended: ours wins for state (status, owner, notes), seed wins for reference prose (`replaces`, `ladder`, `how_to_run`).
- **Re-import behaviour.** Is the seed ever refreshed? If yes, the merge must be idempotent and must not clobber user edits.

Do not begin the merge implementation until a human has signed off on the match results.

---

## 5. View contracts

Full detail lives in the two spec files. This is the contract each view must satisfy.

### 5.1 CHART — `autonomy × stage` matrix

Screenshots: `screenshots/01-board-sales.png`, `…/16-drawer-autonomous.png`

- Grid: 3 autonomy lanes (rows) × 4 stages (columns), plus a fixed-width lane rail. The original uses `grid-template-columns: 188px repeat(4, 1fr)` shared by the header ribbon and every lane, which is what keeps columns aligned. Reproduce the alignment guarantee, not necessarily the pixel value.
- Cells hold job cards; empty intersections render a placeholder mark, never a blank.
- Lanes are visually ranked light→dark as autonomy increases. **Encoding: darkness = machine ownership.**
- Card: collapsed shows icon, name, stage chip, wave pips. Expanded shows description, skills, "More detail". Accordion — one open at a time.
- Detail drawer: sections shown/hidden by autonomy level. `WHY IT STAYS HUMAN` only for manual; `REPLACES`/ladder/`HOW TO RUN IT` only for staged jobs.
- The **ladder** (Manual → Assisted → Autonomous with a NOW marker) is the single most important component. Build it well.
- Search **dims** non-matches (opacity, pointer-events none) rather than filtering, so the grid never reflows.
- Department tabs swap the board only.

### 5.2 MAP — radial constellation

Screenshots: `screenshots-map/01-sky-overview.png`, `…/07-fan-view.png`, `…/11-job-card.png`

- Two states: `sky` (all departments on a wheel) and `fan` (one department exploded).
- **Zoom is the navigation.** Zoom in from sky ⇒ enter focused department. Zoom out below ~0.43× in a fan ⇒ return to sky. One continuous gesture traverses the hierarchy.
- Sky: departments at fixed radius, each constellation rotated to face outward; labels on a wider ring, unrotated. Wheel rotates to a snapped target angle; a department always lands centred.
- Fan: root at bottom-centre, jobs fanned across ~182° on concentric rings, grouped by `group`, with faint guide arcs.
- **Node encoding — fill weight, not colour:** `autonomous` = solid fill; `assisted` = outlined; `manual` = dim outline. Department colour marks *which department*, never *what state*.
- Centre of the wheel is a real job — the knowledge base — that every department's dependency chain terminates at.
- Job card is left-docked (CHART's drawer is right-docked).
- Search is a cross-department command palette; selecting jumps to the department, frames the node, opens the card.
- `always_on` jobs cannot be placed. Decide deliberately: exclude, outer ring, or a side list. **Do not silently drop them** — that is the original's bug.

### 5.3 Shared
- One view switcher; both read the same data layer.
- Deep-linkable: a URL should address department, view, and selected job.
- Per-user job status (`not started` / `in development` / `live`) + free-text notes, with a progress counter. In the original this is `localStorage`; **in our system it should almost certainly be persisted per-user server-side** — confirm in Phase 0.

---

## 6. Design tokens

Both specs contain the original's full token sets. **Do not paste them in if we have a design system.** Instead:

1. Map each original token to our nearest equivalent; record the mapping in `discovery.md`.
2. Only introduce a new token where nothing in our system expresses the idea — most likely the 7 department accent colours and the three autonomy fills.
3. Preserve the *relationships*, which carry meaning:
   - CHART lanes must read as progressively darker with rising autonomy.
   - MAP nodes must read as progressively lighter-weight with falling autonomy.
   - Department colour must never be reused to encode state.

Accessibility, which the original does not handle well and we should:
- The three node states must be distinguishable **without relying on fill alone** — add shape, icon, or label. Verify contrast.
- Cards, nodes and lanes must be keyboard reachable with visible focus.
- Drawer/modal need focus trapping and Escape.
- Respect `prefers-reduced-motion`: the original leans on staggered pop-in and continuous rotation.

---

## 7. EPIC breakdown

Sequenced by dependency. E1–E4 deliver a usable product; do not start E6 before E4 ships.

| # | EPIC | Delivers | Depends on |
|---|---|---|---|
| **E0** | Discovery & integration plan | `discovery.md`, data strategy recommendation, token mapping | — |
| **E1** | Data layer & schema | Types, storage/loading, validator enforcing §3 invariants, fixtures from §3 totals | E0 |
| **E2** | Reconciliation with existing jobs | Match report, merge implementation per chosen strategy, idempotent re-import | E1 |
| **E3** | Route, shell & view switcher | New route in existing app, nav entry, auth, URL state for view/department/job | E0 |
| **E4** | CHART view | Grid, lanes, ribbon, cards, drawer, ladder, search, tabs | E1, E3 |
| **E5** | Per-user state | Status + notes persisted per user, progress counter, wired into both views | E1, E3 |
| **E6** | MAP — sky | Wheel layout, constellations, pan/zoom, rotation, node states | E1, E3 |
| **E7** | MAP — fan | Dive/rise state machine, fan layout, job card, skill nodes | E6 |
| **E8** | Cross-cutting | Cross-department search, skill detail, deep links, empty/loading/error states | E4, E7 |
| **E9** | Quality | A11y pass, reduced-motion, responsive, perf budget, test coverage | E4–E8 |

**Recommend shipping E1–E5 as release 1.** CHART alone answers most analytical questions and costs a fraction of MAP. Confirm that sequencing with a human before committing to it.

---

## 8. PRP format

One PRP per EPIC, or per slice where an EPIC exceeds roughly a day. Each PRP must be self-contained enough to execute without re-reading this document.

```markdown
# PRP-<id>: <title>

## Context
Why this exists, which EPIC, what shipped before it.

## Inputs
Exact files, data, and specs to read. Cite section numbers, not "see the spec".

## Behaviour
What the user can do when this is done. Written as observable behaviour.

## Contract
Types, props, function signatures, data shapes touched or introduced.

## Constraints
Our conventions this must follow (from discovery.md). Performance budget.
Accessibility requirements. What it must NOT change.

## Acceptance criteria
Checklist, each item independently verifiable. Include the §3 fixture counts
wherever data is involved.

## Verification
Exact commands to run. Tests to add. Screenshots or states to check by eye.

## Out of scope
Explicit list — what a reviewer should not expect in this PR.
```

### Worked example

```markdown
# PRP-E1-1: Canonical job data layer

## Context
First implementation task. Everything downstream reads through this.

## Inputs
- skilltree_jobs_canonical.json
- CLAUDE_CODE_BUILD_REFERENCE.md §3 (schema, invariants, totals)
- discovery.md §2.1 (conventions), §2.3 (data layer)

## Behaviour
The app can load all departments, jobs and skills through one typed module.
Invalid data fails loudly at build/startup, never silently at render.

## Contract
Types Department, Skill, Job, Autonomy, Presentation, Wave exactly as §3.
Accessors: getDepartments(), getJobs(filter?), getJob(id), getSkill(id),
getJobsByDepartment(dept), getJobsByStage(wave).
getJobs() includes always_on jobs by default; filter is explicit.

## Constraints
Follow repo module/test conventions from discovery.md. No view code.
No framework-specific imports in this module.

## Acceptance criteria
- [ ] 165 jobs, 78 skills, 7 departments load
- [ ] Counts by autonomy: 94 / 35 / 36 (autonomous / assisted / manual)
- [ ] Counts by presentation: 137 staged / 28 always_on
- [ ] Per-department counts match §3
- [ ] Validator rejects: null wave with presentation 'staged'; unknown skill id;
      duplicate job id; always_on job with autonomy !== 'manual'
- [ ] Every job.skills entry resolves
- [ ] Types exported and consumed with no `any`

## Verification
Run the repo's test command. Add unit tests for each acceptance item.

## Out of scope
Reconciliation with existing system jobs (PRP-E2-*). Any rendering.
```

---

## 9. Risks

| Risk | Why it matters | Mitigation |
|---|---|---|
| **Job reconciliation** | Unknown shape and volume of our existing jobs; silent bad matches corrupt trust in the whole tool | Phase 0 §2.4 before any code. Explicit mapping table. Human sign-off on the match report. |
| **MAP build cost** | Polar layout + pan/zoom + state machine + animation is the bulk of the work and the least reusable | Ship CHART first. Treat MAP as a separate release with its own go/no-go. |
| **Design-system collision** | The original is opinionated and dark-first; forcing it in produces something that looks bolted on | Map tokens in Phase 0. Preserve encoding *relationships*, not literal values. |
| **Always-on jobs** | 28 jobs have no wave and cannot be placed on the MAP; ignoring this reproduces the source's counting bug | `presentation` discriminator in the schema; every filter decides explicitly; fixture counts in tests. |
| **Per-user state location** | `localStorage` is wrong for a multi-user internal tool | Decide in Phase 0 §2.3; default to server-side per-user. |
| **Content licensing** | The 165 jobs and skill descriptions are SkillTree's copy | Confirm with a human whether we ship their prose, paraphrase it, or use it only as structure. **Flag this before E1.** |

---

## 10. Definition of done

- [ ] `discovery.md` complete and approved
- [ ] Data layer passes every §3 fixture count and invariant
- [ ] Reconciliation match report reviewed and signed off by a human
- [ ] New route reachable from existing nav, respecting existing auth
- [ ] CHART: all 7 departments render; lanes, ribbon, cards, drawer, ladder, search all working
- [ ] MAP: sky and fan states, zoom-as-navigation, node encoding correct; always-on handling explicit and documented
- [ ] Per-user status and notes persist and survive reload
- [ ] Deep links restore view + department + selected job
- [ ] Keyboard navigable; focus visible; modals trap focus; `prefers-reduced-motion` respected
- [ ] Node/lane states distinguishable without relying on fill or colour alone
- [ ] Tests at the repo's normal bar; lint and format clean
- [ ] Licensing question in §9 resolved

---

## 11. Working agreement

1. **Phase 0 before code.** Stop and report at §2.5.
2. **One PRP at a time.** Each merges before the next starts.
3. **Escalate, don't guess.** Anything in §9, and any conflict between this document and our conventions, goes to a human. Our conventions win by default — say so rather than silently choosing.
4. **Cite sections.** When a decision comes from this document, reference the section so a reviewer can check it.
5. **The specs describe a *reference implementation*, not a requirement.** Match the behaviour and the meaning of the visual encoding. Do not port the original's code.
