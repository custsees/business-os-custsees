import path from 'node:path'
import { log } from '../log.js'
import { config } from '../config.js'
import {
  parseAgentsConfig,
  parseFetchedFleet,
  synthesizeDefaultAgent,
  AgentRegistryError,
  type AgentProfile as CoreAgentProfile,
  type AgentConfigEntry,
} from './registry-core.js'
import { parseRemoteSkill, type Skill } from './skills.js'
import { BUSINESS_OS_TOOL_NAMES, BUILTIN_TOOL_IDS, DAEMON_ALLOWLIST_IDS, DELEGATE_TOOL_NAME, qualifyToolId } from './tools/index.js'
import { readLegacyAgentsConfig, fetchRemoteFleet, readCachedFleet, writeCachedFleet, type AutonomyMode } from './agents-config.js'
import { fetchRemoteSkills, readCachedSkills, writeCachedSkills } from './skills-config.js'
import { fetchRemoteCustomActions, readCachedCustomActions, writeCachedCustomActions, type PublicCustomAction } from './custom-actions-config.js'
import { resolveEffectiveCustomActionIds } from './action-grants.js'
import { resolveEffectiveMcpConnectionIds } from './connection-grants.js'
import { getMcpConnections as fetchMcpConnections, invalidateMcpConnectionsCache, type RemoteMcpConnection } from './mcp-connections.js'
import { effectiveToolsForAgent } from './effective-tools.js'

export type { AgentConfigEntry } from './registry-core.js'
export { AgentRegistryError } from './registry-core.js'

/** El AgentProfile "público" que el resto del daemon consume: el núcleo + tools ya resueltas y listas para allowedTools. */
export interface AgentProfile extends CoreAgentProfile {
  effectiveAllowedTools: string[]
  effectiveCustomActionIds: string[]
  /** mcp_connections slugs este agente puede usar, cualquier provider (dapta-mcp-integration PRP 01, antes mcp-app-connections PRP 05), mirroring effectiveCustomActionIds — para que Deck/la app rendericen lo que un agente realmente tiene, no lo que declaró. */
  effectiveMcpConnectionIds: string[]
}

interface RegistryState {
  list: AgentProfile[]
  byId: Map<string, AgentProfile>
  defaultAgent: AgentProfile
}

function buildRemoteSkillsMap(rawSkills: unknown[]): Map<string, Skill> {
  const map = new Map<string, Skill>()
  for (const item of rawSkills) {
    const parsed = parseRemoteSkill(item)
    if (parsed) {
      map.set(parsed.id, parsed.skill)
    } else {
      log.warn({ item }, 'skill remoto omitido por forma inválida')
    }
  }
  return map
}

/**
 * `resolvedToolIds` viene de registry-core.ts (agent.tools ∪ tools de sus
 * skills, sin cualificar). Aquí, que SÍ puede importar tools/index.ts (arrastra
 * config.js vía mc/client.ts — por eso este paso no vive en el core puro):
 * se intersecta con el techo daemon-wide (nunca se puede ampliar más allá de
 * lo que el daemon permite globalmente) y se cualifica a nombres MCP.
 * delegate_to_agent es un eje aparte, SIEMPRE opt-in vía canDelegateTo — nunca
 * parte del set "todo permitido" por defecto.
 */
function computeEffectiveAllowedTools(
  agent: CoreAgentProfile,
  actionsCatalog: ReadonlyMap<string, PublicCustomAction>,
  connectionsCatalog: ReadonlyMap<string, RemoteMcpConnection>,
): { tools: string[]; actions: string[]; connections: string[] } {
  const effectiveCustomActionIds = resolveEffectiveCustomActionIds(agent, new Set(actionsCatalog.keys()))
  // dapta-mcp-integration PRP 01 (antes mcp-app-connections PRP 05),
  // estructuralmente idéntico al mapping de custom_action_ids justo arriba:
  // añade mcp__<serverName>__<TOOL> por cada tool habilitada en cada
  // conexión que este agente tiene explícitamente concedida, de cualquier
  // provider. Solo aditivo — nunca ampliado por un agente `tools: null`
  // (decisión 6). agent-mcp-equipment PRP 04: intersectado además con el
  // grant por-agente de esa conexión (agent.directMcpToolGrants[slug]) —
  // el techo workspace-wide (connection.allowedTools) sigue siendo el
  // límite, un grant por-agente solo puede acotar, nunca ampliarlo.
  const effectiveMcpConnectionIds = resolveEffectiveMcpConnectionIds(agent, new Set(connectionsCatalog.keys()))
  const remoteToolNames = effectiveMcpConnectionIds.flatMap((slug) => {
    const connection = connectionsCatalog.get(slug)
    if (!connection) return []
    const grant = agent.directMcpToolGrants[slug]
    return effectiveToolsForAgent(connection.allowedTools, connection.toolPolicyMap, grant).map((tool) => `mcp__${connection.serverName}__${tool}`)
  })
  const base = agent.resolvedToolIds === undefined
    ? [...BUSINESS_OS_TOOL_NAMES, ...BUILTIN_TOOL_IDS] // sin `tools` declarado ⇒ el set completo de hoy
    : agent.resolvedToolIds.filter((id) => DAEMON_ALLOWLIST_IDS.includes(id)).map(qualifyToolId)
  const withGrants = [...base, ...effectiveCustomActionIds.map((id) => `mcp__business-os__${id}`), ...remoteToolNames]
  if (agent.canDelegateTo && agent.canDelegateTo.length > 0) {
    return { tools: [...new Set([...withGrants, DELEGATE_TOOL_NAME])], actions: effectiveCustomActionIds, connections: effectiveMcpConnectionIds }
  }
  return { tools: [...new Set(withGrants)], actions: effectiveCustomActionIds, connections: effectiveMcpConnectionIds }
}

function enrich(agent: CoreAgentProfile, actionsCatalog: ReadonlyMap<string, PublicCustomAction>, connectionsCatalog: ReadonlyMap<string, RemoteMcpConnection>): AgentProfile {
  const effective = computeEffectiveAllowedTools(agent, actionsCatalog, connectionsCatalog)
  return { ...agent, effectiveAllowedTools: effective.tools, effectiveCustomActionIds: effective.actions, effectiveMcpConnectionIds: effective.connections }
}

function toState(coreList: CoreAgentProfile[], actionsCatalog = activeActions, connectionsCatalog = activeConnections): RegistryState {
  const list = coreList.map((agent) => enrich(agent, actionsCatalog, connectionsCatalog))
  const byId = new Map(list.map((a) => [a.id, a] as const))
  const defaultAgent = list.find((a) => a.isDefault)!
  log.info({ count: list.length, ids: list.map((a) => a.id), default: defaultAgent.id }, 'agentes cargados')
  return { list, byId, defaultAgent }
}

function skillsDirFor(): string {
  return path.join(path.dirname(config.AGENTS_CONFIG), 'skills')
}
function fallbackModelEffort() {
  return { model: config.AGENT_MODEL, effort: config.AGENT_EFFORT }
}
function defaultAgentOpts() {
  return { name: config.AGENT_NAME, agentMdPath: config.AGENT_MD, model: config.AGENT_MODEL, effort: config.AGENT_EFFORT }
}

/**
 * Boot únicamente (PRP 13): sin estado previo que preservar, así que recorre
 * la cadena de fallback completa — remoto (Supabase vía la app) → caché local
 * → daemon/agents.json legacy → agente único por defecto (env). Solo la
 * última rama es fail-fast (process.exit): es la única que corresponde a un
 * humano editando un archivo a mano; las demás degradan sin tumbar el boot.
 */
async function initialLoad(): Promise<RegistryState> {
  const skillsDir = skillsDirFor()
  const fallback = fallbackModelEffort()

  const remoteActions = await fetchRemoteCustomActions()
  if (remoteActions) {
    activeActions = new Map(remoteActions.map((action) => [action.id, action] as const))
    writeCachedCustomActions(remoteActions)
  } else {
    const cachedActions = readCachedCustomActions()
    if (cachedActions) activeActions = new Map(cachedActions.map((action) => [action.id, action] as const))
  }
  const remoteSkills = await fetchRemoteSkills()
  if (remoteSkills.status === 'ok') {
    activeSkillsMap = buildRemoteSkillsMap(remoteSkills.skills)
    writeCachedSkills(remoteSkills.skills)
  } else {
    log.warn('app inalcanzable para skills — se intenta la caché local de habilidades')
    const cachedSkills = readCachedSkills()
    if (cachedSkills) {
      activeSkillsMap = buildRemoteSkillsMap(cachedSkills)
    }
  }

  // Sin caché de disco (regla de contención de la epic mcp-app-connections,
  // heredada por dapta-mcp-integration): fetchMcpConnections() nunca lanza y
  // nunca deja secretos en memoria más allá de su propio TTL — un app
  // inalcanzable simplemente arranca sin conexiones remotas, degradando a
  // las tools internas de cada agente.
  const remoteConnections = await fetchMcpConnections()
  activeConnections = new Map(remoteConnections.map((c) => [c.slug, c] as const))

  const remote = await fetchRemoteFleet()
  if (remote.status === 'ok') {
    activeAutonomyMode = remote.autonomyMode
    if (remote.agents.length === 0) {
      log.info('flota remota vacía (0 agentes activos) — un solo agente por defecto (env)')
      return toState([synthesizeDefaultAgent(defaultAgentOpts())])
    }
    try {
      const list = parseFetchedFleet(remote.agents, skillsDir, fallback, activeSkillsMap)
      writeCachedFleet(remote.agents)
      return toState(list)
    } catch (err) {
      log.error({ err }, 'flota remota con forma inválida al arrancar — se intenta la caché local')
    }
  } else {
    log.warn('app inalcanzable al arrancar — se intenta la caché local de la flota')
  }

  const cached = readCachedFleet()
  if (cached) {
    try {
      return toState(parseFetchedFleet(cached, skillsDir, fallback, activeSkillsMap))
    } catch (err) {
      log.error({ err }, 'caché local de la flota corrupta — se intenta daemon/agents.json legacy')
    }
  }

  const legacy = readLegacyAgentsConfig()
  if (legacy) {
    log.warn('sin flota remota ni caché válida — usando daemon/agents.json legacy')
    try {
      return toState(parseAgentsConfig(legacy, path.dirname(config.AGENTS_CONFIG), skillsDir, fallback, activeSkillsMap))
    } catch (err) {
      const issues = err instanceof AgentRegistryError ? err.issues : [err instanceof Error ? err.message : String(err)]
      log.error({ issues, path: config.AGENTS_CONFIG }, 'daemon/agents.json legacy inválido — el daemon no puede arrancar')
      for (const issue of issues) console.error(`  - ${issue}`)
      process.exit(1)
    }
  }

  log.info('sin flota remota, caché, ni agents.json legacy — un solo agente por defecto (env)')
  return toState([synthesizeDefaultAgent(defaultAgentOpts())])
}

/**
 * Refresh (periódico, cada AGENTS_CONFIG_REFRESH_MS, o disparado por
 * POST /agents/reload tras una mutación exitosa en la app): SOLO intenta el
 * fetch remoto. Si falla (inalcanzable o forma inválida), deja el estado
 * ACTUAL intacto y solo lo registra.
 */
async function refresh(): Promise<void> {
  const remoteActions = await fetchRemoteCustomActions()
  const nextActions = remoteActions ? new Map(remoteActions.map((action) => [action.id, action] as const)) : activeActions
  const remoteSkills = await fetchRemoteSkills()
  const nextSkillsMap = remoteSkills.status === 'ok'
    ? buildRemoteSkillsMap(remoteSkills.skills)
    : activeSkillsMap
  // fetchMcpConnections() owns its own ≈60s TTL and never throws — a
  // reload() (see below) invalidates that cache first, so this call always
  // re-fetches on the path that actually matters (right after an actions
  // save); the periodic AGENTS_CONFIG_REFRESH_MS path is slower than 60s
  // anyway, so it always re-fetches too.
  const remoteConnections = await fetchMcpConnections()
  const nextConnections = new Map(remoteConnections.map((c) => [c.slug, c] as const))

  const remote = await fetchRemoteFleet()
  if (remote.status !== 'ok') {
    log.warn('refresh de la flota: app inalcanzable — se mantiene el estado actual')
    return
  }
  const skillsDir = skillsDirFor()
  const fallback = fallbackModelEffort()
  try {
    const coreList = remote.agents.length === 0
      ? [synthesizeDefaultAgent(defaultAgentOpts())]
      : parseFetchedFleet(remote.agents, skillsDir, fallback, nextSkillsMap)
    const nextState = toState(coreList, nextActions, nextConnections)

    // Publish all four configuration axes together. A failed fetch or parse
    // must leave the previous fleet, skills, action catalog, and MCP
    // connections catalog coherent.
    writeCachedFleet(remote.agents)
    if (remoteActions) writeCachedCustomActions(remoteActions)
    if (remoteSkills.status === 'ok') writeCachedSkills(remoteSkills.skills)
    activeAutonomyMode = remote.autonomyMode
    activeSkillsMap = nextSkillsMap
    activeActions = nextActions
    activeConnections = nextConnections
    state = nextState
  } catch (err) {
    log.error({ err }, 'refresh de la flota: forma inválida — se mantiene el estado actual')
  }
}

// Carga perezosa por defecto (agente único) hasta que init() corra.
let state: RegistryState | undefined
let refreshTimer: ReturnType<typeof setInterval> | undefined

let activeAutonomyMode: AutonomyMode = 'business'
let activeSkillsMap: Map<string, Skill> = new Map()
let activeActions: Map<string, PublicCustomAction> = new Map()
let activeConnections: Map<string, RemoteMcpConnection> = new Map()

/**
 * Debe awaitearse UNA vez al boot (daemon/src/index.ts), antes de aceptar
 * tráfico — resuelve la carga inicial y arranca el refresh periódico.
 */
export async function init(): Promise<void> {
  state = await initialLoad()
  if (refreshTimer) clearInterval(refreshTimer)
  refreshTimer = setInterval(() => { void refresh() }, config.AGENTS_CONFIG_REFRESH_MS)
  refreshTimer.unref?.()
}

function ensureLoaded(): RegistryState {
  if (!state) {
    log.warn('registry.ensureLoaded() llamado antes de init() — usando agente único por defecto (env) temporalmente')
    state = toState([synthesizeDefaultAgent(defaultAgentOpts())])
  }
  return state
}

/**
 * Fuerza un refresh inmediato — llamado por POST /agents/reload tras una
 * mutación exitosa en la app. Invalida la caché de conexiones MCP ANTES de
 * refrescar: sin esto, un guardado en el modal de acciones podría seguir
 * sirviendo la sesión/URL vieja hasta 60s más — el mismo bug de "reload que
 * no avisa a todo lo que cachea algo" que autonomy-family-mode encontró con
 * el scheduler de crons.
 */
async function reload(): Promise<void> {
  invalidateMcpConnectionsCache()
  await refresh()
}

export const registry = {
  /** Sin id o id desconocido ⇒ el agente por defecto. */
  resolve(id?: string): AgentProfile {
    const s = ensureLoaded()
    if (!id) return s.defaultAgent
    const found = s.byId.get(id)
    if (!found) {
      log.warn({ id }, 'agentId desconocido — se usa el agente por defecto')
      return s.defaultAgent
    }
    return found
  },
  getDefault(): AgentProfile {
    return ensureLoaded().defaultAgent
  },
  list(): AgentProfile[] {
    return ensureLoaded().list
  },
  /** A diferencia de resolve(), no cae al default. */
  exists(id: string): boolean {
    return ensureLoaded().byId.has(id)
  },
  /** Autonomy mode activo, del último fetch remoto exitoso. */
  getActiveAutonomyMode(): AutonomyMode {
    return activeAutonomyMode
  },
  /** Skills map activos resueltos remotamente. */
  getSkillsMap(): Map<string, Skill> {
    return activeSkillsMap
  },
  getCustomActions(): Map<string, PublicCustomAction> {
    return activeActions
  },
  /** Conexiones MCP activas (cualquier provider), keyed por slug — engine.ts arma remoteServersForAgent() a partir de esto, fresco en CADA turno (ver ese archivo). */
  getMcpConnections(): Map<string, RemoteMcpConnection> {
    return activeConnections
  },
  reload,
  init,
}
