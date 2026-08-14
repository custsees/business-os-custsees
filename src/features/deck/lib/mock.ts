import type {
  DeckActivityDay,
  DeckAgentInfo,
  DeckCronInfo,
  DeckCustomActionInfo,
  DeckInventory,
  DeckMcpConnectionInfo,
  DeckOverview,
  DeckSessionInfo,
  DeckSkillInfo,
  DeckToolUsage,
} from '../types'
import { computeStreak } from './stats'

/**
 * Datos de demostración del Command Deck (?mock=1) — para revisar el diseño
 * con todos los widgets poblados aunque la instalación sea nueva o el daemon
 * esté apagado. Determinista (semilla fija): cada recarga muestra lo mismo.
 * Nunca se sirve sin sesión owner/admin; el payload se marca `mock: true`.
 */

function mulberry32(seed: number): () => number {
  let a = seed
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const DAY_MS = 86_400_000

function isoDaysAgo(days: number, hour = 12): string {
  const d = new Date(Date.now() - days * DAY_MS)
  d.setHours(hour, 15, 0, 0)
  return d.toISOString()
}

function dateKey(daysAgo: number): string {
  return new Date(Date.now() - daysAgo * DAY_MS).toISOString().slice(0, 10)
}

const MOCK_AGENTS: Array<Pick<DeckAgentInfo, 'id' | 'name' | 'model' | 'effort' | 'isDefault' | 'skills' | 'canDelegateTo'>> = [
  { id: 'operator', name: 'Operator', model: 'claude-opus-5', effort: 'high', isDefault: true, skills: [], canDelegateTo: ['finance-analyst', 'events-scout', 'content-writer'] },
  { id: 'finance-analyst', name: 'Finance Analyst', model: 'claude-opus-5', effort: 'high', isDefault: false, skills: ['finance-analyst'], canDelegateTo: [] },
  { id: 'events-scout', name: 'Events Scout', model: 'claude-sonnet-5', effort: 'medium', isDefault: false, skills: ['local-events-scout'], canDelegateTo: [] },
  { id: 'content-writer', name: 'Content Writer', model: 'claude-sonnet-5', effort: 'medium', isDefault: false, skills: ['social-poster'], canDelegateTo: [] },
  { id: 'ops-sentinel', name: 'Ops Sentinel', model: 'claude-haiku-4-5-20251001', effort: 'low', isDefault: false, skills: ['weekly-review', 'inbox-triage'], canDelegateTo: ['operator'] },
]

const MOCK_SKILLS: Array<{ name: string; description: string; category: string; tools: string[]; source: 'shipped' | 'custom' }> = [
  { name: 'finance-analyst', description: 'Análisis financiero: burn, runway, categorización de movimientos.', category: 'finance', tools: ['query_finanzas', 'add_movement'], source: 'shipped' },
  { name: 'local-events-scout', description: 'Rastreo diario de eventos familiares cercanos.', category: 'family', tools: ['query_local_event_sources', 'store_local_events', 'WebFetch'], source: 'shipped' },
  { name: 'deal-hunter', description: 'Caza de ofertas y seguimiento de precios.', category: 'growth', tools: ['WebFetch', 'WebSearch', 'create_task'], source: 'custom' },
  { name: 'social-poster', description: 'Borradores de posts y calendario editorial.', category: 'growth', tools: ['create_task', 'query_tasks'], source: 'custom' },
  { name: 'weekly-review', description: 'Revisión semanal: tablero, finanzas y calendario en un resumen.', category: 'ops', tools: ['query_tasks', 'query_finanzas', 'query_events'], source: 'custom' },
  { name: 'inbox-triage', description: 'Triage de pendientes hacia el tablero.', category: 'ops', tools: ['create_task', 'update_task'], source: 'custom' },
]

const MOCK_CRONS: Array<Pick<DeckCronInfo, 'id' | 'label' | 'schedule' | 'agentId'>> = [
  { id: 'daily-briefing', label: 'Briefing diario', schedule: '0 7 * * *', agentId: 'operator' },
  { id: 'local-events-daily', label: 'Eventos locales', schedule: '0 6 * * *', agentId: 'events-scout' },
  { id: 'finance-weekly', label: 'Cierre financiero semanal', schedule: '0 8 * * 1', agentId: 'finance-analyst' },
  { id: 'content-calendar', label: 'Calendario editorial', schedule: '0 9 * * 2,4', agentId: 'content-writer' },
  { id: 'weekly-review', label: 'Revisión semanal', schedule: '0 17 * * 5', agentId: 'ops-sentinel' },
  { id: 'mirror-refresh', label: 'Refresh del espejo', schedule: '*/30 * * * *', agentId: 'operator' },
]

export function buildMockOverview(): DeckOverview {
  const rand = mulberry32(20260725)
  const days = 90

  // Actividad: ritmo entre semana con picos, fines de semana suaves, huecos reales.
  const activity: DeckActivityDay[] = []
  for (let ago = days - 1; ago >= 0; ago--) {
    const date = dateKey(ago)
    const weekday = new Date(date).getUTCDay()
    const weekend = weekday === 0 || weekday === 6
    const skipped = rand() < (weekend ? 0.45 : 0.08)
    activity.push({
      date,
      conversations: skipped ? 0 : Math.floor(rand() * (weekend ? 4 : 11)) + 1,
      cronRuns: Math.floor(rand() * 3) + 3,
      tasksCompleted: skipped ? 0 : Math.floor(rand() * (weekend ? 3 : 7)),
    })
  }

  const toolPool = [
    'mcp__business-os__query_tasks', 'mcp__business-os__create_task', 'mcp__business-os__query_finanzas',
    'mcp__business-os__query_events', 'mcp__business-os__create_event', 'mcp__business-os__add_movement',
    'mcp__business-os__query_local_event_sources', 'mcp__business-os__store_local_events',
    'mcp__business-os__send_notification', 'WebFetch', 'WebSearch', 'Read',
  ]
  const toolUsage: DeckToolUsage[] = toolPool.map((tool, i) => {
    const count = Math.floor(rand() * 140) + 20 - i * 6
    const byAgent: Record<string, number> = {}
    let remaining = count
    for (const agent of MOCK_AGENTS) {
      const share = Math.floor(remaining * rand() * 0.7)
      if (share > 0) byAgent[agent.id] = share
      remaining -= share
    }
    if (remaining > 0) byAgent.operator = (byAgent.operator ?? 0) + remaining
    return { tool, count: Math.max(count, 5), lastUsedAt: isoDaysAgo(Math.floor(rand() * 6)), byAgent }
  }).sort((a, b) => b.count - a.count)

  const sessions: DeckSessionInfo[] = []
  const prompts = [
    'Prepara el briefing del lunes con foco en finanzas',
    '¿Cómo cerramos el mes? Dame burn y runway',
    'Agrega los eventos del festival al calendario',
    'Crea un proyecto para la remodelación y sus tareas',
    'Resume las conversaciones de esta semana',
    'Publica el post del jueves y agenda el siguiente',
    '¿Qué pendientes tengo vencidos?',
    'Organiza el tablero: cierra lo terminado',
  ]
  for (let i = 0; i < 42; i++) {
    const agent = MOCK_AGENTS[Math.floor(rand() * MOCK_AGENTS.length)]
    const ago = Math.floor(rand() * days * 0.9)
    sessions.push({
      chatKey: i < 30 ? `mock-chat-${i}` : null,
      sdkSessionId: `mock-sdk-${i}`,
      agentId: agent.id,
      turns: Math.floor(rand() * 18) + 1,
      toolCalls: Math.floor(rand() * 30),
      firstPrompt: prompts[i % prompts.length],
      summary: prompts[i % prompts.length],
      firstAt: isoDaysAgo(ago, 9),
      lastAt: isoDaysAgo(ago, 18),
      resumable: i < 30,
    })
  }
  sessions.sort((a, b) => (b.lastAt ?? '').localeCompare(a.lastAt ?? ''))

  const agents: DeckAgentInfo[] = MOCK_AGENTS.map((a) => ({
    ...a,
    description: undefined,
    personaExcerpt: `Eres ${a.name}, parte de la flota de esta instalación. Operas con foco, reportas con claridad y nunca inventas datos. (Persona de demostración.)`,
    tools: toolPool.filter(() => rand() > 0.3),
    sessions: sessions.filter((s) => s.agentId === a.id).length,
    lastActiveAt: isoDaysAgo(Math.floor(rand() * 5)),
  }))

  const skills: DeckSkillInfo[] = MOCK_SKILLS.map((s, i) => ({
    ...s,
    prompt: `# ${s.name}\n\n${s.description}\n\n- Cuándo usarlo: cuando la conversación toca ${s.category}.\n- Cómo: usa las tools otorgadas y reporta en el idioma del humano.\n\n(Guía de demostración.)`,
    usedByAgents: MOCK_AGENTS.filter((a) => a.skills.includes(s.name)).map((a) => a.id),
    invocations: Math.floor(rand() * 90) + 10 - i * 4,
    lastInvokedAt: isoDaysAgo(Math.floor(rand() * 7)),
  })).sort((a, b) => b.invocations - a.invocations)

  const customActions: DeckCustomActionInfo[] = [
    {
      id: 'send-client-update', name: 'Send client update', description: 'Delivers an approved client update.', provider: 'Slack',
      state: 'active', isActive: true, directAgentIds: ['operator'], usedBySkills: ['social-poster'],
      originJobId: null, generatedSkillId: 'social-poster', generatedCronId: null, invocations: 24,
      lastUsedAt: isoDaysAgo(1), lastUseOk: true,
    },
    {
      id: 'weekly-summary', name: 'Weekly summary', description: 'Shares the weekly operating summary.', provider: 'Email',
      state: 'revoked', isActive: false, directAgentIds: [], usedBySkills: [],
      originJobId: 'weekly-review', generatedSkillId: null, generatedCronId: 'weekly-review', invocations: 3,
      lastUsedAt: isoDaysAgo(18), lastUseOk: false,
    },
  ]

  const crons: DeckCronInfo[] = MOCK_CRONS.map((c, i) => {
    const lastResult = i === 3
      ? 'Error: el borrador excede el límite de la plataforma; se requiere revisión manual.\n\nDetalle: el post programado del jueves supera los 3000 caracteres permitidos. Sugerencia: dividirlo en un hilo de 2 partes.'
      : `Completado sin novedades — resumen entregado a Telegram.\n\n1. Revisión de fuentes: OK\n2. Elementos nuevos: ${Math.floor(rand() * 5)}\n3. Notificaciones enviadas: 1\n\n(Resultado de demostración.)`
    return {
      ...c,
      status: i === 5 ? 'paused' as const : 'active' as const,
      prompt: `Ejecuta "${c.label}" siguiendo el flujo documentado: revisa las fuentes, arma el resumen y entrégalo por Telegram. No inventes datos.`,
      nextRun: isoDaysAgo(-1, 6 + i),
      lastRun: isoDaysAgo(i === 4 ? 3 : 0, 6 + i),
      lastStatus: i === 3 ? 'error' as const : 'ok' as const,
      lastResultPreview: lastResult.slice(0, 280),
      lastResult,
    }
  })

  // Mirror, not a source of truth — a demo fixture for the map, matching
  // this file's own header comment. Two agents on 'dapta' with different
  // effectiveToolCountByAgentId is the deliberate point: it's the one
  // scenario per-connection-level tool grants (undefined ⇒ all vs. a real
  // narrowing) can show that a connection-only view never could
  // (agent-mcp-equipment PRP 05).
  const mcpConnections: DeckMcpConnectionInfo[] = [
    {
      id: 'dapta', provider: 'dapta', displayName: 'Dapta', state: 'active', packIds: ['guidance', 'voice-overview'],
      allowedTools: [
        { qualifiedName: 'mcp__dapta__list_agents', bareName: 'list_agents', policy: 'safe_read', invocations: 12, lastUsedAt: isoDaysAgo(1) },
        { qualifiedName: 'mcp__dapta__get_guidance', bareName: 'get_guidance', policy: 'safe_read', invocations: 4, lastUsedAt: isoDaysAgo(2) },
        { qualifiedName: 'mcp__dapta__create_voice_agent', bareName: 'create_voice_agent', policy: 'direct_effect', invocations: 0, lastUsedAt: null },
      ],
      directAgentIds: ['operator', 'finance-analyst'],
      usedBySkills: [],
      effectiveToolCountByAgentId: { operator: 3, 'finance-analyst': 1 },
    },
    {
      id: 'gmail', provider: 'composio', displayName: 'Gmail', state: 'active', packIds: [],
      allowedTools: [
        { qualifiedName: 'mcp__gmail__GMAIL_LIST_DRAFTS', bareName: 'GMAIL_LIST_DRAFTS', policy: 'safe_read', invocations: 6, lastUsedAt: isoDaysAgo(0) },
        { qualifiedName: 'mcp__gmail__GMAIL_SEND_EMAIL', bareName: 'GMAIL_SEND_EMAIL', policy: 'direct_effect', invocations: 2, lastUsedAt: isoDaysAgo(3) },
      ],
      directAgentIds: ['content-writer'],
      usedBySkills: ['social-poster'],
      effectiveToolCountByAgentId: { 'content-writer': 2 },
    },
    // A connection nobody holds — dimmed, not absent, same treatment the
    // real projection gives it.
    {
      id: 'notion', provider: 'composio', displayName: 'Notion', state: 'active', packIds: [],
      allowedTools: [{ qualifiedName: 'mcp__notion__NOTION_SEARCH', bareName: 'NOTION_SEARCH', policy: 'safe_read', invocations: 0, lastUsedAt: null }],
      directAgentIds: [],
      usedBySkills: [],
      effectiveToolCountByAgentId: {},
    },
  ]

  const inventory: DeckInventory = {
    scannedAt: new Date().toISOString(),
    transcriptsAvailable: true,
    skills,
    agents,
    crons,
    sessions,
    toolUsage,
    customActions,
    mcpConnections,
  }

  const todayKey = dateKey(0)
  return {
    generatedAt: new Date().toISOString(),
    daemonOffline: false,
    inventory,
    activity,
    streak: computeStreak(activity, todayKey),
    sourceUsage: [
      { source: 'business-os', count: 214 },
      { source: 'cron', count: 388 },
      { source: 'telegram', count: 57 },
    ],
    mock: true,
  }
}

/** Proyectos + tareas de demostración para el modo Proyectos del Mapa. */
export function buildMockMapData(): {
  projects: Array<{ id: string; name: string; color: string; status: string }>
  tasks: Array<{ id: string; title: string; status: string; project_id: string | null }>
} {
  const rand = mulberry32(20260726)
  const projects = [
    { id: 'p1', name: 'Remodelación casa', color: '#f59e0b', status: 'active' },
    { id: 'p2', name: 'Lanzamiento tienda', color: '#38bdf8', status: 'active' },
    { id: 'p3', name: 'Finanzas Q3', color: '#10b981', status: 'active' },
    { id: 'p4', name: 'Verano familia', color: '#f472b6', status: 'active' },
  ]
  const titles = ['Cotizar materiales', 'Llamar proveedor', 'Preparar fotos', 'Revisar presupuesto', 'Agendar visita', 'Publicar anuncio', 'Pagar servicios', 'Plan de fin de semana', 'Comprar boletos', 'Documentar acuerdo']
  const tasks = Array.from({ length: 26 }, (_, i) => ({
    id: `t${i}`,
    title: `${titles[i % titles.length]} ${i + 1}`,
    status: rand() < 0.35 ? 'done' : 'todo',
    project_id: rand() < 0.85 ? projects[Math.floor(rand() * projects.length)].id : null,
  }))
  return { projects, tasks }
}
