# EPIC: Agent Blueprint Hiring Flow (`agent-blueprint-hiring-flow`)

> **Status:** Proposed — decisions recorded, implementation not started
> **Prerequisites:** `epics/agent-blueprint-taxonomy/` must ship first (needs its
> renamed `Blueprint` vocabulary from PRP 02 and the
> `agent_fleet_config.blueprint_ids` column + Settings UI from PRP 03)
> **Out of scope:** anything not explicitly decided below — see "Deliberately
> out of scope"

---

## Goal

Build the payoff `docs/AGENT-TAXONOMY.md` §4 promised but deferred: turn an
open Agent Blueprint into a real, working agent with one click from its
drawer, and reframe `CoverageView` from a status board into an actual hiring
report. This is the follow-on epic `agent-blueprint-taxonomy`'s decision log
(item 4) named explicitly — it does not start until that epic has shipped and
the vocabulary has been used for real.

## Decisions (recorded 2026-08-05, before this epic was written)

1. **Entry point: the Blueprint drawer only.** A "Hire" button on the
   existing drawer (today's `SkillDrawer.tsx`, `BlueprintDrawer.tsx` after
   the taxonomy epic's PRP 02) — not a second entry point from CoverageView.
2. **Always scaffold a brand-new agent.** No "attach to an existing agent"
   alternative path. Consolidating multiple blueprints onto one agent stays a
   manual Settings edit (`blueprint_ids`).
3. **A dedicated new "review this hire" screen** — not the existing
   `AgentDetailModal`. Reasoning at decision time: blueprint-specific context
   (which job, which department, why this persona) that the generic agent
   editor has no reason to show.
4. **Owner/admin only.** No member "request a hire" flow.
5. **One blueprint per hire action.** No multi-select.
6. **`CoverageView` badges are replaced, not augmented.**
   `deployed`/`planned`/`unfulfilled` language goes away in favor of
   filled/in-progress/open, matching `docs/AGENT-TAXONOMY.md`'s own example
   ("Back office: 11 positions, 2 filled, 3 in progress, 6 open").
7. **Same copy in business and family mode.** No per-mode tone variation.
8. **Immediate create, no preview step.** Clicking "Hire" writes the draft
   `agent_fleet_config` row right away (`is_active: false`); the review
   screen (decision 3) is where it gets edited before going live.

## Scope

| Area | What changes | PRP |
|---|---|---|
| API | New "create draft agent from blueprint" endpoint — pre-fills persona/tools/`blueprint_ids` from the blueprint and its jobs | [01](01-hire-api-and-scaffold.md) |
| UI — new screen | Dedicated review/activate screen for a freshly-scaffolded draft agent | [02](02-review-screen.md) |
| UI — entry point | "Hire" button on the blueprint drawer, owner/admin gated | [03](03-hire-entry-point.md) |
| UI — CoverageView | Reframe as a hiring report (filled/in progress/open), both locales | [04](04-coverage-hiring-report.md) |

## Sub-PRP execution plan

1. **[01-hire-api-and-scaffold.md](01-hire-api-and-scaffold.md)** ✅ — the
   scaffold endpoint and its pre-fill logic. Shipped as a new dedicated route
   (`POST /api/settings/agents/hire`), not a flag on the existing create
   route — see the PRP's own status block for why. Also the occasion for this
   repo's first automated tests (`vitest`, wired into CI).
2. **[02-review-screen.md](02-review-screen.md)** ✅ — the new dedicated screen
   a freshly-scaffolded draft opens into. Found and fixed a real gap along
   the way: PATCH had no path to ever set `is_active: true` at all.
3. **[03-hire-entry-point.md](03-hire-entry-point.md)** ✅ — the drawer button
   that calls 01 and opens 02.
4. **[04-coverage-hiring-report.md](04-coverage-hiring-report.md)** —
   `CoverageView`'s reframe, independent of 01–03 beyond sharing the same
   "filled/in progress/open" vocabulary.

01–03 are one continuous user flow and should ship together. 04 is a
presentation-only change and can ship before, after, or alongside them.

## Deliberately out of scope

Everything the decision log above didn't choose:
- Hiring from CoverageView directly (decision 1)
- Attaching a blueprint to an existing agent as part of the hire flow
  (decision 2) — still possible manually via Settings, just not part of this
  flow
- Reusing `AgentDetailModal` for the review step (decision 3)
- Member-initiated hire requests (decision 4)
- Multi-blueprint hires (decision 5)
- A preview/confirm step before the draft row is created (decision 8)
- Auto-activating a hired agent without review — already ruled out in
  `docs/AGENT-TAXONOMY.md` §8, reconfirmed by decision 3 here

## A known rough edge, flagged rather than solved

Decision 2 means clicking "Hire" on a blueprint that *already* has an agent
built from it (via `blueprint_ids`) still creates a second, new draft agent —
there's no dedup guard or "you already have one, hire another?"
confirmation. Worth watching once this ships: if duplicate/abandoned draft
agents pile up in practice, that's a signal to revisit decision 2, not a bug
to silently work around here.

## Verification & acceptance criteria

- [ ] `npm run typecheck` / `npm run build` / `npm run i18n:lint` all pass
- [ ] Clicking "Hire" on an open blueprint creates a new `agent_fleet_config`
      row with `is_active: false`, `blueprint_ids: [thatBlueprintId]`, and a
      persona/tools pre-fill sourced from the blueprint's description and its
      jobs' `tools[]`
- [ ] The review screen shows blueprint context (department, owned jobs)
      alongside the standard editable agent fields, and an explicit Activate
      action flips `is_active`
- [ ] A hired-but-not-yet-activated agent does not appear in the `/chat`
      agent picker
- [ ] `CoverageView` shows filled/in-progress/open counts per department in
      both `es` and `en`, with no leftover `deployed`/`planned`/`unfulfilled`
      strings
- [ ] Only owner/admin sessions see the "Hire" button; a member session does
      not
- [ ] Browser click-through — same standing gap as every autonomy epic
      before this one; not exercised in this environment
