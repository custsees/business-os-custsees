'use client'

import { useTranslations } from 'next-intl'
import { FileText } from 'lucide-react'

/**
 * Statements. The upload dropzone, pipeline-stage list, search and detail modal
 * land here in PRP 06 — this PRP builds the shell they mount into, so the view
 * exists (and is linkable) with an honest placeholder rather than being absent
 * from the rail until then.
 */
export function DocumentosView() {
  const t = useTranslations('finances.rail')
  return (
    <div className="flex h-full min-h-[240px] flex-col items-center justify-center gap-2 text-center">
      <FileText size={26} className="text-muted" />
      <p className="text-sm font-medium text-foreground/80">{t('documentosSoonTitle')}</p>
      <p className="text-xs text-muted max-w-sm leading-snug">{t('documentosSoonBody')}</p>
    </div>
  )
}
