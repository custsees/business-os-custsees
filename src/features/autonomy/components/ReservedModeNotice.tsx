'use client'

import { useTranslations } from 'next-intl'
import { Lock } from 'lucide-react'

/**
 * Shown when installation_modules.autonomy.mode === 'family' — a reserved,
 * documented, NOT-built variant (epic README D4/PRP 01). Never render an
 * empty board for a mode that has no content; say so explicitly.
 */
export function ReservedModeNotice() {
  const t = useTranslations('autonomy')

  return (
    <div className="flex h-full min-h-[60vh] flex-col items-center justify-center gap-3 p-8 text-center">
      <Lock className="size-8 text-muted/60" aria-hidden="true" />
      <h1 className="text-sm font-semibold text-foreground">{t('reservedMode.title')}</h1>
      <p className="max-w-md text-sm text-muted">{t('reservedMode.body')}</p>
    </div>
  )
}
