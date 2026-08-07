# EPIC: Guided Tour (`guided-tour`)

> **Status:** ✅ Implemented (2026-08-07) — all 5 PRPs shipped and merged to
> `main` the same day they were written, each its own PR starting at #75.
> All four journeys live, every control surface wired, `__smoke` retired.
> What no session in this repo has been able to do for ANY epic still
> applies here: a genuine browser click-through. See PRP 05's status block
> for the honest, itemized account of what was and was not actually looked at.
> **Prerequisites:** none — every surface this epic teaches already ships.
> **Out of scope:** anything not explicitly decided below — see "Deliberately
> out of scope"

---

## Goal

Give a newcomer to a white-label installation two things this product has
never had: a place to learn **what the nouns mean**, and a guided walk
through **the loop that turns a job into a working automation**.

Both halves are needed, and they are not the same feature.

The vocabulary half is not a nicety. `docs/AGENT-TAXONOMY.md` §1 opens by
documenting that this product uses **"agent" for three different things and
"skill" for two**, that two of each collision are visible in adjacent
navigation items, and that confusing two of them **already caused a real
bug** (`PRPs/11-brain-cron-ingestion-bug.md`). A user can open
`/capabilities → Skills` (4 filesystem prompt packs) and
`/autonomia?view=blueprints` (78 job titles) in the same session with no
signpost between them. The taxonomy epic renamed the catalog's side of that
collision; it did not add anywhere for a human to *read* the distinction.

The procedural half is the loop three epics just finished building and
nothing announces:

```
Department → Job (staged | always-on) → Blueprint (the one role that owns it)
                ↓                              ↓
        "Build this job"              Agent declares blueprint_ids
                ↓                              ↓
            Project ──→ Tasks ──→ done ──→ Link evidence ──→ LIVE
```

`autonomy-build-job-handoff` and `autonomy-task-loop-closure` closed that
loop end to end. Nothing in the UI tells a first-time user it exists.

## Decisions (recorded 2026-08-07, before this epic was written)

Ten questions were put to the owner and answered before any file was written.
Recorded here as the decision log so no PRP re-litigates them:

1. **Audience: white-label clients**, not the repo owner. People who have
   never seen the product, on a fresh installation. This is why the
   vocabulary disambiguation is in scope at all, and why the
   per-installation switch is load-bearing rather than decorative.
2. **Both layers: concept hub + tour engine.** The hub ships first and is
   standalone-valuable; the tour engine without it would teach which button
   to click without ever explaining what a Blueprint *is*.
3. **All four journeys ship**: *Automate your first job*, *Talk to your
   agent*, *Hire a blueprint*, *Read the map*. Sequenced 1&2 (PRP 03), then
   3&4 (PRP 05), so the engine is never blocked on four journeys of
   bilingual copy.
4. **Hybrid advance.** Clicking the real highlighted element advances the
   step, AND a Next button is always present. Pure narration does not stick;
   pure do-it-yourself strands anyone who cannot find the target.
5. **Navigate and open, never write.** A step may change route, open the
   `JobDrawer`, switch a `?view=` tab, or set a board filter. A step may
   **never** create a task, change a job's status, or hire an agent. A tour
   that leaves real debris in a client's workspace is worse than no tour.
6. **Four control surfaces**: the `guide` module in Settings → Módulos, a
   per-user row in Settings → General, a sidebar help icon plus first-run
   auto-start, and the `?tour=<id>` URL param. (The URL param was
   de-selected on Q6 and reinstated on Q10, where it is the mechanism for
   agent-launchable tours — recorded here because the two answers otherwise
   read as contradictory.)
7. **Progress in `localStorage`, behind an interface.** Matches the existing
   `mc_lastRoute` / `mc_cachedRole` idiom, needs no migration, and works in
   the Tauri desktop build which has no browser session. The interface exists
   so swapping in a `profiles.preferences jsonb` store later is a one-file
   change, not a refactor.
8. **Card-stack fallback on mobile.** Same content model, different
   renderer: below the `md` breakpoint a journey plays as a sequential
   full-width card stack with no element anchoring. The mobile shell already
   carries ~150 lines of visual-viewport keyboard choreography
   (`dashboard-shell.tsx`) and the sidebar is a `-translate-x-full` fixed
   overlay; anchored coach marks fight both.
9. **Hand-authored interactive SVG for the hero diagram**, mermaid for
   secondary explainers. The hero needs clickable nodes driving a definition
   panel and full light/dark parity; the existing `MermaidDiagram.tsx` is
   chat-coupled and hardcodes `theme: 'dark'`.
10. **Agent tie-in on both ends.** Every journey ends with a prefilled
    `useAskAgent()` handoff ("…or just tell the agent: *automate invoice
    reconciliation*"), and the agent can hand someone a tour via a
    `?tour=<id>` link in chat.

**Route name:** `/guide` (owner's call, asked and answered). Sits alongside
the English-named newer surfaces `/deck` and `/capabilities` rather than the
Spanish `/autonomia` and `/finanzas`.

## Why a click-here tour is a design risk here, and what we do about it

`AGENTS.md` states the house rule: *"the UI is a mirror, the agent is the
operator. If your human asks 'what does this button do?', the right answer is
'tell me what you want and I'll do it.'"*

A conventional product tour teaches button-clicking, which **contradicts the
product thesis**. Decision 10 is the resolution, and it is not decoration:
every journey teaches the *model* and then demonstrates that the model is
reachable by asking. The last step of every journey is a handoff, not a
"You're all set!" confetti screen.

Any PRP that finds itself writing a step whose only content is "now click
this button" should stop and ask what concept that step is teaching.

## Scope

| Area | What changes | PRP |
|---|---|---|
| Module + route | `'guide'` joins `ModuleId`; `/guide` route, nav entry, role gate | [01](01-guide-module-and-hub.md) |
| Concept hub | `/guide` landing: hero SVG concept map, clickable nodes, definition panel with the agent/skill disambiguation, journey cards | [01](01-guide-module-and-hub.md) |
| Tour engine | Zustand+sessionStorage store, SVG-mask spotlight, coach mark + placement math, `<TourHost/>`, mobile card-stack renderer, progress storage interface, anchor-integrity test | [02](02-tour-engine.md) |
| Journeys 1–2 | *Automate your first job*, *Talk to your agent*; `data-tour` anchors across autonomy/board/chat; step gating (`requiresModule`/`requiresRole`/`precondition`) | [03](03-journeys-autonomy-and-agent.md) |
| Control surfaces | Settings → General row, sidebar help icon, first-run auto-start, `?tour=` deep link | [04](04-control-surfaces.md) |
| Journeys 3–4 | *Hire a blueprint* (owner/admin), *Read the map* | [05](05-journeys-hire-and-map.md) |

## Sub-PRP execution plan

1. **[01-guide-module-and-hub.md](01-guide-module-and-hub.md)** — module,
   route, hub, hero diagram. Ships something visible and standalone-valuable
   with **zero tour machinery**. If the epic stopped here it would still be
   worth having.
2. **[02-tour-engine.md](02-tour-engine.md)** — the machinery. Includes one
   throwaway 3-step smoke journey so the PRP is verifiable on its own, and
   the anchor-integrity vitest test that is this epic's main defense against
   silent rot.
3. **[03-journeys-autonomy-and-agent.md](03-journeys-autonomy-and-agent.md)**
   — the two journeys that matter most, plus the step-gating fields they are
   the first to need.
4. **[04-control-surfaces.md](04-control-surfaces.md)** — where a human turns
   this on, off, replays it, and where the agent launches it. Deliberately
   after 03: auto-start is pointless until there is content worth starting.
5. **[05-journeys-hire-and-map.md](05-journeys-hire-and-map.md)** — the two
   remaining journeys. Pure content + anchors on top of a proven engine.

Each PRP is independently buildable and should ship as its own PR merged to
`main` before the next branches — the `agent-blueprint-hiring-flow` pattern,
not the `agent-blueprint-taxonomy` PRP 01+02 bundle (nothing here has that
epic's red-build coupling).

## Known hazards, named up front

These are the things that kill guided tours. Each has an owning PRP.

**Anchor rot.** Someone renames a component, the tour silently points at
nothing, nobody notices for months. **PRP 02 ships a vitest test that fails
CI when a registered step references a `data-tour` id that no file in `src/`
renders.** This is the single highest-value engineering decision in the epic
and almost no product ships it.

**State-dependent steps.** "Click **Build this job**" — except that button
reads **"View 6 tasks"** when the project already has open work
(`BuildJobButton.tsx`, `hasOpenWork`). A tour that assumes a virgin board
lies to the user. PRP 03 introduces per-step `precondition`.

**Two journeys need a module that is off by default.** `autonomy` is
`enabled: false` in `DEFAULTS` (`src/lib/modules.ts`) on every fresh clone,
which is exactly the white-label first-run this epic targets. *Automate your
first job* and *Read the map* both live there. **The hub must render those
cards as locked with a "turn this on in Settings → Módulos" affordance, not
launch into a 404.** PRP 01 builds the locked state; PRP 03/05 supply
`requiresModule`.

**Role.** A `member` cannot open `/deck` or `/capabilities`, sees no Hire
button, and cannot write autonomy state. `canAccessRoute` and the existing
role hook answer this; steps need `requiresRole`. PRP 03.

**i18n volume is the real cost.** Four journeys plus a full concept hub,
bilingual, gated by `npm run i18n:lint` in CI. Realistic estimate:
**250–350 keys × 2 locales.** This dwarfs the engine and is why 03 and 05
are split. Budget accordingly; do not let a PRP quietly ship English-only
placeholder Spanish.

**Verification gap, stated honestly.** This is the feature that most needs a
browser, and no session in this repo's history has had one. Spotlight
geometry, placement flipping, scroll-into-view, focus management, and the
mobile card stack are all things that can only be *proven* by looking. The
epic's defenses are the anchor-integrity test, pure-logic unit tests for the
placement math and step-gating predicates, and typecheck/build — none of
which prove a single pixel. **A human must walk all four journeys, both
themes, both locales, desktop and mobile, before this reaches a client.**

## Deliberately out of scope

- **A sandbox/demo dataset.** Decision 5 forbids tour writes; a "create a
  demo project then clean it up" mode was offered and declined. The teardown
  failure mode is not worth it.
- **`@floating-ui/react` or any tour library.** PRP 02 hand-rolls ~80 lines
  of flip/shift placement. This repo is deliberately conservative at the UI
  dependency layer (`perfect-arrows`, `d3-force`, `dagre` are primitives, not
  component libraries). Reversible if the math proves painful.
- **Account-backed progress.** Decision 7: `localStorage` behind an
  interface. No migration in this epic. There is no reachable Supabase from
  this environment anyway — the standing gap every migration-bearing PRP
  here has flagged.
- **Video, GIFs, or screenshots.** All teaching is live UI or authored SVG.
  Screenshots go stale invisibly; this repo already carries a
  `docs/skilltree-reference/screenshots/` folder proving the point.
- **Localizing the tour beyond `es`/`en`.** Same two locales as the rest of
  the app.
- **Analytics on tour completion.** No event pipeline exists for it and
  inventing one is a different epic.
- **Teaching `/draw3`, `/finanzas`, `/segundo-cerebro`, `/calendar`.** Four
  journeys is already double the original recommendation. Additional
  journeys are pure content on a proven engine — a follow-up, not this.
