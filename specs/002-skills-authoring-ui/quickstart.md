# Quickstart: Skills Authoring UI (002-skills-authoring-ui)

## Verification Scenarios

### Automated Verification
```bash
# 1. Typecheck validation
npm run typecheck

# 2. i18n linting validation
npm run i18n:lint

# 3. Unit test execution
npm run test

# 4. Production build check
npm run build
```

### End-to-End Verification Flow

1. **Custom Skill Creation**:
   - Open browser as `owner`/`admin` user to `/capabilities?tab=skills`.
   - Click "+ New Skill".
   - Fill ID (`test-skill`), Name (`Test Skill`), Category (`testing`), Tools (`query_tasks`), and Prompt (`Test guidance`).
   - Submit form and verify the card immediately renders in the catalog with `source: 'custom'`.

2. **Equipping on Agent**:
   - Navigate to `/capabilities?tab=agents` and edit an agent (e.g. `operator`).
   - Equip `test-skill`, save agent, and verify automatic daemon reload occurs without process restart.

3. **Editing & Disabling**:
   - Edit `test-skill` prompt in `Capabilities → Skills`.
   - Verify prompt updates take effect on agent system prompt assembly.
   - Attempt disabling `test-skill` and verify warning dialog displays active agent usage counts.

4. **Role Permission Boundary**:
   - Log in as a `member` role user and navigate to `/capabilities?tab=skills`.
   - Verify create/edit/disable buttons are completely hidden.
   - Send direct `POST /api/settings/skills` request and verify HTTP `403` response.
