'use client'

import { useTranslations } from 'next-intl'
import { DayAtAGlance } from './DayAtAGlance'

/** `/mission-control`'s top-level shell (mission-control epic, PRP 02).
 * PRP 03 appends the task board + filters below the glance bento; PRP 04
 * appends the real in-progress board tasks section after that. */
export function MissionControlShell() {
  const t = useTranslations('missionControl')

  return (
    <div className="h-full overflow-y-auto scrollbar-thin scrollbar-thumb-border/80 scrollbar-track-transparent">
      <div className="mx-auto max-w-6xl px-4 py-6 md:px-6 md:py-8">
        <header>
          <h1 className="text-lg font-semibold tracking-[-0.01em] text-foreground">{t('title')}</h1>
          <p className="mt-1 text-sm text-muted">{t('subtitle')}</p>
          <p className="mt-1 text-[11px] text-muted/70">{t('fixtureNotice')}</p>
        </header>

        <div className="mt-6">
          <DayAtAGlance />
        </div>
      </div>
    </div>
  )
}
