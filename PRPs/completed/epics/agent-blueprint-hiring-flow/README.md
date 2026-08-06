# EPIC: Agent Blueprint Hiring Flow (`agent-blueprint-hiring-flow`)

> **Status:** ✅ Done (2026-08-05) — all 4 PRPs shipped, PRs #49-#52
> **Prerequisites:** `epics/agent-blueprint-taxonomy/` must ship first (needs its
> renamed `Blueprint` vocabulary from PRP 02 and the
> `agent_fleet_config.blueprint_ids` column + Settings UI from PRP 03) — shipped
> 2026-08-05.
> **Out of scope:** anything not explicitly decided below — see "Deliberately
> out of scope"

---

## Goal

Build the payoff `docs/AGENT-TAXONOMY.md` §4 promised but deferred: turn an
open Agent Blueprint into a real, working agent with one click from its
drawer, and reframe the coverage badges from a status board into an actual
hiring report. This is the follow-on epic `agent-blueprint-taxonomy`'s
decision log (item 4) named explicitly — it does not start until that epic
has shipped and the vocabulary has been used for real.

**Naming correction, found during PRP 04:** this goal (and decision 6 below,
and the PRP 04 filename/title) all say "reframe `CoverageView`". That file
turns out to have zero blueprint-coverage code — a fact the taxonomy epic's
PRP 03 already found and documented once. The real reframe target is
`BlueprintCoverageBadge.tsx` + `BlueprintsView.tsx`. Left as-written here
(historical decision record); PRP 04's own status block has the correction
and the fix.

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
4. **[04-coverage-hiring-report.md](04-coverage-hiring-report.md)** ✅ —
   the coverage badges' reframe (not `CoverageView` — see the goal section's
   correction above), independent of 01–03 beyond sharing the same
   "filled/in progress/open" vocabulary.

01–03 shipped as 3 separate PRs, each merged to `main` before the next
branched — no red-build risk, since each is independently buildable (unlike
the taxonomy epic's PRP 01+02, which genuinely couldn't split). 04 shipped
last despite being independent of 01–03, matching this file's own original
sequencing note that it could go "before, after, or alongside."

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

- [x] `npm run typecheck` / `npm run build` / `npm run i18n:lint` /
      `npm run test` (new) / `npm run validate:autonomy` all pass — every
      phase, not just the final state
- [x] Clicking "Hire" on an open blueprint creates a new `agent_fleet_config`
      row with `is_active: false`, `blueprint_ids: [thatBlueprintId]`, and a
      persona pre-fill sourced from the blueprint's description — **not**
      also a `tools[]` pre-fill: PRP 01's status block found the original
      plan (union the blueprint's jobs' `tools[]`) contradicts itself,
      since that field holds integration product names in a vocabulary
      `unknownTools()` would reject 100% of the time. `tools` is left `null`
      (unrestricted) by design; verified by code review, not a live Supabase
      round-trip (none reachable from this environment)
- [x] The review screen shows blueprint context (department, owned jobs)
      alongside the standard editable agent fields, and an explicit Activate
      action flips `is_active` — code-verified; also required fixing a real
      gap (PATCH had no `isActive` field at all before PRP 02)
- [x] A hired-but-not-yet-activated agent does not appear in the `/chat`
      agent picker — by construction (`is_active: false`, the same flag
      every other "member-facing" read path in this app already filters on);
      not exercised against a live picker
- [x] Coverage badges (`BlueprintCoverageBadge.tsx`/`BlueprintsView.tsx` —
      not `CoverageView.tsx`, see the goal section) show filled/in-progress/
      open counts per department in both `es` and `en`, with no leftover
      `deployed`/`planned`/`unfulfilled` **display** strings — confirmed via
      a repo-wide grep after the rename; the internal `CoverageStatus` data
      values are unchanged on purpose (see PRP 04's status block)
- [x] Only owner/admin sessions see the "Hire" button; a member session does
      not — `shouldShowHireButton()` is unit-tested; not exercised against a
      real member session/browser
- [ ] Browser click-through — same standing gap as every autonomy epic
      before this one; not exercised in this environment. Everything above
      marked done was verified by typecheck/build/vitest (including, for the
      first time in this epic family, tests run against the **real**
      business catalog data for `computeHiringReport()`) and code reading,
      not a live browser session or a live Supabase project.
