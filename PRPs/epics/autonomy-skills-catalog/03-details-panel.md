# PRP 03 — Details Panel

> **Status: ✅ COMPLETED**

## Goal
Implement a detail view for individual skills, showing extended descriptions, prerequisites, and cross-referencing which catalog jobs rely on this skill.

## Requirements
1. **Skill Detail UI**:
   - Implement an interactive drawer or expanded inline panel (`SkillDrawer.tsx`) when a user clicks a `SkillCard`.
2. **Reverse Job Lookup**:
   - Read from `catalog.json` (or `getJobs()`) to find all jobs where `job.skills` includes this skill's ID.
   - Render a list of "Unlocks Jobs:" linking back to those job cards (or providing context of where this skill fits in the organization).
3. **Prerequisites & Requirements**:
   - Explicitly format the `requires` field from the canonical JSON (e.g., "API keys", "External SaaS") as tags or warnings in the detail panel.

## Deliverables
- `src/features/autonomy/components/skills/SkillDrawer.tsx`
- Reverse lookup logic in `src/features/autonomy/data/index.ts` to get jobs by skill.
