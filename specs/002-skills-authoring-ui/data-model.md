# Data Model: Skills Authoring UI (002-skills-authoring-ui)

## Entities & Schemas

### Custom Skill Record (`daemon_skills`)

| Column | Type | Constraints | Description |
|---|---|---|---|
| `id` | `text` | Primary Key, `^[a-z0-9-]+$` | Unique URL-safe slug identifier |
| `name` | `text` | Not Null, Min length 1 | Human-readable skill name |
| `description` | `text` | Nullable | Brief explanation of what the skill enables |
| `category` | `text` | Nullable | Grouping axis for catalog filters (default: 'general') |
| `tools` | `text[]` | Not Null, Default `'{}'` | Array of `business-os` daemon tool IDs granted |
| `prompt` | `text` | Not Null, Default `''` | Markdown prompt fragment instructions |
| `is_active` | `boolean` | Not Null, Default `true` | Active status flag (soft disable when false) |
| `created_by` | `text` | Nullable | Email of creator |
| `created_at` | `timestamptz` | Not Null, Default `now()` | Record creation timestamp |
| `updated_at` | `timestamptz` | Not Null, Default `now()` | Record update timestamp |

### UI State Types (`src/features/skills-admin/types.ts`)

```typescript
export interface CustomSkillInput {
  id: string
  name: string
  description?: string
  category?: string
  tools: string[]
  prompt: string
}

export interface SkillMutationResult {
  ok: boolean
  error?: string
  skill?: CustomSkillInput
}
```
