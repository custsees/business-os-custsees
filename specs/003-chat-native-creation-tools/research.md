# Research: Chat-Native Creation Tools (003-chat-native-creation-tools)

## Decisions & Technical Rationale

### 1. Dynamic Import Pattern to Prevent Circular Dependencies
- **Decision**: Inside `daemon/src/agent/tools/skills-admin.ts` and `cron-admin.ts`, perform dynamic imports of `registry.js` and `scheduler.js` inside the tool handler functions (`const { registry } = await import('../registry.js')`, `const { scheduler } = await import('../../scheduler/scheduler.js')`).
- **Rationale**: `tools/index.ts` is statically imported by `registry.ts`. Performing static top-level imports of `registry.ts` or `scheduler.ts` inside tool files creates circular module dependency cycles. The dynamic import inside the handler function resolves this cleanly (established pattern in `daemon/src/agent/tools/delegate.ts`).

### 2. Immediate In-Process Scheduling vs. External Reload
- **Decision**:
  - `create_skill`: Calls app action `/api/openclaw/action`, then executes `await registry.reload()` directly in-process.
  - `create_cron`: Calls `scheduler.create(...)` directly in-process, which immediately schedules the job without any HTTP reload signal needed.
- **Rationale**: `create_cron` operates natively inside the daemon process where the scheduler lives. `create_skill` persists to Supabase first, then re-syncs the in-process registry.

### 3. Simplified Telegram Delivery Surface for LLM
- **Decision**: `create_cron` tool schema exposes `telegram: z.boolean().optional()`. When `true`, it broadcasts to the default configured Telegram allowlist.
- **Rationale**: A full `TelegramTarget` object (chat/topic ID) is complex for LLMs to construct accurately without user intervention. Complex topic routing remains an explicit UI choice in the `NewCronJobModal` / detail view.

### 4. UI Modal Enhancements in `NewCronJobModal.tsx`
- **Decision**: Add agent selection dropdown populated from `capabilities.agentIds` and a Telegram broadcast toggle.
- **Rationale**: Closes the UI feature parity gap so humans and LLM tools have consistent creation capabilities.
