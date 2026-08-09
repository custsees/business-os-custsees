# Data Model: Skills Supabase Backbone

**Feature**: `001-skills-supabase-backbone`  
**Date**: 2026-08-09  

## Database Schema: `public.daemon_skills`

### Entity Definition

```sql
create table if not exists public.daemon_skills (
  id           text primary key,            -- Bare slug identifier (e.g. 'finance-analyst')
  name         text not null,               -- Human readable display name
  description  text,                        -- Purpose & usage description
  category     text,                        -- Skill category/grouping
  tools        text[] not null default '{}',-- Allowed tool names array
  prompt       text not null default '',    -- Prompt instructions fragment (SKILL.md content)
  is_active    boolean not null default true,-- Enable/disable toggle
  created_by   text,                        -- Provenance ('ui' | 'chat:<agentId>')
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

-- Updated-at trigger
drop trigger if exists set_updated_at on public.daemon_skills;
create trigger set_updated_at before update on public.daemon_skills
  for each row execute function public.set_updated_at();

-- Security
alter table public.daemon_skills enable row level security;
-- Service-role access only; zero client RLS policies
```

### Entity Fields

| Field Name | Type | Constraints | Description |
|---|---|---|---|
| `id` | `text` | Primary Key | Unique text slug matching skill directory or custom identifier |
| `name` | `text` | `NOT NULL` | Display name of the skill |
| `description` | `text` | Nullable | Short summary of skill capabilities |
| `category` | `text` | Nullable | Functional domain or grouping |
| `tools` | `text[]` | `NOT NULL`, Default `{}` | Array of allowed tool identifier strings |
| `prompt` | `text` | `NOT NULL`, Default `''` | Markdown prompt instructions injected into agent persona |
| `is_active` | `boolean` | `NOT NULL`, Default `true` | Activation flag; inactive skills are excluded from API payloads |
| `created_by` | `text` | Nullable | Free text tracking creation source |
| `created_at` | `timestamptz` | `NOT NULL`, Default `now()` | Record creation timestamp |
| `updated_at` | `timestamptz` | `NOT NULL`, Default `now()` | Record update timestamp |

---

## Daemon Runtime Data Structures

### Remote Skill Zod Schema (`remoteSkillSchema`)

```ts
export const remoteSkillSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  description: z.string().optional(),
  category: z.string().optional(),
  tools: z.array(z.string()).default([]),
  prompt: z.string().default(''),
})

export type RemoteSkill = z.infer<typeof remoteSkillSchema>
```

### Skill Map Type

```ts
export type RemoteSkillsMap = Map<string, Skill>
```

---

## State & Data Flow

```mermaid
sequenceDiagram
    participant AppDB as Supabase (daemon_skills)
    participant AppAPI as Next.js API (/api/openclaw/skills-config)
    participant Cache as Local Cache (skills-cache.json)
    participant Daemon as Daemon Registry

    Daemon->>AppAPI: GET /api/openclaw/skills-config (Bearer token)
    alt API Available (200 OK)
        AppAPI->>AppDB: SELECT * FROM daemon_skills WHERE is_active = true
        AppDB-->>AppAPI: Return active skills rows
        AppAPI-->>Daemon: { status: 'ok', skills: [...] }
        Daemon->>Cache: writeCachedSkills(skills)
        Daemon->>Daemon: Index skills into remoteSkills Map
    else API Unreachable / Offline
        AppAPI-->>Daemon: Connection Error / 5xx
        Daemon->>Cache: readCachedSkills()
        Cache-->>Daemon: Cached skills array
        Daemon->>Daemon: Index cached skills into remoteSkills Map
    end
    Daemon->>Daemon: resolveSkills(skillsDir, agentSkills, remoteSkills)
```
