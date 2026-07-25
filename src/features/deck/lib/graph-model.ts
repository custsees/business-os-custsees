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

const AGENT_COLOR = '#8B5CF6'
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

  // Skills que ningún agente equipa: cluster explícito — honestidad sobre drift.
  if (hasOrphans) {
    nodes.push({ id: 'hub:unassigned', label: labels.unassigned, color: HUB_COLOR, r: 8, kind: 'hub', dimmed: true })
    for (const skill of inventory.skills) {
      if (skill.usedByAgents.filter((id) => agentIds.has(id)).length === 0) {
        links.push({ source: 'hub:unassigned', target: `skill:${skill.name}` })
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
