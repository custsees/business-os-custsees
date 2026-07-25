import type { DeckActivityDay } from '../types'

/**
 * Heatmap estilo GitHub — construcción pura (sin i18n adentro). `series`
 * selecciona qué campo de DeckActivityDay se visualiza: la escala de color se
 * relativiza a la serie elegida, no a un máximo global fijo.
 */
export type HeatmapSeries = 'all' | 'conversations' | 'tasksCompleted' | 'cronRuns'

export interface HeatmapCell {
  date: string
  value: number
  /** 0 (sin actividad) a 4 (máxima intensidad relativa a la serie visible). */
  level: 0 | 1 | 2 | 3 | 4
}

export type HeatmapWeek = (HeatmapCell | null)[]

function valueFor(day: DeckActivityDay, series: HeatmapSeries): number {
  if (series === 'all') return day.conversations + day.tasksCompleted + day.cronRuns
  return day[series]
}

function levelFor(value: number, max: number): HeatmapCell['level'] {
  if (value <= 0 || max <= 0) return 0
  const ratio = value / max
  if (ratio > 0.75) return 4
  if (ratio > 0.5) return 3
  if (ratio > 0.25) return 2
  return 1
}

/**
 * Agrupa `activity` (ya ordenada ascendente por fecha, sin huecos — ver
 * buildActivitySeries) en semanas domingo-sábado, con `null` de relleno en la
 * primera/última semana para alinear la rejilla.
 */
export function buildHeatmapWeeks(activity: DeckActivityDay[], series: HeatmapSeries): HeatmapWeek[] {
  if (activity.length === 0) return []
  const max = Math.max(...activity.map((d) => valueFor(d, series)), 1)
  const cells: HeatmapCell[] = activity.map((d) => {
    const value = valueFor(d, series)
    return { date: d.date, value, level: levelFor(value, max) }
  })

  const firstWeekday = new Date(`${cells[0].date}T00:00:00Z`).getUTCDay()
  const weeks: HeatmapWeek[] = []
  let current: HeatmapWeek = new Array(firstWeekday).fill(null)
  for (const cell of cells) {
    current.push(cell)
    if (current.length === 7) {
      weeks.push(current)
      current = []
    }
  }
  if (current.length > 0) {
    while (current.length < 7) current.push(null)
    weeks.push(current)
  }
  return weeks
}
