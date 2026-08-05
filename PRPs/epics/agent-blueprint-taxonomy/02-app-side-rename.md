# PRP 02: App-Side Rename — Types, Components, i18n, Coverage Lib

> **Epic:** Agent Blueprint Taxonomy (`agent-blueprint-taxonomy`)
> **Status:** Proposed
> **Dependencies:** 01 (catalog fields must already be `blueprints`/`blueprint`
> before app code can read them)

---

## Goal

Update every app-side reference from the catalog's old `Skill`/`skills`
vocabulary to `Blueprint`/`blueprints`, and demote
`match-skill-coverage.ts`'s fuzzy guess to an explicitly-labeled suggestion
(the real link lands in PRP 03 — this PRP just stops the guess from
presenting itself as fact).

## Ground truth (verified against the real files, 2026-08-05)

- `src/features/autonomy/data/index.ts` exports a `Skill` type (confirmed via
  `import type { Catalog, Skill } from '../data'` in
  `match-skill-coverage.ts`), plus a data-lookup surface that includes
  `getJobsBySkill` per `docs/AGENT-TAXONOMY.md` §6 — audit the file's full
  export list when this PRP runs, this document doesn't re-derive it.
- `src/features/autonomy/lib/match-skill-coverage.ts` exports
  `CoverageStatus` (`'deployed' | 'planned' | 'unfulfilled'`),
  `FulfillmentLink` (`kind: 'skill' | 'agent' | 'cron' | 'job'`),
  `SkillCoverageResult`, and `matchSkillCoverage(catalog, skill)` — a
  token-overlap fuzzy matcher (`tokenize`/`intersection` over description
  text).
- `src/features/autonomy/components/skills/` has exactly 4 components:
  `SkillCard.tsx`, `SkillCoverageBadge.tsx`, `SkillsView.tsx`,
  `SkillDrawer.tsx`.
- `src/messages/en.json` has `"skills"` keys in at least 5 places (line-grep
  hits as of this writing: 164, 246, 252, 433, 1248) — **not all of them are
  the autonomy catalog**. The hit at line 433 ("Available skills
  (.claude/skills/)") belongs to the Artificial Brain's memory-skills
  surface, unrelated to this rename. Confirm each hit's containing object
  before touching it. Same audit needed in `es.json`.

## Detailed changes

### 1. Types and data layer (`src/features/autonomy/data/index.ts`)

- `Skill` → `Blueprint`
- `getJobsBySkill` → `getJobsByBlueprint`
- Any other `*Skill*`-named export reading the catalog's renamed fields —
  audit the full file, the list above isn't exhaustive.

### 2. Coverage library

- `src/features/autonomy/lib/match-skill-coverage.ts` →
  `src/features/autonomy/lib/suggest-blueprint-coverage.ts`
- `matchSkillCoverage` → `suggestBlueprintCoverage`; `SkillCoverageResult` →
  `BlueprintCoverageResult`
- `CoverageStatus` gains a way to distinguish an explicit `blueprint_ids`
  match (PRP 03) from a token-overlap suggestion — exact shape is PRP 03's
  call since it owns the explicit-link data source. This PRP's job is to
  stop returning `'deployed'` from fuzzy matching alone: downgrade the
  ceiling to `'planned'` for anything not explicitly linked, matching the
  precedent already noted in `docs/AGENT-TAXONOMY.md` §1 where the fuzzy
  path was downgraded once before for the same honesty reason.

### 3. Components

- `src/features/autonomy/components/skills/` →
  `src/features/autonomy/components/blueprints/`
- `SkillCard.tsx` → `BlueprintCard.tsx`, `SkillCoverageBadge.tsx` →
  `BlueprintCoverageBadge.tsx`, `SkillsView.tsx` → `BlueprintsView.tsx`,
  `SkillDrawer.tsx` → `BlueprintDrawer.tsx`
- `CoverageView.tsx` stays in place for this PRP (its "reframe as hiring
  report" is follow-on-epic scope per `docs/AGENT-TAXONOMY.md` §9) — only
  update its imports/props to the renamed types.

### 4. i18n (`src/messages/{es,en}.json`)

- `autonomy.skills.*` → `autonomy.blueprints.*` — audit every `skills` hit in
  both files first; only touch keys nested under `autonomy`, per the
  ground-truth note above that at least one `skills` key belongs to an
  unrelated surface (Artificial Brain's `.claude/skills/`).
- Run `npm run i18n:lint` after — the allowlist in that script already
  exempts Canvas/Draw3/voice HUD/Notifications/Search/shared chrome;
  `/autonomia` is not on that list, so every renamed key needs both locales
  filled, no new allowlist entries.

### 5. Validator script cross-reference

- `scripts/validate-autonomy-catalog.mjs`'s `ICON_REGISTRY_KEYS` and any
  other constants that don't reference "skill" are untouched — only the
  parts listed in PRP 01 step 4 change, and that's PRP 01's file to edit, not
  this one's. Listed here only so this PRP doesn't duplicate that work.

## Verification Plan

### Automated

```bash
npm run typecheck
npm run i18n:lint
npm run build
```

### Manual

1. `/autonomia?view=skills` (whether the route/query param itself changes is
   a product decision, not required by this PRP — confirm with the epic
   owner whether only the label changes or the URL too) renders blueprint
   cards with correct names in `es` and `en`.
2. Open a blueprint's drawer — the coverage badge shows "planned" (not
   "deployed") for any blueprint that was previously fuzzy-matched to
   `'deployed'`, confirming the honesty downgrade took effect.
3. Grep the full `src/features/autonomy/` tree for residual `skill`
   (case-insensitive) after the rename — anything left should be either a
   comment explaining the historical name or a genuine reference to
   `daemon/skills/` (the Anthropic-SDK capability packs, which this epic
   never touches).
