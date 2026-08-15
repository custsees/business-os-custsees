'use client'

import { useTranslations } from 'next-intl'
import { FlaskConical } from 'lucide-react'
import { useDemoMode } from '@/shared/hooks/useDemoMode'

/**
 * The shared demo-mode disclosure (demo-mode epic, PRP 01) — every
 * participating surface renders this instead of its own "Demo" chip.
 * Reads `useDemoMode()` itself and renders nothing while demo is off, so
 * callers never need `{demo && <DemoBadge />}` — one fewer place to get the
 * condition wrong across 8 surfaces.
 *
 * `chip` is the default: a small pill for page headers, matching the Deck's
 * pre-existing `.deck-chip-demo` look (PRP 03 retires that copy in favor of
 * this one). `block` is the stronger, harder-to-miss treatment PRP 06 uses
 * on `/finanzas` — the one surface where mistaking invented numbers for real
 * ones is a genuinely bad outcome, not just a cosmetic slip.
 */
export function DemoBadge({ variant = 'chip' }: { variant?: 'chip' | 'block' }) {
  const { demo } = useDemoMode()
  const t = useTranslations('common.demo')

  if (!demo) return null

  if (variant === 'block') {
    return (
      <div className="demo-badge-block" role="status">
        <FlaskConical className="size-4 shrink-0" aria-hidden="true" />
        <span>{t('hint')}</span>
      </div>
    )
  }

  return (
    <span className="demo-badge-chip" title={t('hint')}>
      <FlaskConical className="size-3" aria-hidden="true" />
      {t('badge')}
    </span>
  )
}
