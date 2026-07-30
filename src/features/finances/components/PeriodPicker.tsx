'use client'

import { useState } from 'react'
import { useTranslations } from 'next-intl'
import { CalendarRange, Check } from 'lucide-react'
import {
  selectableYears, type FinancePeriod,
} from '../lib/period-client'
import type { FinanceRange } from '../types/finances'

/**
 * Period selector (PRP 23) — rolling windows, calendar years, calendar months.
 *
 * The rolling buttons stay exactly where they were and keep working; the
 * calendar options hang off a single "period" button beside them. That ordering
 * is deliberate: `/finanzas` still defaults to 30 days, and someone who never
 * cared about calendar periods should not have to learn a new control to keep
 * seeing the page they had.
 */

const ROLLING: { id: FinanceRange; label: string; word: string }[] = [
  { id: '30d', label: '30D', word: 'days30' },
  { id: '3m', label: '3M', word: 'months3' },
  { id: '6m', label: '6M', word: 'months6' },
  { id: '12m', label: '12M', word: 'months12' },
]

export function PeriodPicker({ value, onChange, firstMovement, today }: {
  value: FinancePeriod
  onChange: (p: FinancePeriod) => void
  /** Earliest movement in the ledger — bounds the year list. */
  firstMovement: string | null
  today: string
}) {
  const t = useTranslations('finances')
  const [open, setOpen] = useState(false)
  const years = selectableYears(firstMovement, today)
  const thisYear = Number(today.slice(0, 4))

  const pick = (p: FinancePeriod) => {
    onChange(p)
    setOpen(false)
  }

  return (
    <div className="flex items-center gap-1.5">
      <div className="flex gap-0.5 rounded-lg bg-card p-0.5">
        {ROLLING.map((r) => {
          const active = value.kind === 'rolling' && value.range === r.id
          return (
            <button
              key={r.id}
              onClick={() => onChange({ kind: 'rolling', range: r.id })}
              className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors ${
                active ? 'bg-primary/20 text-primary' : 'text-muted hover:text-foreground'
              }`}
              title={t(`ranges.${r.word}`)}
            >
              {r.label}
            </button>
          )
        })}
      </div>

      <div className="relative">
        <button
          onClick={() => setOpen((o) => !o)}
          className={`nav-item text-[11px] border border-border-subtle px-2.5 py-1 rounded-lg ${
            value.kind !== 'rolling' ? 'text-primary border-primary/40' : ''
          }`}
          aria-expanded={open}
          title={t('period.pick')}
        >
          <CalendarRange size={13} />
          <span className="hidden sm:inline">{periodLabel(value, t)}</span>
        </button>

        {open && (
          <>
            {/* Click-away. A period change refetches the whole page, so an
                accidental dismissal is cheaper than an accidental selection. */}
            <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
            <div className="absolute right-0 z-50 mt-1 w-56 rounded-xl border border-border-subtle bg-surface p-1.5 shadow-lg">
              <p className="px-2 pt-1 pb-1.5 text-[10px] uppercase tracking-widest text-muted font-semibold">
                {t('period.years')}
              </p>
              {years.map((y) => (
                <Option
                  key={y}
                  label={String(y)}
                  hint={y === thisYear ? t('period.soFar') : undefined}
                  active={value.kind === 'year' && value.year === y}
                  onClick={() => pick({ kind: 'year', year: y })}
                />
              ))}
              <p className="px-2 pt-2 pb-1.5 text-[10px] uppercase tracking-widest text-muted font-semibold">
                {t('period.months')}
              </p>
              <div className="grid grid-cols-3 gap-0.5 px-1 pb-1">
                {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => {
                  const active = value.kind === 'month' && value.month === m && value.year === thisYear
                  const future = m > Number(today.slice(5, 7))
                  return (
                    <button
                      key={m}
                      disabled={future}
                      onClick={() => pick({ kind: 'month', year: thisYear, month: m })}
                      className={`rounded-md px-1 py-1 text-[11px] transition-colors disabled:opacity-30 ${
                        active ? 'bg-primary/20 text-primary' : 'text-muted hover:text-foreground hover:bg-card'
                      }`}
                    >
                      {t(`period.monthShort.${m}`)}
                    </button>
                  )
                })}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  )
}

function Option({ label, hint, active, onClick }: {
  label: string; hint?: string; active: boolean; onClick: () => void
}) {
  return (
    <button
      onClick={onClick}
      className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition-colors ${
        active ? 'bg-primary/15 text-primary' : 'text-foreground/85 hover:bg-card'
      }`}
    >
      <span className="flex-1">{label}</span>
      {hint && <span className="text-[10px] text-muted">{hint}</span>}
      {active && <Check size={12} />}
    </button>
  )
}

/** Short human label for the current period. */
export function periodLabel(p: FinancePeriod, t: (key: string, values?: Record<string, string | number>) => string): string {
  switch (p.kind) {
    case 'year': return String(p.year)
    case 'month': return `${t(`period.monthShort.${p.month}`)} ${p.year}`
    case 'custom': return `${p.from} → ${p.to}`
    default: return t(`ranges.${{ '30d': 'days30', '3m': 'months3', '6m': 'months6', '12m': 'months12' }[p.range]}`)
  }
}
