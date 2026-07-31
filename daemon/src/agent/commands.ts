import type { AppSseEvent } from './translate.js'
import { messages, type Locale } from '../i18n.js'
import { registry, type AgentProfile } from './registry.js'
import { agentPinStore } from '../sessions/agent-pin.js'
import { CURATED_MODELS, type ModelEntry } from './models.js'
import { getModelCatalogSync } from './model-catalog.js'

export type { ModelEntry } from './models.js'

/** Catálogo curado, sin descubrimiento — ver getModelCatalogSync() para el fusionado que usan resolveModel()/`/model` (PRP 26). */
export const MODELS: ModelEntry[] = CURATED_MODELS

export interface EffortEntry {
  value: string
  displayName: string
}

export const EFFORTS: EffortEntry[] = [
  { value: 'low', displayName: 'Low' },
  { value: 'medium', displayName: 'Medium' },
  { value: 'high', displayName: 'High' },
  { value: 'xhigh', displayName: 'X-High' },
  { value: 'max', displayName: 'Max' },
]

/** Descriptions are locale-dependent copy, not stable data — resolved at read time (see ../i18n.ts). */
export function modelDescription(value: string, locale: Locale): string {
  return messages(locale).modelDescriptions[value] ?? ''
}

export function effortDescription(value: string, locale: Locale): string {
  return messages(locale).effortDescriptions[value] ?? ''
}

/**
 * Overrides de model/effort, uno por AGENTE (no un solo global daemon-wide —
 * demovido desde PRP multi-agent 01). Cada entrada se siembra perezosamente
 * con el model/effort DECLARADO del agente (agents.json, o el fallback env
 * del agente por defecto) la primera vez que se toca; `/model`/`/effort`
 * mutan solo la entrada del agente activo en esa conversación.
 */
const overridesByAgent = new Map<string, { model: string; effort: string }>()

function ensureOverrides(agent: AgentProfile): { model: string; effort: string } {
  let o = overridesByAgent.get(agent.id)
  if (!o) {
    o = { model: agent.model, effort: agent.effort }
    overridesByAgent.set(agent.id, o)
  }
  return o
}

export function getOverrides(agent: AgentProfile): { model: string; effort: string } {
  return { ...ensureOverrides(agent) }
}

/**
 * Busca contra el catálogo FUSIONADO (curado + lo último descubierto en
 * cache — lectura síncrona, sin red), no solo lo curado: así `/model
 * opus-5` (o el siguiente modelo que salga) resuelve el mismo día que
 * Anthropic lo publica, sin esperar a que alguien lo cure a mano.
 */
export function resolveModel(input: string): ModelEntry | null {
  const q = input.trim().toLowerCase()
  const catalog = getModelCatalogSync().models
  return (
    catalog.find((m) => m.value === q) ??
    catalog.find((m) => m.displayName.toLowerCase() === q) ??
    catalog.find((m) => m.value.includes(q) || m.displayName.toLowerCase().includes(q)) ??
    null
  )
}

export function setModel(agent: AgentProfile, value: string): void {
  ensureOverrides(agent).model = value
}

export function setEffort(agent: AgentProfile, value: string): void {
  ensureOverrides(agent).effort = value
}

/** "/effort default" vuelve al esfuerzo DECLARADO de este agente (no a un env global). */
export function resetEffort(agent: AgentProfile): void {
  ensureOverrides(agent).effort = agent.effort
}

/**
 * Comandos inline que el daemon resuelve SIN invocar al agente:
 * `/model`, `/effort`, `/agents`, `/use <id>`. Devuelve la secuencia de
 * eventos SSE a emitir, o null si no es un comando.
 *
 * `locale` es el de quien escribe (ver ../i18n.ts). `agent` es el agente
 * ACTUALMENTE resuelto para este chatKey (ver engine.ts) — /model y /effort
 * quedan acotados a él. `pinKey` es el chatKey base (sin el sufijo de agente
 * que Telegram compone — ver ../sessions/agent-pin.ts) donde /use persiste la
 * selección para turnos futuros de esta conversación.
 */
export function tryInlineCommand(
  message: string,
  locale: Locale,
  pinKey: string,
  agent: AgentProfile,
): AppSseEvent[] | null {
  const trimmed = message.trim()
  if (!trimmed.startsWith('/')) return null
  const [cmd, ...rest] = trimmed.split(/\s+/)
  const arg = rest.join(' ')
  const t = messages(locale)
  const overrides = getOverrides(agent)

  if (cmd === '/model') {
    if (!arg) {
      const catalog = getModelCatalogSync().models
      const list = catalog.map((e) => `- \`${e.value}\` — ${e.displayName}${e.value === overrides.model ? t.modelActiveSuffix : ''}`).join('\n')
      return [{ type: 'result', text: t.modelsAvailable(list) }]
    }
    const entry = resolveModel(arg)
    if (!entry) {
      return [{ type: 'result', text: t.modelUnknown(arg) }]
    }
    setModel(agent, entry.value)
    return [
      { type: 'model_changed', model: entry.value, display: entry.displayName, resolved: entry.value },
      { type: 'result', text: t.modelChanged(entry.displayName, entry.value) },
    ]
  }

  if (cmd === '/effort') {
    if (!arg) {
      const list = EFFORTS.map((e) => `- \`${e.value}\`${e.value === overrides.effort ? t.effortActiveSuffix : ''} — ${effortDescription(e.value, locale)}`).join('\n')
      return [{ type: 'result', text: t.effortsAvailable(list) }]
    }
    if (arg === 'default') {
      resetEffort(agent)
      return [
        { type: 'effort_changed', effort: agent.effort },
        { type: 'result', text: t.effortReset(agent.effort) },
      ]
    }
    const entry = EFFORTS.find((e) => e.value === arg.toLowerCase())
    if (!entry) {
      return [{ type: 'result', text: t.effortInvalid(arg) }]
    }
    setEffort(agent, entry.value)
    return [
      { type: 'effort_changed', effort: entry.value },
      { type: 'result', text: t.effortChanged(entry.displayName) },
    ]
  }

  if (cmd === '/agents') {
    const list = registry.list()
      .map((a) => `- \`${a.id}\` — ${a.name}${a.id === agent.id ? t.agentActiveSuffix : ''}${a.description ? `: ${a.description}` : ''}`)
      .join('\n')
    return [{ type: 'result', text: t.agentsAvailable(list) }]
  }

  if (cmd === '/use') {
    if (!arg || !registry.exists(arg)) {
      return [{ type: 'result', text: t.agentUnknown(arg) }]
    }
    agentPinStore.set(pinKey, arg)
    const target = registry.resolve(arg)
    return [{ type: 'result', text: t.agentSwitched(target.name, target.id) }]
  }

  return null
}
