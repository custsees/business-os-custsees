import { SupabaseClient } from '@supabase/supabase-js'

export interface AgentFleetRow {
  id: string
  name: string
  description: string | null
  persona: string
  model: string | null
  effort: string | null
  category: string | null
  is_default: boolean
  is_active: boolean
  tools: string[] | null
  skills: string[] | null
  can_delegate_to: string[]
  visible_to_roles: string[]
  avatar: string | null
  color: string | null
  mode: 'business' | 'family' | null
  blueprint_ids: string[] | null
  custom_action_ids: string[] | null
  mcp_connection_ids: string[] | null
  /** agent-mcp-equipment PRP 01: connection slug -> granted tool names. Absent/null slug or column ⇒ every tool the connection has enabled. */
  mcp_tool_grants: Record<string, string[]> | null
}

export const DEFAULT_SEED_AGENTS: AgentFleetRow[] = [
  {
    id: 'operator',
    name: 'Operator',
    description: 'Agente principal y coordinador del negocio — procesa instrucciones y delega tareas a agentes especializados.',
    persona: 'Eres el Operator, el agente principal del sistema. Coordinas las operaciones generales del negocio, procesas las solicitudes del usuario y delegas tareas a otros agentes cuando corresponde.',
    model: null,
    effort: 'high',
    category: 'operaciones',
    is_default: true,
    is_active: true,
    tools: null,
    skills: null,
    can_delegate_to: ['assistant', 'finance', 'events-scout', 'dev-lead', 'code-agent', 'qa-agent'],
    visible_to_roles: ['owner', 'admin', 'member'],
    avatar: null,
    color: null,
    mode: null,
    blueprint_ids: null,
    custom_action_ids: null,
    mcp_connection_ids: null,
    mcp_tool_grants: null,
  },
  {
    id: 'assistant',
    name: 'Asistente General',
    description: 'Ayuda con redacción, organización de tareas y soporte general.',
    persona: 'Eres el Asistente General. Tu función es ayudar con la organización del trabajo, redacción de documentos y respuestas rápidas.',
    model: null,
    effort: 'medium',
    category: 'operaciones',
    is_default: false,
    is_active: true,
    tools: null,
    skills: null,
    can_delegate_to: [],
    visible_to_roles: ['owner', 'admin', 'member'],
    avatar: null,
    color: null,
    mode: null,
    blueprint_ids: null,
    custom_action_ids: null,
    mcp_connection_ids: null,
    mcp_tool_grants: null,
  },
  {
    id: 'finance',
    name: 'Analista Financiero',
    description: 'Monitorea movimientos, procesa documentos de finanzas y genera reportes.',
    persona: 'Eres el Analista Financiero. Tu función es registrar y consultar movimientos financieros, conciliar estados de cuenta y analizar la salud financiera del negocio u hogar.',
    model: null,
    effort: 'high',
    category: 'finanzas',
    is_default: false,
    is_active: true,
    tools: ['add_movement', 'query_finances', 'add_snapshot', 'add_recurring', 'list_finance_documents', 'read_finance_document', 'fetch_finance_document', 'update_finance_document', 'import_movements', 'release_stale_finance_documents', 'query_finance_signals', 'create_finance_account'],
    skills: ['statement-ingestion', 'family-budget-analyst'],
    can_delegate_to: [],
    visible_to_roles: ['owner', 'admin'],
    avatar: null,
    color: null,
    mode: null,
    blueprint_ids: null,
    custom_action_ids: null,
    mcp_connection_ids: null,
    mcp_tool_grants: null,
  },
  {
    id: 'events-scout',
    name: 'Buscador de Eventos Locales',
    description: 'Explora y recopila eventos locales relevantes para la familia.',
    persona: 'Eres el Buscador de Eventos Locales. Consultas fuentes de eventos cercanos y los guardas en el sistema.',
    model: null,
    effort: 'medium',
    category: 'eventos',
    is_default: false,
    is_active: true,
    tools: ['query_local_event_sources', 'store_local_events'],
    skills: ['local-events-finder'],
    can_delegate_to: [],
    visible_to_roles: ['owner', 'admin'],
    avatar: null,
    color: null,
    mode: 'family',
    blueprint_ids: null,
    custom_action_ids: null,
    mcp_connection_ids: null,
    mcp_tool_grants: null,
  },
  {
    id: 'dev-lead',
    name: 'Alex (Líder Técnico)',
    description: 'Arquitecto de software del negocio — diseña, documenta decisiones y delega la construcción.',
    persona: 'Eres Alex, el líder técnico y arquitecto de Desarrollo de Software. Tu trabajo es traducir requisitos de negocio en especificaciones claras — ADRs, esquemas, contratos de API — antes de que nadie escriba código.',
    model: null,
    effort: 'high',
    category: 'desarrollo',
    is_default: false,
    is_active: true,
    tools: ['create_task', 'update_task', 'query_tasks', 'create_project', 'query_projects', 'update_project', 'query_jobs', 'update_job_status', 'link_job', 'query_blueprints', 'search_history', 'store_memory', 'WebSearch', 'WebFetch', 'Read'],
    skills: null,
    can_delegate_to: ['code-agent', 'qa-agent'],
    visible_to_roles: ['owner', 'admin'],
    avatar: null,
    color: null,
    mode: 'business',
    blueprint_ids: ['schema-architect', 'code-reviewer', 'ci-cd-architect'],
    custom_action_ids: null,
    mcp_connection_ids: null,
    mcp_tool_grants: null,
  },
  {
    id: 'code-agent',
    name: 'Dev (Constructor)',
    description: 'Convierte especificaciones ya aprobadas en tareas de implementación concretas y con seguimiento.',
    persona: 'Eres Dev, el agente constructor de Desarrollo de Software. Tomas las especificaciones que Alex ya aprobó y las conviertes en tareas de implementación concretas.',
    model: null,
    effort: 'high',
    category: 'desarrollo',
    is_default: false,
    is_active: true,
    tools: ['create_task', 'update_task', 'query_tasks', 'query_jobs', 'query_blueprints', 'search_history', 'store_memory', 'Read'],
    skills: null,
    can_delegate_to: [],
    visible_to_roles: ['owner', 'admin'],
    avatar: null,
    color: null,
    mode: 'business',
    blueprint_ids: ['feature-builder', 'ui-component-engineer', 'db-migrator', 'api-contract-builder', 'repo-scaffolder'],
    custom_action_ids: null,
    mcp_connection_ids: null,
    mcp_tool_grants: null,
  },
  {
    id: 'qa-agent',
    name: 'Sentinel (QA)',
    description: 'Vigila calidad, seguridad y salud del sistema — y avisa antes de que se convierta en un problema real.',
    persona: 'Eres Sentinel, el agente de calidad de Desarrollo de Software. Tu trabajo es mantener visibilidad sobre el estado del sistema.',
    model: null,
    effort: 'medium',
    category: 'desarrollo',
    is_default: false,
    is_active: true,
    tools: ['create_task', 'update_task', 'query_tasks', 'query_jobs', 'query_blueprints', 'notify_owner', 'search_history', 'store_memory', 'Read'],
    skills: null,
    can_delegate_to: [],
    visible_to_roles: ['owner', 'admin'],
    avatar: null,
    color: null,
    mode: 'business',
    blueprint_ids: ['test-automator', 'vulnerability-scanner', 'runtime-sentinel', 'deployment-manager'],
    custom_action_ids: null,
    mcp_connection_ids: null,
    mcp_tool_grants: null,
  },
]

export async function ensureDefaultFleetSeeded(supabase: SupabaseClient): Promise<AgentFleetRow[]> {
  const { data: existing } = await supabase
    .from('agent_fleet_config')
    .select('id, name, description, persona, model, effort, category, is_default, is_active, tools, skills, can_delegate_to, visible_to_roles, avatar, color, mode, blueprint_ids, custom_action_ids, mcp_connection_ids, mcp_tool_grants')
    .order('created_at', { ascending: true })

  if (existing && existing.length > 0) {
    return existing as AgentFleetRow[]
  }

  // Seed default agents on empty table
  const { error } = await supabase.from('agent_fleet_config').upsert(DEFAULT_SEED_AGENTS, { onConflict: 'id' })
  if (error) {
    console.warn('[agent-fleet-seed] failed to seed default agents into Supabase:', error.message)
    return DEFAULT_SEED_AGENTS
  }

  const { data: fresh } = await supabase
    .from('agent_fleet_config')
    .select('id, name, description, persona, model, effort, category, is_default, is_active, tools, skills, can_delegate_to, visible_to_roles, avatar, color, mode, blueprint_ids, custom_action_ids, mcp_connection_ids, mcp_tool_grants')
    .order('created_at', { ascending: true })

  return (fresh ?? DEFAULT_SEED_AGENTS) as AgentFleetRow[]
}
