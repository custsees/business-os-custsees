import fs from 'node:fs'
import path from 'node:path'
import { log } from '../log.js'
import { config } from '../config.js'
import { parseAgentsConfig, synthesizeDefaultAgent, AgentRegistryError, type AgentProfile } from './registry-core.js'

export type { AgentProfile, AgentConfigEntry } from './registry-core.js'
export { AgentRegistryError } from './registry-core.js'

interface RegistryState {
  list: AgentProfile[]
  byId: Map<string, AgentProfile>
  defaultAgent: AgentProfile
}

function load(): RegistryState {
  let list: AgentProfile[]
  if (!fs.existsSync(config.AGENTS_CONFIG)) {
    log.info({ path: config.AGENTS_CONFIG }, 'sin agents.json — un solo agente por defecto (env)')
    list = [synthesizeDefaultAgent({
      name: config.AGENT_NAME,
      agentMdPath: config.AGENT_MD,
      model: config.AGENT_MODEL,
      effort: config.AGENT_EFFORT,
    })]
  } else {
    try {
      const raw = JSON.parse(fs.readFileSync(config.AGENTS_CONFIG, 'utf8'))
      list = parseAgentsConfig(raw, path.dirname(config.AGENTS_CONFIG), {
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
}
