import fs from 'node:fs'
import path from 'node:path'
import { config } from '../config.js'
import { log } from '../log.js'
import { mcFetch } from '../mc/client.js'
import type { AgentConfigEntry } from './registry-core.js'

/**
 * Lee agents.json CRUDO — SOLO la ruta legacy (instalaciones que aún no
 * migraron su flota a Supabase, PRP 13; ver daemon/README.md). Ya no hay
 * escritura de este archivo desde el daemon: las mutaciones (crear/editar/
 * deshabilitar un agente) viven en la app + Supabase, no aquí.
 */
export function readLegacyAgentsConfig(): { agents: AgentConfigEntry[] } | null {
  if (!fs.existsSync(config.AGENTS_CONFIG)) return null
  return JSON.parse(fs.readFileSync(config.AGENTS_CONFIG, 'utf8'))
}

export type AutonomyMode = 'business' | 'family'

export type RemoteFleetResult =
  | { status: 'ok'; agents: unknown[]; autonomyMode: AutonomyMode }
  | { status: 'unreachable' }

/**
 * `GET /api/openclaw/agents-config` (app) — la flota activa vía Supabase.
 * `status: 'unreachable'` cubre CUALQUIER fallo (red, timeout, 4xx/5xx) y es
 * lo único que dispara la cadena de fallback (caché local → agents.json
 * legacy → agente único por defecto) en registry.ts. Una respuesta 2xx con
 * `agents: []` es un "vacío autoritativo" (la app respondió: no hay flota
 * configurada todavía) — eso NO es un fallo, así que NO cae al fallback.
 *
 * `autonomyMode` viaja en la misma respuesta (autonomy-family-mode PRP 06)
 * — el scheduler de crons lo necesita para decidir si un job con `mode`
 * fijo debe correr ahora mismo. Default a 'business' si el campo no viene
 * (una app más vieja sin este PRP desplegada) — el mismo default que usa
 * installation_modules en todo el resto del sistema.
 */
export async function fetchRemoteFleet(): Promise<RemoteFleetResult> {
  const res = await mcFetch<{ agents?: unknown[]; autonomyMode?: AutonomyMode }>('/api/openclaw/agents-config', { method: 'GET' })
  if (!res.ok) return { status: 'unreachable' }
  return { status: 'ok', agents: res.body.agents ?? [], autonomyMode: res.body.autonomyMode ?? 'business' }
}

function cachePath(): string {
  return path.join(config.DATA_DIR, 'agents-fleet-cache.json')
}

/**
 * Última flota fetcheada con éxito, persistida a disco (mismo directorio que
 * ya usa scheduler/state.ts para el estado de crons) — el colchón para un
 * boot/refresh con la app inalcanzable. `null` si nunca hubo una caché
 * válida (primer boot, o el archivo está corrupto).
 */
export function readCachedFleet(): unknown[] | null {
  try {
    const raw = fs.readFileSync(cachePath(), 'utf8')
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed?.agents) ? parsed.agents : null
  } catch {
    return null
  }
}

export function writeCachedFleet(agents: unknown[]): void {
  try {
    const tmpPath = `${cachePath()}.tmp`
    fs.mkdirSync(config.DATA_DIR, { recursive: true })
    fs.writeFileSync(tmpPath, JSON.stringify({ agents, cachedAt: new Date().toISOString() }, null, 2), 'utf8')
    fs.renameSync(tmpPath, cachePath())
  } catch (err) {
    log.warn({ err }, 'no se pudo escribir la caché local de la flota')
  }
}
