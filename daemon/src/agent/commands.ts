import { config } from '../config.js'
import type { AppSseEvent } from './translate.js'
import { messages, type Locale } from '../i18n.js'

export interface ModelEntry {
  value: string
  displayName: string
  supportsEffort?: boolean
}

export const MODELS: ModelEntry[] = [
  { value: 'claude-opus-4-8', displayName: 'Opus 4.8', supportsEffort: true },
  { value: 'claude-fable-5', displayName: 'Fable 5', supportsEffort: true },
  { value: 'claude-sonnet-5', displayName: 'Sonnet 5', supportsEffort: true },
  { value: 'claude-haiku-4-5', displayName: 'Haiku 4.5', supportsEffort: false },
]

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

// Overrides globales del daemon (coincide con la UX del picker: un modelo activo)
let currentModel = config.AGENT_MODEL
let currentEffort = config.AGENT_EFFORT

export function getOverrides(): { model: string; effort: string } {
  return { model: currentModel, effort: currentEffort }
}

export function resolveModel(input: string): ModelEntry | null {
  const q = input.trim().toLowerCase()
  return (
    MODELS.find((m) => m.value === q) ??
    MODELS.find((m) => m.displayName.toLowerCase() === q) ??
    MODELS.find((m) => m.value.includes(q) || m.displayName.toLowerCase().includes(q)) ??
    null
  )
}

export function setModel(value: string): void {
  currentModel = value
}

export function setEffort(value: string): void {
  currentEffort = value
}

/**
 * Comandos inline que el daemon resuelve SIN invocar al agente:
 * `/model <nombre>`, `/model`, `/effort <nivel|default>`, `/effort`.
 * Devuelve la secuencia de eventos SSE a emitir, o null si no es un comando.
 * `locale` es el de quien escribe el turno (ver ../i18n.ts) — resuelto por el
 * caller (chat.ts), nunca adivinado aquí.
 */
export function tryInlineCommand(message: string, locale: Locale): AppSseEvent[] | null {
  const trimmed = message.trim()
  if (!trimmed.startsWith('/')) return null
  const [cmd, ...rest] = trimmed.split(/\s+/)
  const arg = rest.join(' ')
  const t = messages(locale)

  if (cmd === '/model') {
    if (!arg) {
      const list = MODELS.map((e) => `- \`${e.value}\` — ${e.displayName}${e.value === currentModel ? t.modelActiveSuffix : ''}`).join('\n')
      return [{ type: 'result', text: t.modelsAvailable(list) }]
    }
    const entry = resolveModel(arg)
    if (!entry) {
      return [{ type: 'result', text: t.modelUnknown(arg) }]
    }
    setModel(entry.value)
    return [
      { type: 'model_changed', model: entry.value, display: entry.displayName, resolved: entry.value },
      { type: 'result', text: t.modelChanged(entry.displayName, entry.value) },
    ]
  }

  if (cmd === '/effort') {
    if (!arg) {
      const list = EFFORTS.map((e) => `- \`${e.value}\`${e.value === currentEffort ? t.effortActiveSuffix : ''} — ${effortDescription(e.value, locale)}`).join('\n')
      return [{ type: 'result', text: t.effortsAvailable(list) }]
    }
    if (arg === 'default') {
      setEffort(config.AGENT_EFFORT)
      return [
        { type: 'effort_changed', effort: config.AGENT_EFFORT },
        { type: 'result', text: t.effortReset(config.AGENT_EFFORT) },
      ]
    }
    const entry = EFFORTS.find((e) => e.value === arg.toLowerCase())
    if (!entry) {
      return [{ type: 'result', text: t.effortInvalid(arg) }]
    }
    setEffort(entry.value)
    return [
      { type: 'effort_changed', effort: entry.value },
      { type: 'result', text: t.effortChanged(entry.displayName) },
    ]
  }

  return null
}
