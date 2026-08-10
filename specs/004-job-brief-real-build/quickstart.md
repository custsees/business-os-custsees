# Quickstart: Job Brief → Real Build Handoff (004-job-brief-real-build)

## Verification Scenarios

### Automated Verification
```bash
# 1. Run unit tests focusing on job-brief.test.ts
npm run test -- src/features/autonomy/lib/job-brief.test.ts

# 2. App typecheck, i18n lint, and production build
npm run typecheck
npm run i18n:lint
npm run build
```

### Manual Integration Verification

1. **Brief Content Assertion**:
   - Open `/autonomia` and click "Build this job" on any job card.
   - Verify composer draft contains self-conditional instructions referencing `create_skill`, `create_cron`, and `link_job`.
   - Toggle language to English (`en`) and verify localized English copy.

2. **Operator Agent Build Flow**:
   - Send brief in `/chat` to `operator`.
   - Verify agent attempts `create_skill`/`create_cron` creation and calls `link_job`.

3. **Restricted Agent Fallback Flow**:
   - Send brief in `/chat` to `assistant`.
   - Verify agent falls back to `create_task` without throwing errors.
