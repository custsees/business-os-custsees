# PRP 01 — Skills Catalog UI

> **Status: ✅ COMPLETED**

## Goal
Replace the `EmptyView` placeholder in `/autonomia` with the `SkillsView` component, rendering a grouped list or grid of the 78 canonical skills.

## Requirements
1. **Data Source**: Read from `src/features/autonomy/data/index.ts` via `getSkills()` to list all canonical skills.
2. **Layout**:
   - Render the skills in a grid or masonry layout, visually grouped by their primary department or category.
   - Each skill card should show its name, short description, and prerequisites (if any).
3. **Integration**:
   - Replace the fallback `<EmptyView label={t('empty.skills')} />` in `AutonomyShell.tsx` with `<SkillsView />`.
4. **i18n**: Ensure strings use the `next-intl` translation keys from `src/messages/es.json` (no hardcoded strings).

## Deliverables
- `src/features/autonomy/components/skills/SkillsView.tsx`
- `src/features/autonomy/components/skills/SkillCard.tsx`
