# PRP 03: "Hire" Button on the Blueprint Drawer

> **Epic:** Agent Blueprint Hiring Flow (`agent-blueprint-hiring-flow`)
> **Status:** Proposed
> **Dependencies:** 01, 02 (the button needs both the create endpoint and
> somewhere to navigate to)

---

## Goal

Add the actual trigger: a "Hire" button on the blueprint drawer
(`SkillDrawer.tsx` → `BlueprintDrawer.tsx` per the taxonomy epic), visible
only to owner/admin sessions, that calls PRP 01's endpoint and navigates to
PRP 02's review screen.

## Ground truth (verified against the real component, 2026-08-05)

`src/features/autonomy/components/skills/SkillDrawer.tsx` (pre-rename)
already:

- Takes `skill: Skill`, `coverage?: SkillCoverageResult`,
  `hasInventory?: boolean`, `onClose` as props.
- Reads `useCatalog()`, `useAutonomyState()`, `useAutonomyParams()`.
- Renders a coverage badge (`SkillCoverageBadge`) and unlocked-jobs list
  (`catalog.getJobsBySkill(skill.id, locale)`).
- Uses `useTranslations('autonomy.skills')` /
  `('autonomy.skills.drawer')` — the Hire button's copy belongs in the same
  i18n namespace (renamed to `autonomy.blueprints.drawer` per the taxonomy
  epic's PRP 02).

This drawer does not currently know about permissions/roles at all — it's
presentation over catalog + coverage data. Gating the Hire button to
owner/admin needs a role check that isn't in this component's props today;
confirm the cleanest way to get that in (a session hook already used
elsewhere in `/autonomia`, vs. threading a prop down from the page).

## Detailed changes

### 1. Button placement

Add a "Hire" button in the drawer, positioned near the existing coverage
badge — visible only when coverage is NOT already `'deployed'` via an
explicit link (an already-fully-staffed blueprint showing a redundant "hire
more" button unprompted would be confusing; exact visibility rule — hide
entirely vs. show as secondary action — is an implementation call, default
to hiding once explicitly covered).

### 2. Permission gate

Render nothing (not a disabled button — per this repo's module-hiding
convention of "absent, not forbidden," documented for API routes and worth
carrying into UI too) for member sessions.

### 3. Click behavior

Call PRP 01's endpoint with the current `skill.id` (blueprint id), then
navigate to PRP 02's review screen using the returned agent id. Handle the
loading/error state consistently with how the rest of `/autonomia` handles
its mutations (`update_job_status`/`link_job` calls already have an
established pattern to match — see `LinkPicker.tsx`).

## Verification Plan

### Automated

```bash
npm run typecheck
npm run i18n:lint
npm run build
```

### Manual

1. As owner/admin, open an open (uncovered) blueprint's drawer — confirm
   the Hire button renders and works end to end (creates draft, navigates to
   review).
2. As a member session, open the same drawer — confirm no Hire button,
   disabled or otherwise.
3. Open a blueprint that already has an explicit `'deployed'` link —
   confirm the button's visibility matches whatever rule step 1 above
   settled on.
