'use client'

import { useMemo, useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { shortDate } from '../../lib/format'
import type { DeckActivityDay } from '../../types'

const RANGES = [30, 90] as const

// Actividad en el tiempo: conversaciones + tareas completadas + corridas de
// cron por día. Colores desde los tokens del tema (funciona en light y dark).
export function ActivityChart({ activity }: { activity: DeckActivityDay[] }) {
  const t = useTranslations('deck.home')
  const locale = useLocale()
  const [range, setRange] = useState<(typeof RANGES)[number]>(30)

  const data = useMemo(() => activity.slice(-range), [activity, range])
  const empty = data.every((d) => d.conversations === 0 && d.cronRuns === 0 && d.tasksCompleted === 0)

  return (
    <section className="deck-card deck-fade-in flex min-h-[260px] flex-col p-4" aria-label={t('activityTitle')}>
      <div className="mb-2 flex items-center gap-2">
        <h2 className="deck-card-title">{t('activityTitle')}</h2>
        <div className="ml-auto flex gap-1">
          {RANGES.map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRange(r)}
              className={`deck-chip-btn ${range === r ? 'deck-chip-btn-active' : ''}`}
            >
              {t('rangeDays', { days: r })}
            </button>
          ))}
        </div>
      </div>
      {empty ? (
        <div className="flex flex-1 items-center justify-center text-xs text-muted">{t('activityEmpty')}</div>
      ) : (
        <div className="min-h-[200px] flex-1">
          {/* minHeight: belt-and-suspenders for a real bug seen live (PRP-07
              QA) — this chart's flex-1 wrapper sits one level deeper (inside
              HomeView's md:col-span-2 div) than every other deck chart's, and
              percentage height="100%" resolved to 0 there even though the
              wrapper itself measured a real height. minHeight forces a floor
              regardless of what the percentage chain resolves to. */}
          <ResponsiveContainer width="100%" height="100%" minHeight={200}>
            <AreaChart data={data} margin={{ top: 4, right: 4, bottom: 0, left: -22 }}>
              <defs>
                <linearGradient id="deckConv" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--primary)" stopOpacity={0.45} />
                  <stop offset="100%" stopColor="var(--primary)" stopOpacity={0.02} />
                </linearGradient>
                <linearGradient id="deckTasks" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--success)" stopOpacity={0.4} />
                  <stop offset="100%" stopColor="var(--success)" stopOpacity={0.02} />
                </linearGradient>
                <linearGradient id="deckCron" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--warning)" stopOpacity={0.3} />
                  <stop offset="100%" stopColor="var(--warning)" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke="var(--border-subtle)" vertical={false} />
              <XAxis
                dataKey="date"
                tickFormatter={(d: string) => shortDate(d, locale)}
                tick={{ fill: 'var(--muted)', fontSize: 10 }}
                tickLine={false}
                axisLine={{ stroke: 'var(--border-subtle)' }}
                minTickGap={28}
              />
              <YAxis tick={{ fill: 'var(--muted)', fontSize: 10 }} tickLine={false} axisLine={false} allowDecimals={false} />
              <Tooltip
                contentStyle={{
                  background: 'var(--card)',
                  border: '1px solid var(--border)',
                  borderRadius: 10,
                  fontSize: 11,
                  color: 'var(--foreground)',
                }}
                labelStyle={{ color: 'var(--muted)' }}
                labelFormatter={(d) => shortDate(String(d), locale)}
              />
              <Area type="monotone" dataKey="conversations" name={t('seriesConversations')} stroke="var(--primary)" strokeWidth={1.8} fill="url(#deckConv)" stackId="a" />
              <Area type="monotone" dataKey="tasksCompleted" name={t('seriesTasks')} stroke="var(--success)" strokeWidth={1.5} fill="url(#deckTasks)" stackId="a" />
              <Area type="monotone" dataKey="cronRuns" name={t('seriesCronRuns')} stroke="var(--warning)" strokeWidth={1.2} fill="url(#deckCron)" stackId="a" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
      <div className="mt-2 flex flex-wrap gap-3 text-[10px] text-muted">
        <span className="deck-legend" style={{ ['--legend' as string]: 'var(--primary)' }}>{t('seriesConversations')}</span>
        <span className="deck-legend" style={{ ['--legend' as string]: 'var(--success)' }}>{t('seriesTasks')}</span>
        <span className="deck-legend" style={{ ['--legend' as string]: 'var(--warning)' }}>{t('seriesCronRuns')}</span>
      </div>
    </section>
  )
}
