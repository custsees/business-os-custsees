# PRP 02: App-Side Rename — Types, Components, i18n, Coverage Lib

> **Epic:** Agent Blueprint Taxonomy (`agent-blueprint-taxonomy`)
> **Status: ✅ IMPLEMENTED (2026-08-05).** Landed together with PRP 01 (see
> that PRP's status block for why). `npm run typecheck`, `npm run i18n:lint`,
> `npm run build`, `npm run validate:autonomy`, and `npm test -w daemon`
> (165/165, unaffected) all clean.
>
> **The real scope was larger than this PRP's own ground truth found.**
> Auditing the actual files during implementation (not just following the
> PRP's file list) turned up several gaps:
> - `Job.skill_names: string[]` — a derived public field with 4 consumers
>   (`JobCard.tsx`, `JobDrawer.tsx`, `job-brief.ts`, `suggest-links.ts`) —
>   wasn't in the original ground-truth table. It's now `blueprint_name:
>   string | null`, flipping array→scalar with the rest of the model.
> - **The MAP view was untouched by the written plan entirely.**
>   `DepartmentHub.tsx` (sky tooltips) and `JobNodeMap.tsx` (the sprouted
>   dot on a selected job, `FanView.tsx`'s wiring) all consumed the old
>   `job.skills[]` array directly. A job now owns at most one blueprint, so
>   the "arc of sprouted dots" `JobNodeMap.tsx` used to draw collapses to at
>   most one dot — implemented as such, not left as a dead multi-item branch.
>   `DepartmentHub.tsx`'s redundant `catalog.getSkill()` re-lookup (the `Job`
>   already carries the resolved name) is gone along with its now-dead
>   `useCatalog()`/`useLocale()` calls — an incidental simplification, not
>   scope creep: the old code was strictly worse at doing the same thing.
> - `i18n`: the ground truth's 5-hit list of `"skills"` keys in `en.json`
>   missed 2 real ones (`autonomy.blueprints` itself, and `autonomy.empty.
>   blueprints`) and misattributed a 4th. Also found 3 more under
>   `autonomy.board` (`skillsOwnedByPerson`/`skillsAssist`/`skillsTitle`,
>   now `blueprint*`) and 2 under `autonomy.map` (`noSkills`→`noBlueprint`,
>   `skillTooltip`→`blueprintTooltip`) the ground truth never mentioned.
> - **Decided the URL param too** — the PRP left "whether the URL changes,
>   not just the label" as an open question for whoever implements it. It
>   changed: `?view=skills&skill=<id>` → `?view=blueprints&blueprint=<id>`,
>   and `AutonomyViewId`'s `'skills'` literal → `'blueprints'`. Leaving the
>   URL on the old word while everything it points at says "blueprint" would
>   have reintroduced the exact collision this epic exists to remove.
> - Fixed the fuzzy-coverage downgrade slightly more broadly than the PRP's
>   literal wording: not just "the fuzzy path" but the **entire** fleet-
>   inventory section (including what used to read as an "exact" name/id
>   match), since none of it is a genuine declared Blueprint↔Agent link
>   until PRP 03's `blueprint_ids` exists — an exact string coincidence is
>   still a guess, just a more confident-sounding one.
> - The `en.json`/`es.json` round-trip through `JSON.parse`/`stringify`
>   incidentally fixed a **pre-existing, unrelated duplicate-key bug**:
>   `autonomy.board.implementedBy`/`notLinkedYet` were each defined twice in
>   both locale files (lines ~1383 and ~1396 pre-existing), with the second
>   occurrence silently winning per JS object semantics — so the app's actual
>   behavior is unchanged, but the JSON source no longer lies about it.
>
> `docs/AUTONOMY-MAP.md` updated to match (view id, query param, the now-
> single sprouted dot, and the coverage section's stale claim that a
> fleet-inventory match alone could reach "deployed" — no longer true).
>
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

- `src/features/autonomy/data/index.ts` — the full `skill`-named surface,
  enumerated by reading the file (2026-08-05), not hedged:

  | Symbol | Line | Kind |
  |---|---|---|
  | `Skill` | 39 | exported interface |
  | `Catalog.getSkill(id, locale?)` | 155 | interface method |
  | `Catalog.getSkills(locale?)` | 156 | interface method |
  | `Catalog.getJobsBySkill(skillId, locale?)` | 157 | interface method |
  | `Job.skill_names: string[]` | 64 | **derived public field** |
  | `buildSkill(id, locale)` | 192 | internal factory |

  **`Job.skill_names` is the easy one to miss** — it's a derived display
  field (`raw.skills.map(id => buildSkill(id, locale).name)`, line 239) with
  four consumers outside the data layer:
  `components/board/JobCard.tsx:81,83`, `components/board/JobDrawer.tsx:216,218`,
  `lib/job-brief.ts:40-41` (the agent-facing brief text), and
  `lib/suggest-links.ts:32` (tokenized for LinkPicker suggestions). Renaming
  it to `blueprint_name` also flips it from array to scalar, since a job now
  owns exactly one blueprint — check each consumer's `.length`/`.map()`/
  `.join()` usage rather than a blind find-replace.
- `src/features/autonomy/lib/match-skill-coverage.ts` exports
  `CoverageStatus` (`'deployed' | 'planned' | 'unfulfilled'`),
  `FulfillmentLink` (`kind: 'skill' | 'agent' | 'cron' | 'job'`),
  `SkillCoverageResult`, and `matchSkillCoverage(catalog, skill)` — a
  token-overlap fuzzy matcher (`tokenize`/`intersection` over description
  text).
- `src/features/autonomy/components/skills/` has exactly 4 components:
  `SkillCard.tsx`, `SkillCoverageBadge.tsx`, `SkillsView.tsx`,
  `SkillDrawer.tsx`.
- `src/messages/{en,es}.json` each have **7** `"skills"` keys, not 5 — and
  both files share identical line numbers, so one audit covers both. Resolved
  to their JSON paths (2026-08-05), with the verdict per hit:

  | Line | JSON path | Rename? |
  |---|---|---|
  | 164 | `deck.home.stats.skills` | ❌ daemon skills — leave |
  | 246 | `capabilities.tabs.skills` | ❌ daemon skills — leave |
  | 252 | `capabilities.skills` | ❌ daemon skills — leave |
  | 433 | `chat.commandPalette.commands.skills` | ❌ leave |
  | 1248 | `autonomy.nav.skills` | ✅ rename |
  | 1254 | `autonomy.empty.skills` | ✅ rename |
  | 1257 | `autonomy.skills` | ✅ rename — **the main object** |

  Two corrections to an earlier draft of this PRP: the 5-hit list omitted
  **1257, the very object being renamed**, plus 1254; and line 433 was
  attributed to the Artificial Brain's `.claude/skills/` surface — its string
  mentions that path but the key lives under `chat.commandPalette.commands`.
  The conclusion was right (don't touch it), the reason wasn't.

  The four ❌ rows are the payoff described in `docs/AGENT-TAXONOMY.md` §4:
  after this epic they are the *only* remaining "skills" in the UI, and they
  all correctly mean `daemon/skills/` capability packs.

## Detailed changes

### 1. Types and data layer (`src/features/autonomy/data/index.ts`)

Per the enumerated table above — all six symbols, not just the first two:

- `Skill` → `Blueprint`
- `getSkill` → `getBlueprint`, `getSkills` → `getBlueprints`
- `getJobsBySkill` → `getJobsByBlueprint`
- `buildSkill` → `buildBlueprint` (internal, but keep it consistent)
- `Job.skill_names: string[]` → `Job.blueprint_name: string | null` —
  **array to scalar**, since PRP 01 makes `jobs[].blueprint` single-valued
  and nullable for always-on jobs. Update all four consumers listed above;
  `job-brief.ts` and `suggest-links.ts` both assume an array today.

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
