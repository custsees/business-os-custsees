import fs from 'node:fs'
import path from 'node:path'
import { log } from '../log.js'
import { config } from '../config.js'
import {
  parseAgentsConfig,
  synthesizeDefaultAgent,
  AgentRegistryError,
  type AgentProfile as CoreAgentProfile,
  type AgentConfigEntry,
} from './registry-core.js'
import { BUSINESS_OS_TOOL_NAMES, BUILTIN_TOOL_IDS, DAEMON_ALLOWLIST_IDS, DELEGATE_TOOL_NAME, qualifyToolId } from './tools/index.js'
import { readRawAgentsConfig, writeAgentsConfig } from './agents-config.js'

export type { AgentConfigEntry } from './registry-core.js'
export { AgentRegistryError } from './registry-core.js'

export type MutationResult =
  | { ok: true }
  | { ok: false; status: number; error: string }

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

function load(): RegistryState {
  let coreList: CoreAgentProfile[]
  const skillsDir = path.join(path.dirname(config.AGENTS_CONFIG), 'skills')
  if (!fs.existsSync(config.AGENTS_CONFIG)) {
    log.info({ path: config.AGENTS_CONFIG }, 'sin agents.json — un solo agente por defecto (env)')
    coreList = [synthesizeDefaultAgent({
      name: config.AGENT_NAME,
      agentMdPath: config.AGENT_MD,
      model: config.AGENT_MODEL,
      effort: config.AGENT_EFFORT,
    })]
  } else {
    try {
      const raw = JSON.parse(fs.readFileSync(config.AGENTS_CONFIG, 'utf8'))
      coreList = parseAgentsConfig(raw, path.dirname(config.AGENTS_CONFIG), skillsDir, {
        model: config.AGENT_MODEL,
        effort: config.AGENT_EFFORT,
      })
    } catch (err) {
      // Una flota mal configurada no debe arrancar en silencio — a diferencia
      // de crons.json (que ignora jobs inválidos uno a uno), aquí el radio de
      // impacto es mayor (personas/tools por agente), así que es fail-fast.
      const issues = err instanceof AgentRegistryError ? err.issues : [err instanceof Error ? err.message : String(err)]
      log.error({ issues, path: config.AGENTS_CONFIG }, 'agents.json inválido — el daemon no puede arrancar')
      for (const issue of issues) console.error(`  - ${issue}`)
      process.exit(1)
    }
  }

  const list = coreList.map(enrich)
  const byId = new Map(list.map((a) => [a.id, a] as const))
  const defaultAgent = list.find((a) => a.isDefault)!
  log.info({ count: list.length, ids: list.map((a) => a.id), default: defaultAgent.id }, 'agentes cargados')
  return { list, byId, defaultAgent }
}

// Carga perezosa: nada de esto corre solo por importar el módulo (necesario
// para que otros consumidores del archivo puedan importarse en contextos que
// no configuran el entorno completo del daemon). Se carga una sola vez, en el
// primer uso real.
let state: RegistryState | undefined
function ensureLoaded(): RegistryState {
  if (!state) state = load()
  return state
}

/**
 * Fuerza un re-load completo de agents.json — llamado tras un PUT exitoso
 * (ver update() abajo). A diferencia de crons.json (que el scheduler recarga
 * en caliente en cada mutación), agents.json NUNCA se recargaba sin reiniciar
 * el proceso — ver PRPs/10-settings-tabs-and-agents-config.md.
 */
function reload(): void {
  state = undefined
}

function fallbackModelEffort() {
  return { model: config.AGENT_MODEL, effort: config.AGENT_EFFORT }
}

/**
 * PUT /agents/:id — patch parcial sobre un agente existente (el id es
 * inmutable). Parchea el archivo CRUDO (readRawAgentsConfig), nunca reconstruye
 * desde el AgentProfile resuelto — ver agents-config.ts para el porqué.
 * Reutiliza parseAgentsConfig() para TODA la validación de forma que ya existe
 * (shape, exactamente-un-default, legibilidad de systemPromptFile, resolución
 * de skills) en vez de reimplementarla — su AgentRegistryError se captura como
 * 400 en vez de dejar que tumbe el proceso (ese process.exit(1) solo es
 * aceptable en el arranque, nunca en una mutación en caliente).
 */
function update(id: string, patch: Record<string, unknown>): MutationResult {
  if ('id' in patch && patch.id !== id) {
    return { ok: false, status: 400, error: 'no se puede cambiar el id de un agente' }
  }
  if (patch.default === false) {
    return { ok: false, status: 400, error: 'no se puede quitar el default directamente — asígnalo a otro agente' }
  }

  const raw = readRawAgentsConfig()
  if (!raw || !Array.isArray(raw.agents)) {
    return { ok: false, status: 404, error: 'agents.json no existe o está vacío' }
  }
  const idx = raw.agents.findIndex((a) => a.id === id)
  if (idx === -1) return { ok: false, status: 404, error: `agente no encontrado: ${id}` }

  const entry: Record<string, unknown> = { ...raw.agents[idx] }
  for (const [key, value] of Object.entries(patch)) {
    if (key === 'id') continue
    if (value === null && (key === 'tools' || key === 'skills')) delete entry[key]
    else entry[key] = value
  }

  // Tools declaradas deben existir en el techo del daemon — parseAgentsConfig
  // no lo valida (registry.ts las intersecta en silencio, ver
  // computeEffectiveAllowedTools); para un PUT preferimos rechazar un id con
  // typo, no ignorarlo en silencio.
  if (Array.isArray(entry.tools)) {
    const unknown = (entry.tools as string[]).filter((t) => !DAEMON_ALLOWLIST_IDS.includes(t))
    if (unknown.length > 0) {
      return { ok: false, status: 400, error: `tools desconocidas: ${unknown.join(', ')}` }
    }
  }

  const patchedAgents = raw.agents.map((a, i) => (i === idx ? entry : a)) as Array<Record<string, unknown>>

  // canDelegateTo debe apuntar a otro id presente en la flota (post-patch), nunca a sí mismo.
  if (Array.isArray(entry.canDelegateTo)) {
    const ids = new Set(patchedAgents.map((a) => a.id))
    const bad = (entry.canDelegateTo as string[]).filter((t) => t === id || !ids.has(t))
    if (bad.length > 0) {
      return { ok: false, status: 400, error: `canDelegateTo inválido: ${bad.join(', ')}` }
    }
  }

  if (entry.default === true) {
    for (const a of patchedAgents) if (a !== entry) delete a.default
  }

  const configDir = path.dirname(config.AGENTS_CONFIG)
  const skillsDir = path.join(configDir, 'skills')
  try {
    parseAgentsConfig({ agents: patchedAgents }, configDir, skillsDir, fallbackModelEffort())
  } catch (err) {
    const issues = err instanceof AgentRegistryError ? err.issues.join('; ') : err instanceof Error ? err.message : String(err)
    return { ok: false, status: 400, error: issues }
  }

  writeAgentsConfig(patchedAgents as AgentConfigEntry[])
  reload()
  log.info({ id }, 'agente actualizado')
  return { ok: true }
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
  reload,
  update,
}
