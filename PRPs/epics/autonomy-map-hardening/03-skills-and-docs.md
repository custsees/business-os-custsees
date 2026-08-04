# PRP 03 — Skills catalog correctness & docs

> **Status: 📝 PROPOSED**
>
> Closes findings **F10**, **F11**, **F12** from the epic README, and ends with
> the browser QA pass neither epic has had.

## Goal

Stop the Skills catalog calling an endpoint members aren't allowed to call, join
the map→catalog bridge that was left dangling, and make every status block and
document say what actually shipped.

## 1. Gate the deck fetch by role (F10)

**Now:** `/autonomia` is open to `member` (`src/lib/permissions.ts:38`).
`/api/deck/overview` is owner/admin — `requireDeckAccess` → `requireDeckUser`
(`src/lib/deck-auth.ts:10-15`). `SkillsView.tsx:24` calls `useDeckOverview()`
unconditionally, so a member visit fires a guaranteed 403 and writes that error
into the shared `deck-store`, where `/deck` will later read it.

`CoverageView.tsx:26-35` — the precedent from the completed epic — guards the
same fetch behind `canEdit`.

**Requirements**

1. Guard the call on `canEdit` from `useAutonomyState()`, matching `CoverageView`.
2. Decide what a member sees. Coverage is derived from two sources —
   `stateByJobId` (RLS-visible to members) and the deck inventory (not). With no
   inventory, `matchSkillCoverage` still resolves job-derived coverage, so the
   honest answer is: show the catalog and job-derived status, hide the fleet
   filters and the "implemented by" pills, rather than silently reporting every
   skill `unfulfilled`. Make that explicit in `SkillCoverageBadge` — an absent
   inventory is not evidence of absence.
3. Consider whether `SkillsView` should own the global `deck-store` at all, given
   it can mount on a surface `/deck` doesn't gate.

**Acceptance:** a `member` session on `/autonomia?view=skills` triggers no
`/api/deck/overview` request, sees no error state, and sees no coverage claim
that depends on data it cannot read.

## 2. Join the map→catalog skill bridge (F11)

**Now:** `JobNodeMap.tsx:163-166` hands `skillId` to `onSelectSkill`;
`FanView.tsx:201` receives `onSelectSkill={() => setParams({ view: 'skills' })}`
and discards it. The user lands on an unfiltered catalog of 78 skills.

`SkillsView` holds its selection in local state
(`useState<Skill | null>`, line 22) with no URL param, so there is nothing to
link to.

**Requirements**

1. Add `?skill=` to `useAutonomyParams` (alongside the existing `dept` / `job`)
   and drive `SkillsView`'s drawer from it, mirroring how `?job=` drives
   `JobDrawer`. This also makes a skill deep-linkable and back-button-correct,
   which local state never was.
2. `FanView` passes the id through: `onSelectSkill={(id) => setParams({ view: 'skills', skill: id, job: null })}`.
   Clear `job` — otherwise `?job=` lingers on the skills view (`setParams` merges).
3. Give the drawer a way back: the skill it opened came from a job on the map.

**Acceptance:** clicking a sprouted skill dot on a selected job's branches opens
that skill's drawer in the catalog; the URL round-trips on reload and back.

## 3. True up the status blocks (F12)

`autonomy-radial-map` shipped across `6de95a8`, `cdf4670`, `e8e0fa0`, `8544433`
(plus `a717050`, `fea0b64`), yet:

- All four of its PRPs still read `> **Status: 📝 PROPOSED**`.
- Its `README.md` table reads `⏳ Not started` for all four rows.

**Requirements**

1. Update each `autonomy-radial-map` PRP's status block to what is true after
   this epic lands, and — following the house convention from
   `PRPs/completed/epics/` — record in each what was **deliberately not** built
   and why. In particular PRP 03's staggered `--d` animation and PRP 04's
   `.node.selected` pseudo-element rings were specified against CSS the app
   doesn't have (see the epic README's out-of-scope note on `animate-in`).
2. Update the `autonomy-radial-map` README table.
3. Once both epics are genuinely closed, move them to `PRPs/completed/epics/`
   and update the two tables in `PRPs/README.md` (lines 63-64 list them as in
   flight).

## 4. Document what shipped (F12, cont.)

**Now:** `docs/AUTONOMY-MAP.md:86`, under *What this is not*, still says:

> **No MAP view yet**: The third core tab (MAP) is reserved for a future epic.

Both the MAP view and the Skills catalog are undocumented, and `AGENTS.md`'s
alpha-gaps section still describes only the completed board epic.

**Requirements**

1. Rewrite that bullet and add two sections to `docs/AUTONOMY-MAP.md`:
   - **MAP view** — the two states, how zoom doubles as navigation, the inverted
     encoding (fill weight = autonomy, color = department — the opposite of the
     board's), and the presentation-filter decision from PRP 02 §3.
   - **Skills catalog** — the 78 canonical skills, how coverage is inferred, and
     the caveat below.
2. **Document the coverage heuristic's failure mode.** `matchSkillCoverage`
   (`src/features/autonomy/lib/match-skill-coverage.ts:76, 95, 109`) marks a
   skill `deployed` on a **2-token overlap** against an agent's name +
   `personaExcerpt` or a cron's label + prompt. Tokens are any word longer than
   two characters, so two incidental words are enough. Unlike the board's
   evidence rule — where `live` demands an explicit link and a `selfReported`
   flag if there isn't one — nothing here is confirmed by a human. Either state
   plainly in the doc that catalog coverage is a *suggestion*, or raise the
   threshold and require an explicit link for `deployed`. Prefer the latter: it
   matches the epic this one builds on.
   Note PRP 02 of `autonomy-skills-catalog` asked for `suggestLinks`
   (`src/features/autonomy/lib/suggest-links.ts`) to be reused or extended; a
   parallel matcher was written instead. Reconciling them is optional, but two
   scoring functions for one job will drift.
3. Update `AGENTS.md`: the surfaces list, and an honest alpha-gaps entry for both
   epics carrying whatever the QA pass below leaves unverified.
4. `getSkillDepartment` (`data/index.ts:196`) assigns each skill to the
   **first** job that references it. 4 of 78 skills span multiple departments, so
   4 cards sit under an arbitrary heading. Worth one sentence in the doc; not
   worth a schema change.

## 5. The QA pass neither epic has had

Everything in this epic was found by reading code and compiled CSS. Nobody has
looked at either surface in a browser — the same gap `AGENTS.md` already records
for the completed autonomy-map epic.

Run, and record the result honestly in each PRP's status block:

- [ ] Sky → dive → fan → rise, by scroll, by click, and by chevron.
- [ ] Both themes. The `--ivory` light-mode value from PRP 01 is the risk.
- [ ] Both locales, tooltips included.
- [ ] Mobile width (< 700px): `LOWFX` off, no stars, no `animateMotion`, chrome usable.
- [ ] A real `member` session on both views.
- [ ] Console clean — no hydration warnings (PRP 02 §5).
- [ ] Keyboard: reach a skill card, open the drawer, tab-trap, Escape, focus restored.

## Deliverables

- `src/features/autonomy/components/skills/SkillsView.tsx`, `SkillCoverageBadge.tsx` — role-gated fetch, honest empty coverage.
- `src/features/autonomy/hooks/useAutonomyParams.ts` — `?skill=`.
- `src/features/autonomy/components/map/FanView.tsx` — pass the skill id through.
- `src/features/autonomy/lib/match-skill-coverage.ts` — threshold decision.
- `PRPs/epics/autonomy-radial-map/*` — status blocks and README table.
- `PRPs/README.md` — in-flight vs. completed tables.
- `docs/AUTONOMY-MAP.md`, `AGENTS.md`.
