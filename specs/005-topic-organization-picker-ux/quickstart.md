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
   - Verify “What this agent can do (skills)” appears before any direct
     capability choice and explains that Skills include required capabilities.
   - Verify the new agent does not start with broad standard access.
   - Open “Advanced: extra system capabilities”; verify direct capabilities
     are described as additive, grouped into category sections, and searchable.
   - Enable broad standard access only deliberately; verify its warning says it
     does not grant Connected Actions.
   - Save/open an agent and verify its detail view separately shows Skills,
     direct system access, and effective combined access.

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
