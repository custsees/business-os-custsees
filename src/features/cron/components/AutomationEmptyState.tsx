'use client'

import { ListChecks, Plus } from 'lucide-react'
import { useTranslations } from 'next-intl'

interface AutomationEmptyStateProps {
  onCreate: () => void
}

export function AutomationEmptyState({ onCreate }: AutomationEmptyStateProps) {
  const t = useTranslations('ops.cronJobs.emptyHarness')

  return (
    <div className="deck-fade-in flex min-h-[240px] items-center justify-center">
      <div className="deck-card flex max-w-md flex-col items-center gap-4 px-8 py-10 text-center">
        <ListChecks className="size-7 text-primary" aria-hidden="true" />
        <div>
          <h2 className="text-sm font-semibold text-foreground">{t('title')}</h2>
          <p className="mt-1 text-xs leading-relaxed text-muted">{t('body')}</p>
        </div>
        <ol className="space-y-1 text-left text-xs text-muted">
          {[1, 2, 3].map((step) => <li key={step}>{t(`steps.${step}`)}</li>)}
        </ol>
        <button type="button" onClick={onCreate} className="btn-primary inline-flex items-center gap-1.5 text-xs">
          <Plus size={14} aria-hidden="true" />
          {t('cta')}
        </button>
      </div>
    </div>
  )
}
