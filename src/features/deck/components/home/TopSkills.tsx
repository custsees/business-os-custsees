'use client'

import Link from 'next/link'
import { useLocale, useTranslations } from 'next-intl'
import { Zap } from 'lucide-react'
import { compactNumber, relativeTime } from '../../lib/format'
import type { DeckSkillInfo } from '../../types'

const TOP_N = 5

// Skills más usados — cada fila deep-linkea a su card en Capabilities → Skills.
export function TopSkills({ skills }: { skills: DeckSkillInfo[] }) {
  const t = useTranslations('deck.home')
  const locale = useLocale()
  const top = skills.slice(0, TOP_N)
  const max = Math.max(...top.map((s) => s.invocations), 1)

  return (
    <section className="deck-card deck-fade-in flex min-h-[240px] flex-col p-4" aria-label={t('topSkillsTitle')}>
      <h2 className="deck-card-title mb-3">{t('topSkillsTitle')}</h2>
      {top.length === 0 ? (
        <div className="flex flex-1 items-center justify-center text-xs text-muted">{t('topSkillsEmpty')}</div>
      ) : (
        <ul className="flex flex-1 flex-col justify-center gap-3">
          {top.map((skill) => {
            const ago = relativeTime(skill.lastInvokedAt, locale)
            return (
              <li key={skill.name} className="min-w-0">
                <Link href={`/capabilities?tab=skills&item=${encodeURIComponent(skill.name)}`} className="block rounded-md transition-colors hover:bg-card-hover">
                <div className="flex items-baseline gap-2 text-xs">
                  <Zap className="size-3 shrink-0 self-center text-primary" aria-hidden="true" />
                  <span className="truncate font-medium">{skill.name}</span>
                  <span className={`deck-chip ${skill.source === 'custom' ? 'deck-chip-demo' : ''}`}>
                    {t(`source.${skill.source}`)}
                  </span>
                  <span className="ml-auto shrink-0 text-[11px] text-muted">
                    {t('invocations', { count: compactNumber(skill.invocations, locale) })}
                  </span>
                </div>
                <div className="mt-1 flex items-center gap-2">
                  <div className="deck-meter">
                    <div className="deck-meter-fill" style={{ width: `${Math.max((skill.invocations / max) * 100, 3)}%` }} />
                  </div>
                  {ago && <span className="shrink-0 text-[10px] text-muted">{ago}</span>}
                </div>
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
