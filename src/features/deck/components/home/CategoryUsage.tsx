'use client'

import { useMemo, useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { compactNumber } from '../../lib/format'
import type { DeckOverview } from '../../types'

type Axis = 'agent' | 'connections' | 'tool' | 'source'
const AXES: Axis[] = ['agent', 'connections', 'tool', 'source']
const TOP_N = 8

/** Recorta el prefijo MCP para mostrar nombres de tool legibles. */
function toolLabel(tool: string): string {
  return tool.replace(/^mcp__business-os__/, '')
}

// Uso por categoría con selector de eje: por agente / por tool / por origen.
export function CategoryUsage({ overview }: { overview: DeckOverview }) {
  const t = useTranslations('deck.home')
  const locale = useLocale()
  const [axis, setAxis] = useState<Axis>('agent')

  const data = useMemo(() => {
    const inv = overview.inventory
    if (axis === 'source') {
      return overview.sourceUsage.slice(0, TOP_N).map((s) => ({ name: s.source, count: s.count }))
    }
    if (!inv) return []
    if (axis === 'connections') {
      return inv.customActions
        .map((action) => ({ name: action.name, count: action.invocations }))
        .sort((a, b) => b.count - a.count)
        .slice(0, TOP_N)
    }
    if (axis === 'tool') {
      return inv.toolUsage.slice(0, TOP_N).map((u) => ({ name: toolLabel(u.tool), count: u.count }))
    }
    // agent: turnos de tools atribuidos por agente, con nombre legible de la flota.
    const byAgent = new Map<string, number>()
    for (const usage of inv.toolUsage) {
      for (const [agentId, count] of Object.entries(usage.byAgent)) {
        byAgent.set(agentId, (byAgent.get(agentId) ?? 0) + count)
      }
    }
    const nameOf = new Map(inv.agents.map((a) => [a.id, a.name] as const))
    return [...byAgent.entries()]
      .map(([id, count]) => ({ name: nameOf.get(id) ?? id, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, TOP_N)
  }, [overview, axis])

  return (
    <section className="deck-card deck-fade-in flex min-h-[240px] flex-col p-4" aria-label={t('categoriesTitle')}>
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <h2 className="deck-card-title">{t('categoriesTitle')}</h2>
        <div className="ml-auto flex gap-1">
          {AXES.map((a) => (
            <button
              key={a}
              type="button"
              onClick={() => setAxis(a)}
              className={`deck-chip-btn ${axis === a ? 'deck-chip-btn-active' : ''}`}
            >
              {t(`axis.${a}`)}
            </button>
          ))}
        </div>
      </div>
      {data.length === 0 ? (
        <div className="flex flex-1 items-center justify-center text-xs text-muted">{t('categoriesEmpty')}</div>
      ) : (
        <div className="min-h-[190px] flex-1">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} layout="vertical" margin={{ top: 0, right: 8, bottom: 0, left: 8 }}>
              <CartesianGrid stroke="var(--border-subtle)" horizontal={false} />
              <XAxis type="number" tick={{ fill: 'var(--muted)', fontSize: 10 }} tickLine={false} axisLine={false} allowDecimals={false} tickFormatter={(v: number) => compactNumber(v, locale)} />
              <YAxis type="category" dataKey="name" width={110} tick={{ fill: 'var(--foreground)', fontSize: 10 }} tickLine={false} axisLine={false} />
              <Tooltip
                cursor={{ fill: 'var(--card-hover)' }}
                contentStyle={{
                  background: 'var(--card)',
                  border: '1px solid var(--border)',
                  borderRadius: 10,
                  fontSize: 11,
                  color: 'var(--foreground)',
                }}
              />
              <Bar dataKey="count" name={t('axisCount')} fill="var(--primary)" radius={[0, 4, 4, 0]} barSize={14} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </section>
  )
}
