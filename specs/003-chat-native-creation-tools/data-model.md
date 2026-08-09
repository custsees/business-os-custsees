# Data Model & Tool Schemas: Chat-Native Creation Tools (003-chat-native-creation-tools)

## MCP Tool Definitions

### `create_skill` Tool Schema

```typescript
{
  id: z.string().min(1).regex(/^[a-z0-9-]+$/),
  name: z.string().min(1),
  description: z.string().optional(),
  category: z.string().optional(),
  tools: z.array(z.string()).default([]),
  prompt: z.string().min(1).describe('Markdown prompt fragment guidance for agent persona')
}
```

### `create_cron` Tool Schema

```typescript
{
  id: z.string().min(1).regex(/^[a-z0-9-]+$/),
  label: z.string().optional(),
  schedule: z.string().min(1).describe('Standard 5-field cron expression'),
  prompt: z.string().min(1),
  agentId: z.string().optional().describe('Target agent ID (omitted = default agent)'),
  telegram: z.boolean().optional().describe('true = broadcast execution result to default Telegram allowlist'),
  silent: z.boolean().optional()
}
```

---

## App Action Payload (`/api/openclaw/action`)

```typescript
export const createSkillActionSchema = baseSchema.extend({
  action: z.literal('create_skill'),
  id: z.string().min(1).regex(/^[a-z0-9-]+$/),
  name: z.string().min(1),
  description: z.string().optional(),
  category: z.string().optional(),
  tools: z.array(z.string()).default([]),
  prompt: z.string().min(1),
})
```
