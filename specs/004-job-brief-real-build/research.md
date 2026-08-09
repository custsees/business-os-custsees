# Research: Job Brief → Real Build Handoff (004-job-brief-real-build)

## Decisions & Technical Rationale

### 1. Extending Prompt Text vs. Modifying UI Components
- **Decision**: Extend `buildJobBrief()` in `src/features/autonomy/lib/job-brief.ts` rather than modifying `BuildJobButton.tsx` or introducing a new wizard UI.
- **Rationale**: `useAskAgent()` already handles brief delivery cleanly. Extending prompt text keeps the scope minimal, localized to a single logic file, and avoids breaking existing UI contracts.

### 2. Self-Conditional Instruction Model
- **Decision**: Phrase the added prompt paragraph conditionally ("Before filing tasks, check whether you have the `create_skill` and `create_cron` tools available...").
- **Rationale**: The brief cannot know in advance which agent persona (`operator`, `assistant`, custom agent) will receive the prompt in `/chat`. Self-conditional instructions allow operator agents with tools to build directly while restricted agents fall back cleanly to `create_task`.

### 3. Evidence Linkage (`link_job`)
- **Decision**: Instruct the agent to call `link_job` with kind `skill` or `cron` upon successful build.
- **Rationale**: Reuses the existing `link_job` MCP tool (`daemon/src/agent/tools/autonomy.ts`), connecting newly built skills/crons directly to autonomy job progress on `/autonomia`.
