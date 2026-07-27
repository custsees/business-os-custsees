'use client'

import { formatCurrency } from '@/lib/format/currency'
import { formatDate } from '@/lib/format/date'
import type { Locale } from '@/i18n/config'

/**
 * Helpers shared by the `/finanzas` views (PRP 05). Lifted verbatim out of the
 * old single-file page so the split is a MOVE — if these had been rewritten on
 * the way out, every number on the page would need re-verifying against `main`.
 */

export const SECTION_TITLE =
  'text-xs uppercase tracking-widest text-muted font-semibold flex items-center gap-2'

/** `currency` is required on purpose: the old `= 'MXN'` default is how MXN
 *  stopped being configuration and became an assumption (PRP 02). */
export function fmt(n: number, locale: Locale, currency: string) {
  return formatCurrency(n, locale, currency)
}

export function fmtDate(iso: string, locale: Locale) {
  return formatDate(new Date(`${iso}T12:00:00`), locale, { day: 'numeric', month: 'short' })
}

export function EmptyHint({ title, body }: { title: string; body: string }) {
  return (
    <div className="rounded-xl border border-dashed border-border-subtle p-3">
      <p className="text-xs font-medium text-foreground/80">{title}</p>
      <p className="text-[11px] text-muted mt-1 leading-snug">{body}</p>
    </div>
  )
}
