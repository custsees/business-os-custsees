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
import { BUSINESS_OS_TOOL_NAMES, BUILTIN_TOOL_IDS, DAEMON_ALLOWLIST_IDS, DELEGATE_TOOL_NAME, qualifyToolId } from './tools/index.js'
import { readLegacyAgentsConfig, fetchRemoteFleet, readCachedFleet, writeCachedFleet, type AutonomyMode } from './agents-config.js'

export type { AgentConfigEntry } from './registry-core.js'
export { AgentRegistryError } from './registry-core.js'

/** El AgentProfile "público" que el resto del daemon consume: el núcleo + tools ya resueltas y listas para allowedTools. */
export interface AgentProfile extends CoreAgentProfile {
  effectiveAllowedTools: string[]
}

interface RegistryState {
  list: AgentProfile[]
  byId: Map<string, AgentProfile>
  defaultAgent: AgentProfile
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
function computeEffectiveAllowedTools(agent: CoreAgentProfile): string[] {
  const base = agent.resolvedToolIds === undefined
    ? [...BUSINESS_OS_TOOL_NAMES, ...BUILTIN_TOOL_IDS] // sin `tools` declarado ⇒ el set completo de hoy
    : agent.resolvedToolIds.filter((id) => DAEMON_ALLOWLIST_IDS.includes(id)).map(qualifyToolId)
  if (agent.canDelegateTo && agent.canDelegateTo.length > 0) {
    return [...new Set([...base, DELEGATE_TOOL_NAME])]
  }
  return base
}

function enrich(agent: CoreAgentProfile): AgentProfile {
  return { ...agent, effectiveAllowedTools: computeEffectiveAllowedTools(agent) }
}

function toState(coreList: CoreAgentProfile[]): RegistryState {
  const list = coreList.map(enrich)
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

  const remote = await fetchRemoteFleet()
  if (remote.status === 'ok') {
    activeAutonomyMode = remote.autonomyMode
    if (remote.agents.length === 0) {
      log.info('flota remota vacía (0 agentes activos) — un solo agente por defecto (env)')
      return toState([synthesizeDefaultAgent(defaultAgentOpts())])
    }
    try {
      const list = parseFetchedFleet(remote.agents, skillsDir, fallback)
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
      return toState(parseFetchedFleet(cached, skillsDir, fallback))
    } catch (err) {
      log.error({ err }, 'caché local de la flota corrupta — se intenta daemon/agents.json legacy')
    }
  }

  const legacy = readLegacyAgentsConfig()
  if (legacy) {
    log.warn('sin flota remota ni caché válida — usando daemon/agents.json legacy')
    try {
      return toState(parseAgentsConfig(legacy, path.dirname(config.AGENTS_CONFIG), skillsDir, fallback))
    } catch (err) {
      // Una flota legacy mal configurada no debe arrancar en silencio — a
      // diferencia de crons.json (que ignora jobs inválidos uno a uno), aquí
      // el radio de impacto es mayor (personas/tools por agente).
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
 * ACTUAL intacto y solo lo registra — un daemon ya corriendo con una flota
 * válida no debe degradarse por un refresh fallido; ese fallback más agresivo
 * solo tiene sentido en initialLoad(), donde no hay nada previo que preservar.
 */
async function refresh(): Promise<void> {
  const remote = await fetchRemoteFleet()
  if (remote.status !== 'ok') {
    log.warn('refresh de la flota: app inalcanzable — se mantiene el estado actual')
    return
  }
  activeAutonomyMode = remote.autonomyMode
  const skillsDir = skillsDirFor()
  const fallback = fallbackModelEffort()
  try {
    const coreList = remote.agents.length === 0
      ? [synthesizeDefaultAgent(defaultAgentOpts())]
      : parseFetchedFleet(remote.agents, skillsDir, fallback)
    writeCachedFleet(remote.agents)
    state = toState(coreList)
  } catch (err) {
    log.error({ err }, 'refresh de la flota: forma inválida — se mantiene el estado actual')
  }
}

// Carga perezosa por defecto (agente único) hasta que init() corra — nada de
// esto exige red/IO al solo importar el módulo, igual que antes de PRP 13.
let state: RegistryState | undefined
let refreshTimer: ReturnType<typeof setInterval> | undefined

/**
 * Último modo de autonomía visto desde la app (autonomy-family-mode PRP 06),
 * actualizado en cada fetch remoto exitoso — initialLoad() y refresh(), el
 * mismo ciclo boot/periódico/POST-reload que ya trae la flota. 'business' es
 * el default hasta el primer fetch exitoso (boot sin red, caché local,
 * agents.json legacy) — el mismo default que installation_modules usa en
 * todo el resto del sistema. El scheduler de crons lo lee vía
 * registry.getActiveAutonomyMode() para decidir si un job con `mode` fijo
 * corre ahora.
 */
let activeAutonomyMode: AutonomyMode = 'business'

/**
 * Debe awaitearse UNA vez al boot (daemon/src/index.ts), antes de aceptar
 * tráfico — resuelve la carga inicial y arranca el refresh periódico. Un
 * daemon que nunca llama init() sigue funcionando (ensureLoaded() sintetiza
 * el agente único por defecto como colchón), pero sin flota vía Supabase.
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

/** Fuerza un refresh inmediato — llamado por POST /agents/reload tras una mutación exitosa en la app. */
async function reload(): Promise<void> {
  await refresh()
}

export const registry = {
  /** Sin id o id desconocido ⇒ el agente por defecto (nunca lanza — un turno nunca se cae por esto). */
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
  /** A diferencia de resolve(), no cae al default — para validar un id antes de fijarlo (p.ej. /use). */
  exists(id: string): boolean {
    return ensureLoaded().byId.has(id)
  },
  /** Autonomy mode activo, del último fetch remoto exitoso — ver activeAutonomyMode arriba. */
  getActiveAutonomyMode(): AutonomyMode {
    return activeAutonomyMode
  },
  reload,
  init,
}
