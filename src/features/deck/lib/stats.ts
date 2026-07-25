import type { DeckActivityDay, DeckStreak } from '../types'

/**
 * Agregación por día para el Command Deck — funciones puras (testeables sin
 * Supabase). Todas las fechas se clavean YYYY-MM-DD en la zona horaria de la
 * instalación (CRON_TZ): un evento a las 23:50 locales cuenta en SU día local,
 * no en el día UTC.
 */

export function dayKeyInTz(iso: string, timeZone: string): string | null {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return null
  // en-CA formatea YYYY-MM-DD directamente.
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d)
}

function shiftDayKey(key: string, days: number): string {
  const [y, m, d] = key.split('-').map(Number)
  const date = new Date(Date.UTC(y, m - 1, d + days))
  return date.toISOString().slice(0, 10)
}

export interface ActivityInputs {
  /** created_at + source de cada fila de conversations en el rango. */
  conversations: Array<{ createdAt: string; source: string }>
  /** completed_at de tasks completadas en el rango. */
  tasksCompleted: string[]
}

/** Serie continua de `days` días terminando en `todayKey` (huecos en 0 — las gráficas no saltan días). */
export function buildActivitySeries(inputs: ActivityInputs, todayKey: string, days: number, timeZone: string): DeckActivityDay[] {
  const byDay = new Map<string, DeckActivityDay>()
  const startKey = shiftDayKey(todayKey, -(days - 1))
  for (let i = 0; i < days; i++) {
    const date = shiftDayKey(startKey, i)
    byDay.set(date, { date, conversations: 0, cronRuns: 0, tasksCompleted: 0 })
  }
  for (const conv of inputs.conversations) {
    const key = dayKeyInTz(conv.createdAt, timeZone)
    const day = key ? byDay.get(key) : undefined
    if (!day) continue
    if (conv.source === 'cron') day.cronRuns += 1
    else day.conversations += 1
  }
  for (const iso of inputs.tasksCompleted) {
    const key = dayKeyInTz(iso, timeZone)
    const day = key ? byDay.get(key) : undefined
    if (day) day.tasksCompleted += 1
  }
  return [...byDay.values()]
}

/**
 * Racha = días consecutivos con actividad humana (conversaciones o tareas —
 * los cron runs NO cuentan: una racha que se mantiene sola no es una racha).
 * `current` tolera que hoy aún no tenga actividad (la racha "sigue viva" hasta
 * que un día completo quede vacío).
 */
export function computeStreak(activity: DeckActivityDay[], todayKey: string): DeckStreak {
  const active = new Set(
    activity.filter((d) => d.conversations > 0 || d.tasksCompleted > 0).map((d) => d.date),
  )
  let current = 0
  let cursor = active.has(todayKey) ? todayKey : shiftDayKey(todayKey, -1)
  while (active.has(cursor)) {
    current += 1
    cursor = shiftDayKey(cursor, -1)
  }
  let best = 0
  let run = 0
  let prev: string | null = null
  for (const date of [...active].sort()) {
    run = prev !== null && shiftDayKey(prev, 1) === date ? run + 1 : 1
    if (run > best) best = run
    prev = date
  }
  return { current, best: Math.max(best, current) }
}

/** Conteo por `source` de conversations (web, cron, telegram…), descendente. */
export function countBySource(conversations: Array<{ source: string }>): Array<{ source: string; count: number }> {
  const counts = new Map<string, number>()
  for (const { source } of conversations) {
    counts.set(source, (counts.get(source) ?? 0) + 1)
  }
  return [...counts.entries()].map(([source, count]) => ({ source, count })).sort((a, b) => b.count - a.count)
}
