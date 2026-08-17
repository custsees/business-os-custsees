import type { DeckGraphLink, DeckGraphNode } from '../components/map/ForceGraph'
import type { DeckInventory } from '../types'

/**
 * Constructores puros del Mapa (PRP-04): inventario/board → {nodes, links}.
 * Sin i18n adentro — las etiquetas ya localizadas llegan por parámetro.
 */

export interface GraphModel {
  nodes: DeckGraphNode[]
  links: DeckGraphLink[]
}

/**
 * Read-only map destinations. Configuration remains in Integrations.
 * `connection:<slug>` — only Dapta's card (`DaptaCard.tsx`) reads a
 * `?provider=` deep-link param at all today (its own established contract
 * from `dapta-mcp-integration` PRP 06); no Composio app card
 * (`AppCard.tsx`) does. Passing `?provider=<slug>` for anything but Dapta
 * would be a query param nothing on the page reacts to — this degrades to
 * the plain MCP tab instead, the same "never a broken overlay" rule the
 * Guide's own deep links follow for an unsupported target.
 */
export function mapNodeHref(id: string): string | null {
  if (id.startsWith('agent:')) return '/capabilities?tab=agents'
  if (id.startsWith('skill:')) return `/capabilities?tab=skills&item=${encodeURIComponent(id.slice(6))}`
  if (id.startsWith('action:')) return '/capabilities?tab=integrations'
  if (id.startsWith('connection:')) return id.slice(11) === 'dapta' ? '/capabilities?tab=mcp&provider=dapta' : '/capabilities?tab=mcp'
  if (id.startsWith('project:') || id.startsWith('task:')) return '/board'
  return null
}

const AGENT_COLOR = '#8B5CF6'
const ACTION_COLOR = '#14b8a6'
const CONNECTION_COLOR = '#3B82F6'
const HUB_COLOR = '#64748b'
const TASK_COLOR = '#94a3b8'

/** Colores por categoría de skill — fijos entre temas (patrón TYPE_META del cerebro). */
const CATEGORY_COLORS: Record<string, string> = {
  general: '#64748b',
  finance: '#10b981',
  family: '#f472b6',
  growth: '#38bdf8',
  ops: '#f59e0b',
}
const FALLBACK_COLORS = ['#38bdf8', '#f472b6', '#f59e0b', '#10b981', '#a78bfa', '#fb7185']

export function skillCategoryColor(category: string): string {
  const known = CATEGORY_COLORS[category]
  if (known) return known
  let hash = 0
  for (const ch of category) hash = (hash * 31 + ch.charCodeAt(0)) | 0
  return FALLBACK_COLORS[Math.abs(hash) % FALLBACK_COLORS.length]
}

export interface AgentsGraphLabels {
  sessions: string
  invocations: string
  unassigned: string
  default: string
  actionActive: string
  actionInactive: string
  actionLastUseOk: string
  actionLastUseFailed: string
  actionNotUsed: string
  actionOriginJob: (id: string) => string
  actionGeneratedSkill: (id: string) => string
  actionGeneratedSchedule: (id: string) => string
  /** agent-mcp-equipment PRP 05 */
  connectionGrantedTo: (count: number) => string
  connectionUngranted: string
  connectionWarning: string
  connectionToolCount: (count: number) => string
}

/** Modo Agentes: la flota (delegación dirigida) + sus skills agrupados; huérfanos a un hub "sin asignar". */
export function buildAgentsGraph(inventory: DeckInventory, labels: AgentsGraphLabels): GraphModel {
  const nodes: DeckGraphNode[] = []
  const links: DeckGraphLink[] = []
  const agentIds = new Set(inventory.agents.map((a) => a.id))

  for (const agent of inventory.agents) {
    nodes.push({
      id: `agent:${agent.id}`,
      label: agent.name,
      color: AGENT_COLOR,
      r: 13 + Math.min(Math.sqrt(agent.sessions) * 2.4, 9),
      kind: 'agent',
      ring: agent.isDefault,
      tooltip: [
        agent.model,
        `${labels.sessions}: ${agent.sessions}`,
        ...(agent.isDefault ? [labels.default] : []),
      ],
    })
    for (const target of agent.canDelegateTo) {
      if (agentIds.has(target)) {
        links.push({ source: `agent:${agent.id}`, target: `agent:${target}`, directed: true })
      }
    }
  }

  let hasOrphans = false
  for (const skill of inventory.skills) {
    nodes.push({
      id: `skill:${skill.name}`,
      label: skill.name,
      color: skillCategoryColor(skill.category),
      r: 7 + Math.min(skill.invocations / 8, 6),
      kind: 'skill',
      tooltip: [skill.category, `${labels.invocations}: ${skill.invocations}`],
    })
    const owners = skill.usedByAgents.filter((id) => agentIds.has(id))
    if (owners.length === 0) hasOrphans = true
    for (const owner of owners) {
      links.push({ source: `agent:${owner}`, target: `skill:${skill.name}` })
    }
  }

  // Connected Actions are observable capabilities, never their Connection or
  // request details. Direct grants and Skill ownership remain separate so the
  // map explains why an agent can use an Action without exposing setup data.
  for (const action of inventory.customActions) {
    nodes.push({
      id: `action:${action.id}`,
      label: action.name,
      color: ACTION_COLOR,
      r: 8 + Math.min(action.invocations / 8, 6),
      kind: 'action',
      dimmed: !action.isActive,
      tooltip: [
        action.provider,
        action.isActive ? labels.actionActive : labels.actionInactive,
        `${labels.invocations}: ${action.invocations}`,
        action.lastUseOk === true ? labels.actionLastUseOk : action.lastUseOk === false ? labels.actionLastUseFailed : labels.actionNotUsed,
        ...(action.originJobId ? [labels.actionOriginJob(action.originJobId)] : []),
        ...(action.generatedSkillId ? [labels.actionGeneratedSkill(action.generatedSkillId)] : []),
        ...(action.generatedCronId ? [labels.actionGeneratedSchedule(action.generatedCronId)] : []),
      ],
    })

    const directAgents = action.directAgentIds.filter((id) => agentIds.has(id))
    const skills = action.usedBySkills.filter((name) => inventory.skills.some((skill) => skill.name === name))
    if (directAgents.length === 0 && skills.length === 0) hasOrphans = true
    for (const agentId of directAgents) links.push({ source: `agent:${agentId}`, target: `action:${action.id}` })
    for (const skillName of skills) links.push({ source: `skill:${skillName}`, target: `action:${action.id}` })
  }

  // agent-mcp-equipment PRP 05 — MCP connections finally rendered
  // (DeckInventory.mcpConnections has existed since dapta-mcp-integration
  // PRP 06, but nothing drew it until now). Edge label is the EFFECTIVE
  // (workspace ∩ per-agent-grant) tool count from
  // effectiveToolCountByAgentId, never the raw workspace count — a map that
  // claims an agent has more tools than a narrowed grant actually allows
  // is worse than no map. Deliberately connection-level nodes, not one
  // node per tool: ~100 curated Composio apps × their tools would swamp a
  // graph already carrying agents, skills, and actions — drill-down is the
  // agent's own equipment picker (PRP 03), which already lists tools.
  for (const connection of inventory.mcpConnections ?? []) {
    const grantedAgentIds = connection.directAgentIds.filter((id) => agentIds.has(id))
    nodes.push({
      id: `connection:${connection.id}`,
      label: connection.displayName,
      color: CONNECTION_COLOR,
      r: 9 + Math.min(grantedAgentIds.length * 2, 8),
      kind: 'connection',
      dimmed: grantedAgentIds.length === 0,
      tooltip: [
        connection.provider,
        grantedAgentIds.length > 0 ? labels.connectionGrantedTo(grantedAgentIds.length) : labels.connectionUngranted,
        ...(connection.state === 'warning' ? [labels.connectionWarning] : []),
      ],
    })
    for (const agentId of grantedAgentIds) {
      const count = connection.effectiveToolCountByAgentId[agentId] ?? connection.allowedTools.length
      links.push({
        source: `agent:${agentId}`,
        target: `connection:${connection.id}`,
        label: labels.connectionToolCount(count),
      })
    }
  }

  // Skills que ningún agente equipa: cluster explícito — honestidad sobre drift.
  if (hasOrphans) {
    nodes.push({ id: 'hub:unassigned', label: labels.unassigned, color: HUB_COLOR, r: 8, kind: 'hub', dimmed: true })
    for (const skill of inventory.skills) {
      if (skill.usedByAgents.filter((id) => agentIds.has(id)).length === 0) {
        links.push({ source: 'hub:unassigned', target: `skill:${skill.name}` })
      }
    }
    for (const action of inventory.customActions) {
      const hasDirectAgent = action.directAgentIds.some((id) => agentIds.has(id))
      const hasSkill = action.usedBySkills.some((name) => inventory.skills.some((skill) => skill.name === name))
      if (!hasDirectAgent && !hasSkill) {
        links.push({ source: 'hub:unassigned', target: `action:${action.id}` })
      }
    }
  }

  return { nodes, links }
}

export interface MapProject {
  id: string
  name: string
  color: string
  status: string
}

export interface MapTask {
  id: string
  title: string
  status: string
  project_id: string | null
}

export interface ProjectsGraphLabels {
  openTasks: string
  noProject: string
  done: string
}

/** Modo Proyectos: proyectos activos como hubs, tareas como satélites (done atenuadas). */
export function buildProjectsGraph(projects: MapProject[], tasks: MapTask[], labels: ProjectsGraphLabels): GraphModel {
  const nodes: DeckGraphNode[] = []
  const links: DeckGraphLink[] = []
  const active = projects.filter((p) => p.status === 'active')
  const activeIds = new Set(active.map((p) => p.id))

  const openByProject = new Map<string, number>()
  for (const task of tasks) {
    if (task.project_id && task.status !== 'done') {
      openByProject.set(task.project_id, (openByProject.get(task.project_id) ?? 0) + 1)
    }
  }

  for (const project of active) {
    const open = openByProject.get(project.id) ?? 0
    nodes.push({
      id: `project:${project.id}`,
      label: project.name,
      color: project.color,
      r: 12 + Math.min(open * 1.5, 10),
      kind: 'project',
      tooltip: [`${labels.openTasks}: ${open}`],
    })
  }

  const orphanTasks = tasks.filter((t) => !t.project_id || !activeIds.has(t.project_id))
  if (orphanTasks.length > 0) {
    nodes.push({ id: 'hub:none', label: labels.noProject, color: HUB_COLOR, r: 9, kind: 'hub', dimmed: true })
  }

  for (const task of tasks) {
    const done = task.status === 'done'
    nodes.push({
      id: `task:${task.id}`,
      label: task.title,
      color: TASK_COLOR,
      r: 4.5,
      kind: 'task',
      dimmed: done,
      tooltip: [done ? labels.done : task.status],
    })
    const parent = task.project_id && activeIds.has(task.project_id) ? `project:${task.project_id}` : 'hub:none'
    links.push({ source: parent, target: `task:${task.id}` })
  }

  return { nodes, links }
}
