'use client'

import Link from 'next/link'
import { useLocale, useTranslations } from 'next-intl'
import { Gauge, ArrowRight } from 'lucide-react'
import { useDeckUsage } from '../../hooks/useDeckUsage'
import { formatUsd } from '../../lib/format'

const PREFERRED_WINDOW_ORDER = ['seven_day', 'five_hour', 'seven_day_opus', 'seven_day_sonnet']

const REASON_KEY: Record<string, string> = {
  'no-subscription': 'reasonNoSubscription',
  'sdk-unsupported': 'reasonSdkUnsupported',
  'probe-failed': 'reasonProbeFailed',
}

function utilizationColor(pct: number): string {
  if (pct >= 90) return 'bg-red-500'
  if (pct >= 70) return 'bg-amber-500'
  return 'bg-emerald-500'
}

/**
 * Tira compacta de Consumo en el Home del Deck (PRP 27) — la ventana de cupo
 * más relevante + el costo-equivalente de la semana, con enlace a la vista
 * completa. Se auto-alimenta (no es parte de DeckOverview): el consumo tiene
 * su propia ventana temporal (7d fijo aquí), distinta de la del resto del Home.
 */
export function UsageStrip() {
  const t = useTranslations('deck.home')
  const tUsage = useTranslations('deck.usage')
  const locale = useLocale()
  const { data } = useDeckUsage(7)

  if (!data) return null

  const headline = data.limits?.available
    ? PREFERRED_WINDOW_ORDER.map((key) => data.limits!.rateLimits.find((w) => w.window === key)).find(Boolean)
    : undefined

  return (
    <Link
      href="/deck?view=usage"
      className="deck-card deck-fade-in group flex items-center gap-4 p-4 transition-colors hover:bg-card-hover"
    >
      <div className="deck-stat-icon shrink-0">
        <Gauge className="size-4" aria-hidden="true" />
      </div>
      <div className="min-w-0 flex-1">
        <div className="mb-1 flex items-center justify-between gap-2">
          <span className="text-[11px] text-muted">{t('usageStripTitle')}</span>
          <span className="text-[11px] text-muted opacity-0 transition-opacity group-hover:opacity-100">
            {t('usageStripDetail')} <ArrowRight className="inline size-3" />
          </span>
        </div>
        {headline ? (
          <div className="flex items-center gap-2">
            <div className="h-1.5 w-24 shrink-0 overflow-hidden rounded-full bg-card-hover">
              <div
                className={`h-full rounded-full ${utilizationColor(headline.utilization ?? 0)}`}
                style={{ width: `${Math.min(100, Math.max(0, headline.utilization ?? 0))}%` }}
              />
            </div>
            <span className="text-xs text-foreground/85">
              {/* headline solo puede ser uno de PREFERRED_WINDOW_ORDER, todas con copy propia */}
              {tUsage(`windows.${headline.window as 'seven_day' | 'five_hour' | 'seven_day_opus' | 'seven_day_sonnet'}`)}
              {' · '}
              {Math.round(headline.utilization ?? 0)}%
            </span>
          </div>
        ) : (
          <span className="text-xs text-muted">
            {data.limits?.available === false && data.limits.reason
              ? tUsage(REASON_KEY[data.limits.reason])
              : t('usageStripUnavailable')}
          </span>
        )}
        <div className="mt-1 text-[11px] text-muted">
          {t('usageStripCost', { cost: formatUsd(data.totals.costUsdEquivalent, locale) })}
        </div>
      </div>
    </Link>
  )
}
