import { config } from '../config.js'
import type { AppSseEvent } from './translate.js'

export interface ModelEntry {
  value: string
  displayName: string
  description: string
  supportsEffort?: boolean
}

export const MODELS: ModelEntry[] = [
  { value: 'claude-opus-4-8', displayName: 'Opus 4.8', description: 'El más capaz para trabajo agéntico — por defecto', supportsEffort: true },
  { value: 'claude-fable-5', displayName: 'Fable 5', description: 'Máxima inteligencia (Claude 5) — turnos más largos y costo mayor', supportsEffort: true },
  { value: 'claude-sonnet-5', displayName: 'Sonnet 5', description: 'Rápido con calidad casi-Opus en código y agentes', supportsEffort: true },
  { value: 'claude-haiku-4-5', displayName: 'Haiku 4.5', description: 'El más rápido y económico para tareas simples', supportsEffort: false },
]

export interface EffortEntry {
  value: string
  displayName: string
  description: string
}

export const EFFORTS: EffortEntry[] = [
  { value: 'low', displayName: 'Low', description: 'Tareas cortas y sensibles a latencia' },
  { value: 'medium', displayName: 'Medium', description: 'Balance costo/calidad para trabajo rutinario' },
  { value: 'high', displayName: 'High', description: 'Por defecto — trabajo sensible a inteligencia' },
  { value: 'xhigh', displayName: 'X-High', description: 'Código y trabajo agéntico exigente' },
  { value: 'max', displayName: 'Max', description: 'Corrección por encima del costo' },
]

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
 */
export function tryInlineCommand(message: string): AppSseEvent[] | null {
  const trimmed = message.trim()
  if (!trimmed.startsWith('/')) return null
  const [cmd, ...rest] = trimmed.split(/\s+/)
  const arg = rest.join(' ')

  if (cmd === '/model') {
    if (!arg) {
      const list = MODELS.map((m) => `- \`${m.value}\` — ${m.displayName}${m.value === currentModel ? ' (activo)' : ''}`).join('\n')
      return [{ type: 'result', text: `Modelos disponibles:\n${list}\n\nUsa \`/model <nombre>\` para cambiar.` }]
    }
    const entry = resolveModel(arg)
    if (!entry) {
      return [{ type: 'result', text: `No conozco el modelo \`${arg}\`. Usa \`/model\` para ver la lista.` }]
    }
    setModel(entry.value)
    return [
      { type: 'model_changed', model: entry.value, display: entry.displayName, resolved: entry.value },
      { type: 'result', text: `Modelo cambiado a **${entry.displayName}** (\`${entry.value}\`).` },
    ]
  }

  if (cmd === '/effort') {
    if (!arg) {
      const list = EFFORTS.map((e) => `- \`${e.value}\`${e.value === currentEffort ? ' (activo)' : ''} — ${e.description}`).join('\n')
      return [{ type: 'result', text: `Niveles de esfuerzo:\n${list}\n\nUsa \`/effort <nivel>\` o \`/effort default\`.` }]
    }
    if (arg === 'default') {
      setEffort(config.AGENT_EFFORT)
      return [
        { type: 'effort_changed', effort: config.AGENT_EFFORT },
        { type: 'result', text: `Esfuerzo restablecido a **${config.AGENT_EFFORT}**.` },
      ]
    }
    const entry = EFFORTS.find((e) => e.value === arg.toLowerCase())
    if (!entry) {
      return [{ type: 'result', text: `Nivel \`${arg}\` inválido. Usa \`/effort\` para ver la lista.` }]
    }
    setEffort(entry.value)
    return [
      { type: 'effort_changed', effort: entry.value },
      { type: 'result', text: `Esfuerzo cambiado a **${entry.displayName}**.` },
    ]
  }

  return null
}
