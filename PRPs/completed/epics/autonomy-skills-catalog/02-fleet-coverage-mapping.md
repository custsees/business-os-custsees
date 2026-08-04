# PRP 02 — Fleet Coverage Mapping

> **Status: ✅ COMPLETED**

## Goal
Bridge the canonical skills catalog with the live fleet inventory (`DeckInventory`) to visualize which canonical skills are currently fulfilled.

## Requirements
1. **Live Inventory Data**: 
   - Fetch the live fleet inventory via `GET /api/deck/overview` or the `useDeckOverview()` hook (similar to `CoverageView.tsx`).
2. **Matching Logic**:
   - Compare canonical skill names/tokens against the `DeckSkillInfo`, `DeckAgentInfo`, and `DeckCronInfo` from the inventory to establish links.
   - Utilize or extend the `suggestLinks` helper in `src/features/autonomy/lib/suggest-links.ts` to score and verify matches.
3. **Coverage Indicators**:
   - Update `SkillCard.tsx` to display an indicator badge (e.g., "Deployed", "Planned", "Orphaned") based on whether a local fleet item implements this skill.
   - If linked, show the specific fleet item name/icon (e.g., "Agent: Finance Analyst").

## Deliverables
- Extend `SkillsView.tsx` with data fetching from the `DeckInventory`.
- `SkillCoverageBadge.tsx` component for visual status encoding.
