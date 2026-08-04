'use client'

import { Search } from 'lucide-react'
import { useTranslations } from 'next-intl'

interface BoardSearchProps {
  value: string
  onChange: (value: string) => void
}

/** Dims non-matches instead of filtering, so the grid never reflows
 * (chart-spec §9). The actual dimming set is computed by the parent — this
 * is just the input. */
export function BoardSearch({ value, onChange }: BoardSearchProps) {
  const t = useTranslations('autonomy.board')
  return (
    <div className="relative w-full max-w-xs">
      <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted/60" aria-hidden="true" />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={t('searchPlaceholder')}
        aria-label={t('searchPlaceholder')}
        className="w-full rounded-lg border border-border-subtle bg-card pl-8 pr-3 py-1.5 text-xs text-foreground placeholder:text-muted/60 focus:outline-none focus:ring-2 focus:ring-primary/40"
      />
    </div>
  )
}
