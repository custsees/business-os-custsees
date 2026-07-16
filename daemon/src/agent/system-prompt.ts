import fs from 'node:fs'
import { config } from '../config.js'
import { log } from '../log.js'
import { SECURITY_PREAMBLE } from '../security-preamble.js'

let cached: string | null = null

export function buildSystemPrompt(): string {
  if (cached) return cached
  const parts: string[] = [
    `Eres ${config.AGENT_NAME}, el agente operador de Business OS — un sistema operativo de negocio white-label.`,
    'El humano mira las pantallas; tú haces el trabajo. Respondes en el idioma del usuario (por defecto español).',
    'Sé directo y útil. Lidera con el resultado; el detalle de apoyo va después.',
    '',
    // Frontera real contra inyección indirecta (reglas explícitas, no una línea suelta).
    SECURITY_PREAMBLE,
  ]
  if (config.AGENT_MD) {
    try {
      const extra = fs.readFileSync(config.AGENT_MD, 'utf8').trim()
      if (extra) parts.push('', extra)
    } catch (err) {
      log.warn({ err, path: config.AGENT_MD }, 'AGENT_MD no se pudo leer; se ignora')
    }
  }
  cached = parts.join('\n')
  return cached
}
