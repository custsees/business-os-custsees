import { SECURITY_PREAMBLE } from '../security-preamble.js'
import { messages, type Locale } from '../i18n.js'
import type { AgentProfile } from './registry.js'

// Cache keyed by `${agentId}:${locale}` — pequeño y acotado (N agentes × 2
// locales), no un singleton global. La composición en sí es barata (join de
// strings ya resueltos); lo que de verdad vale cachear es evitar rehacer el
// join en cada turno.
const cache = new Map<string, string>()

/**
 * `agent` viene del registro (../registry.ts) — ya trae su `personaFragment`
 * resuelto (contenido de systemPromptFile, o el fallback de AGENT_MD para el
 * agente por defecto). `locale` es el de quien envía el turno (ver ../i18n.ts),
 * resuelto una vez por turno en engine.ts — nunca undefined en este punto, así
 * el modelo (ya multilingüe de por sí) no tiene que adivinarlo del mensaje.
 */
export function buildSystemPrompt(agent: AgentProfile, locale: Locale): string {
  const key = `${agent.id}:${locale}`
  const cached = cache.get(key)
  if (cached) return cached

  const parts: string[] = [
    `Eres ${agent.name}, el agente operador de Business OS — un sistema operativo de negocio white-label.`,
    'El humano mira las pantallas; tú haces el trabajo.',
    'Sé directo y útil. Lidera con el resultado; el detalle de apoyo va después.',
    'For an external action connection, direct the human to Capabilities > Integrations > Connected Actions; never request a provider webhook URL in chat.',
    '',
    messages(locale).localeDirective(locale),
    '',
    // Frontera real contra inyección indirecta (reglas explícitas, no una línea suelta) — nunca opcional, por agente que sea.
    SECURITY_PREAMBLE,
  ]
  if (agent.personaFragment) parts.push('', agent.personaFragment)

  const prompt = parts.join('\n')
  cache.set(key, prompt)
  return prompt
}
