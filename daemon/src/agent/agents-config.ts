import fs from 'node:fs'
import path from 'node:path'
import { config } from '../config.js'
import type { AgentConfigEntry } from './registry-core.js'

/**
 * Lee agents.json CRUDO (sin resolver personas/skills) — usado solo por
 * registry.update() para parchear un agente sin pasar por el AgentProfile
 * resuelto, que no conserva `systemPromptFile` (solo `personaFragment`, ya
 * leído) — reconstruir desde ahí perdería esa referencia en cada edición. Ver
 * PRPs/10-settings-tabs-and-agents-config.md.
 */
export function readRawAgentsConfig(): { agents: AgentConfigEntry[] } | null {
  if (!fs.existsSync(config.AGENTS_CONFIG)) return null
  return JSON.parse(fs.readFileSync(config.AGENTS_CONFIG, 'utf8'))
}

/** Escritura atómica: tmp file + rename, mismo patrón que scheduler/config.ts's writeCronConfig. */
export function writeAgentsConfig(agents: AgentConfigEntry[]): void {
  const tmpPath = `${config.AGENTS_CONFIG}.tmp`
  const payload = JSON.stringify({ agents }, null, 2)
  fs.mkdirSync(path.dirname(config.AGENTS_CONFIG), { recursive: true })
  fs.writeFileSync(tmpPath, payload, 'utf8')
  fs.renameSync(tmpPath, config.AGENTS_CONFIG)
}
