'use client'

import { useMemo, useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { MessagesSquare, CheckCircle2, Clock3 } from 'lucide-react'
import { useDeckParams } from '../../hooks/useDeckParams'
import { buildHeatmapWeeks, type HeatmapSeries } from '../../lib/heatmap'
import type { DeckOverview } from '../../types'
import { EmptyCatalog } from '../library/EmptyCatalog'

const SERIES: HeatmapSeries[] = ['all', 'conversations', 'tasksCompleted', 'cronRuns']
const WEEKDAY_LABELS_KEYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const

export function TimelineView({ overview }: { overview: DeckOverview }) {
  const t = useTranslations('deck.timeline')
  const locale = useLocale()
  const { params, setParams } = useDeckParams()
  const series: HeatmapSeries = (SERIES as string[]).includes(params.get('series') ?? '')
    ? (params.get('series') as HeatmapSeries)
    : 'all'
  const [selectedDay, setSelectedDay] = useState<string | null>(null)

  const activity = overview.activity
  const weeks = useMemo(() => buildHeatmapWeeks(activity, series), [activity, series])
  const monthLabels = useMemo(() => {
    const fmt = new Intl.DateTimeFormat(locale, { month: 'short' })
    const labels: Array<{ weekIndex: number; label: string }> = []
    let lastMonth = ''
    weeks.forEach((week, i) => {
      const firstReal = week.find((c) => c !== null)
      if (!firstReal) return
      const month = fmt.format(new Date(`${firstReal.date}T00:00:00Z`))
      if (month !== lastMonth) {
        labels.push({ weekIndex: i, label: month })
        lastMonth = month
      }
    })
    return labels
  }, [weeks, locale])

  const dayInfo = useMemo(() => activity.find((d) => d.date === selectedDay) ?? null, [activity, selectedDay])
  const daySessions = useMemo(() => {
    if (!selectedDay || !overview.inventory) return []
    // Aproximación: compara el prefijo YYYY-MM-DD del timestamp UTC de la
    // sesión contra el día del heatmap (que ya viene en la zona horaria de la
    // instalación) — puede desalinearse por unas horas cerca de medianoche,
    // aceptable para un panel exploratorio.
    return overview.inventory.sessions.filter((s) => (s.lastAt ?? s.firstAt ?? '').startsWith(selectedDay))
  }, [selectedDay, overview.inventory])

  if (activity.every((d) => d.conversations === 0 && d.tasksCompleted === 0 && d.cronRuns === 0)) {
    return <EmptyCatalog message={t('empty')} />
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-1">
        {SERIES.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setParams({ series: s === 'all' ? null : s })}
            className={`deck-chip-btn ${series === s ? 'deck-chip-btn-active' : ''}`}
          >
            {t(`series.${s}`)}
          </button>
        ))}
      </div>

      <div className="deck-card deck-fade-in overflow-x-auto p-4">
        <div className="inline-flex flex-col gap-1">
          <div className="ml-6 flex gap-[3px]">
            {weeks.map((_, i) => {
              const label = monthLabels.find((m) => m.weekIndex === i)
              return (
                <div key={i} className="w-[13px] shrink-0 text-[9px] text-muted">
                  {label?.label ?? ''}
                </div>
              )
            })}
          </div>
          <div className="flex gap-1">
            <div className="flex flex-col gap-[3px] pr-1 pt-[3px]">
              {WEEKDAY_LABELS_KEYS.map((k, i) => (
                <div key={k} className="flex h-[13px] w-5 items-center justify-end text-[9px] text-muted">
                  {i % 2 === 1 ? t(`weekday.${k}`) : ''}
                </div>
              ))}
            </div>
            <div className="flex gap-[3px]">
              {weeks.map((week, wi) => (
                <div key={wi} className="flex flex-col gap-[3px]">
                  {week.map((cell, di) =>
                    cell ? (
                      <button
                        key={di}
                        type="button"
                        onClick={() => setSelectedDay(cell.date)}
                        className={`deck-heat-cell deck-heat-l${cell.level} ${selectedDay === cell.date ? 'deck-heat-selected' : ''}`}
                        title={`${cell.date}: ${cell.value}`}
                        aria-label={`${cell.date}: ${cell.value}`}
                      />
                    ) : (
                      <span key={di} className="deck-heat-cell" style={{ visibility: 'hidden' }} aria-hidden="true" />
                    ),
                  )}
                </div>
              ))}
            </div>
          </div>
          <div className="ml-6 mt-1 flex items-center gap-1 text-[9px] text-muted">
            <span>{t('less')}</span>
            {[0, 1, 2, 3, 4].map((l) => (
              <span key={l} className={`deck-heat-cell deck-heat-l${l}`} />
            ))}
            <span>{t('more')}</span>
          </div>
        </div>
      </div>

      {selectedDay && (
        <div className="deck-card deck-fade-in p-4">
          <h3 className="deck-card-title mb-2">{selectedDay}</h3>
          {dayInfo && (
            <div className="mb-3 flex flex-wrap gap-3 text-xs text-muted">
              <span className="inline-flex items-center gap-1">
                <MessagesSquare className="size-3.5 text-primary" aria-hidden="true" />
                {t('conversationsCount', { count: dayInfo.conversations })}
              </span>
              <span className="inline-flex items-center gap-1">
                <CheckCircle2 className="size-3.5" style={{ color: 'var(--success)' }} aria-hidden="true" />
                {t('tasksCount', { count: dayInfo.tasksCompleted })}
              </span>
              <span className="inline-flex items-center gap-1">
                <Clock3 className="size-3.5" style={{ color: 'var(--warning)' }} aria-hidden="true" />
                {t('cronCount', { count: dayInfo.cronRuns })}
              </span>
            </div>
          )}
          {daySessions.length === 0 ? (
            <p className="text-xs text-muted">{t('noSessionsThisDay')}</p>
          ) : (
            <ul className="space-y-1.5">
              {daySessions.map((s) => (
                <li key={s.sdkSessionId} className="flex items-center gap-2 text-xs">
                  <span className="deck-chip">{s.agentId ?? '—'}</span>
                  <span className="truncate text-foreground/80">{s.summary || s.firstPrompt}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}
