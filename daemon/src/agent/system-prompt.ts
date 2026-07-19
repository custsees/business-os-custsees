import fs from 'node:fs'
import { config } from '../config.js'
import { log } from '../log.js'
import { SECURITY_PREAMBLE } from '../security-preamble.js'
import { messages, type Locale } from '../i18n.js'

// undefined = todavía no se intentó leer; null = se intentó y no hay contenido/falló.
let cachedAgentMd: string | null | undefined

function readAgentMd(): string | null {
  if (cachedAgentMd !== undefined) return cachedAgentMd
  if (!config.AGENT_MD) {
    cachedAgentMd = null
    return null
  }
  try {
    cachedAgentMd = fs.readFileSync(config.AGENT_MD, 'utf8').trim() || null
  } catch (err) {
    log.warn({ err, path: config.AGENT_MD }, 'AGENT_MD no se pudo leer; se ignora')
    cachedAgentMd = null
  }
  return cachedAgentMd
}

/**
 * `locale` es el de quien envía el turno (ver ../i18n.ts), resuelto una vez
 * por turno en engine.ts — nunca undefined en este punto, así el modelo (ya
 * multilingüe de por sí) no tiene que adivinarlo del mensaje.
 */
export function buildSystemPrompt(locale: Locale): string {
  const parts: string[] = [
    `Eres ${config.AGENT_NAME}, el agente operador de Business OS — un sistema operativo de negocio white-label.`,
    'El humano mira las pantallas; tú haces el trabajo.',
    'Sé directo y útil. Lidera con el resultado; el detalle de apoyo va después.',
    '',
    messages(locale).localeDirective(locale),
    '',
    // Frontera real contra inyección indirecta (reglas explícitas, no una línea suelta).
    SECURITY_PREAMBLE,
  ]
  const extra = readAgentMd()
  if (extra) parts.push('', extra)
  return parts.join('\n')
}
