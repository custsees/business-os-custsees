import { SECURITY_PREAMBLE } from '../security-preamble.js'
import { messages, type Locale } from '../i18n.js'
import type { AgentProfile } from './registry.js'
import { buildDelegationRoster } from './delegation-roster.js'

// Cache keyed by `${agentId}:${locale}:${capabilityFingerprint}` — pequeño y
// acotado (N agentes × 2 locales × un puñado de fingerprints), no un
// singleton global. La composición en sí es barata (join de strings ya
// resueltos); lo que de verdad vale cachear es evitar rehacer el join en
// cada turno. El fingerprint existe SOLO para que un grant que cambia entre
// refrescos del registry (ver registry.ts's reload()) no sirva un prompt
// stale bajo la misma llave agentId:locale — el mismo bug de "cache que
// nadie invalida" que reload() ya documenta haber evitado para
// mcp-connections.ts, aplicado aquí antes de que pudiera ocurrir.
const cache = new Map<string, string>()

function capabilityFingerprint(agent: AgentProfile): string {
  return agent.effectiveMcpConnectionIds.includes('dapta') ? 'dapta' : 'none'
}

/**
 * `get_guidance` es el propio flujo del servidor Dapta para tareas de varios
 * pasos (crear/editar agentes de voz o texto, construir flows) — PRP 03 lo
 * incluye automáticamente en cuanto cualquier otro pack de Dapta está
 * habilitado, así que un agente con Dapta concedido SIEMPRE lo tiene
 * disponible. Esta regla no copia la guía de Dapta (vive en su propio
 * servidor, en runtime); solo instruye seguirla.
 */
const DAPTA_GUIDANCE_FRAGMENT = [
  'Tienes acceso a herramientas de Dapta (mcp__dapta__*) para agentes de voz/texto, WhatsApp y Flow Studio.',
  'Antes de un trabajo de varios pasos o que escribe datos ahí, llama primero a get_guidance — trae los pasos exactos y el orden correcto desde el propio servidor conectado.',
  'Nunca te saltes el orden preview → mostrar el diff al humano → commit que sus herramientas exigen; una confirmación tuya en el chat no reemplaza ese flujo.',
].join(' ')

/**
 * `agent` viene del registro (../registry.ts) — ya trae su `personaFragment`
 * resuelto (contenido de systemPromptFile, o el fallback de AGENT_MD para el
 * agente por defecto) y su `effectiveMcpConnectionIds` ya resuelto contra el
 * estado ACTUAL del registry (nunca stale entre turnos — ver registry.ts).
 * `locale` es el de quien envía el turno (ver ../i18n.ts), resuelto una vez
 * por turno en engine.ts — nunca undefined en este punto, así el modelo (ya
 * multilingüe de por sí) no tiene que adivinarlo del mensaje.
 */
/**
 * `allAgents` is the full current fleet (registry.list()) — used ONLY to
 * build the default agent's delegation roster (decision 3), which must be
 * rebuilt fresh every call, never cached: a teammate's connections/
 * visibility can change between refreshes underneath a long-lived process,
 * the same staleness concern this file's own cache comment already flags
 * for the persona portion. That's why the roster is appended AFTER the
 * memoized `cache` lookup/write below rather than folded into the cached
 * string itself.
 */
export function buildSystemPrompt(agent: AgentProfile, locale: Locale, allAgents: readonly AgentProfile[] = []): string {
  const key = `${agent.id}:${locale}:${capabilityFingerprint(agent)}`
  let prompt = cache.get(key)
  if (!prompt) {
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
    if (agent.effectiveMcpConnectionIds.includes('dapta')) parts.push('', DAPTA_GUIDANCE_FRAGMENT)
    if (agent.personaFragment) parts.push('', agent.personaFragment)

    prompt = parts.join('\n')
    cache.set(key, prompt)
  }

  const roster = buildDelegationRoster(agent, allAgents)
  return roster ? `${prompt}\n\n${roster}` : prompt
}
