# Epic: Autonomy Skills Catalog (`autonomy-skills-catalog`)

## Goal
Build the standalone Skills catalog for `/autonomia`. This provides a centralized list/grid view of the 78 canonical skills defined in `catalog.json` and cross-references them against the local fleet to show coverage and fulfillment status. 

## Reference Material
- **Data Source:** `docs/skilltree-reference/skilltree-reference/skilltree_jobs_canonical.json`

## Fixed Decisions
- **D1: Route & Shell:** Replaces the `EmptyView` placeholder in `AutonomyShell.tsx` when `view === 'skills'`.
- **D2: Inventory Sourcing:** We read live fleet status by calling `GET /api/deck/overview` to get the list of available `DeckSkillInfo`, `DeckAgentInfo`, and `DeckCronInfo`.
- **D3: Matching Logic:** Matching canonical skills to fleet components is achieved by string-matching `linked_ref` / `name` or evaluating overlapping tokens, similar to the logic implemented in PRP 06 of the core autonomy map.

## PRPs in Order

| # | PRP | Status | Goal |
|---|---|---|---|
| 01 | [Skills Catalog UI](01-skills-catalog-ui.md) | ⏳ Not started | Render the grid/list layout for the 78 canonical skills grouped by category or department. |
| 02 | [Fleet Coverage Mapping](02-fleet-coverage-mapping.md) | ⏳ Not started | Bridge the catalog skills with the `DeckInventory` to indicate which skills are fulfilled. |
| 03 | [Details Panel](03-details-panel.md) | ⏳ Not started | Implement a detail view/drawer for individual skills showing descriptions, prerequisites, and the specific jobs they unlock. |
