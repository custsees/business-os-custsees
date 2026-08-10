# Data Model & Contracts: Topic Organization & Picker UX (005-topic-organization-picker-ux)

## 1. Static Tool Category Schema (`daemon/src/agent/tools/index.ts`)

```typescript
export interface ToolCategory {
  id: string
  label: string
  tools: string[]
}

export const TOOL_CATEGORIES: ToolCategory[] = [
  { id: 'tasks', label: 'Tareas y proyectos', tools: ['create_task', 'update_task', 'query_tasks', 'create_project', 'query_projects', 'update_project'] },
  { id: 'calendar', label: 'Calendario', tools: ['query_events', 'create_event'] },
  { id: 'finance', label: 'Finanzas', tools: ['add_movement', 'query_finances', 'add_snapshot', 'add_recurring', 'list_finance_documents', 'read_finance_document', 'fetch_finance_document', 'update_finance_document', 'import_movements', 'release_stale_finance_documents', 'query_finance_signals', 'create_finance_account'] },
  { id: 'notify', label: 'Notificaciones', tools: ['notify_owner'] },
  { id: 'local-events', label: 'Eventos locales', tools: ['query_local_event_sources', 'store_local_events'] },
  { id: 'memory', label: 'Memoria y búsqueda', tools: ['search_history', 'store_memory'] },
  { id: 'autonomy', label: 'Autonomía', tools: ['query_jobs', 'update_job_status', 'link_job', 'query_blueprints'] },
  { id: 'fleet-admin', label: 'Administración de flota', tools: ['create_skill', 'create_cron'] },
]
```

---

## 2. Supabase Migration (`supabase/migrations/20260809000000_agent_fleet_category.sql`)

```sql
ALTER TABLE public.agent_fleet_config
  ADD COLUMN IF NOT EXISTS category text;
```

---

## 3. API Contract Extensions

### `GET /agents/config` Response Extension

```json
{
  "agents": [...],
  "capabilities": {
    "tools": ["create_task", "update_task", ...],
    "toolCategories": [
      { "id": "tasks", "label": "Tareas y proyectos", "tools": ["create_task", ...] },
      ...
    ],
    "skills": [...]
  }
}
```

---

## 4. Frontend Data Types

### `src/features/agents-admin/hooks/useAgentFleet.ts`

```typescript
export interface AgentDetail {
  id: string
  name: string
  description: string | null
  persona: string | null
  model: string | null
  effort: string | null
  category: string | null
  is_default: boolean
  is_active: boolean
  tools: string[] | null
  skills: string[] | null
  can_delegate_to: string[] | null
  visible_to_roles: string[] | null
  mode: string | null
}
```
