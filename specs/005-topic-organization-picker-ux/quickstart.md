# Quickstart: Topic Organization & Picker UX (005-topic-organization-picker-ux)

## Verification Scenarios

### Automated Verification
```bash
# 1. Daemon typecheck & partition test
cd daemon && npm run typecheck && npm test -- test/tools-categories.test.ts

# 2. App typecheck & i18n lint
cd .. && npm run typecheck && npm run i18n:lint

# 3. Unit tests & production build
npm run test && npm run build
```

### Manual Integration Flow

1. **Agent Authoring Picker Verification**:
   - Open `/capabilities?tab=agents` and click `+ New Agent`.
   - Verify tool checkboxes are grouped into category sections.
   - Type in the tool search box and verify instant text filtering.
   - Verify skills checkboxes are grouped by category.

2. **Category Filtering in Agents Tab**:
   - Assign a category (e.g. `engineering`) to an agent and save.
   - In `AgentsTab.tsx`, verify the category filter chip appears in `CatalogToolbar`.
   - Click chip and verify list filters down to matching agents.

3. **Category Filtering in Automations Tab**:
   - Create/edit a cron job with a category (e.g. `finances`).
   - Verify `CronJobList.tsx` toolbar filters jobs by category chip.

4. **Dynamic MCP Count Verification**:
   - Navigate to `Capabilities → MCP`.
   - Verify tool count matches total live tools dynamically.
