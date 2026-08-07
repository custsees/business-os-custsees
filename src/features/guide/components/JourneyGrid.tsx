'use client'

import { useTranslations } from 'next-intl'
import { useAuth } from '@/hooks/useAuth'
import { useModules } from '@/shared/hooks/useModules'
import { JOURNEYS } from '../data/journeys'
import { JourneyCard } from './JourneyCard'

/** A journey whose `requiresRole` excludes the current role is hidden
 * entirely (this repo's "absent, not forbidden" convention) — a `member`
 * never sees a locked "Hire a blueprint" card, since there is nothing they
 * could ever unlock. A module-gated journey the role CAN reach renders
 * locked instead, with a hint (and, for owner, a link) to turn it on. */
export function JourneyGrid() {
  const t = useTranslations('guide.journeys')
  const { role } = useAuth()
  const { isEnabled } = useModules()

  const visible = JOURNEYS.filter((j) => !j.requiresRole || j.requiresRole.includes(role))

  return (
    <section>
      <h2 className="text-sm font-semibold text-foreground">{t('title')}</h2>
      <p className="mt-1 text-xs text-muted">{t('subtitle')}</p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        {visible.map((journey) => (
          <JourneyCard
            key={journey.id}
            journey={journey}
            moduleEnabled={journey.requiresModule === null || isEnabled(journey.requiresModule)}
            canLinkSettings={role === 'owner'}
          />
        ))}
      </div>
    </section>
  )
}
