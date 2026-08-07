'use client'

import { useTranslations } from 'next-intl'
import type { Autonomy } from '../../data'
import { DrawerLabel } from './DrawerLabel'

const RUNGS: Autonomy[] = ['manual', 'assisted', 'autonomous']

interface LadderProps {
  ladder: { manual: string; assisted: string; autonomous: string }
  currentRung: Autonomy
}

/**
 * The single most important component in the CHART view (chart-spec §7):
 * "if you rebuild only one thing faithfully, make it this." An <ol> so a
 * screen reader gets the sequence; the current rung is conveyed by text
 * (the NOW badge), never by emphasis/colour alone.
 */
export function Ladder({ ladder, currentRung }: LadderProps) {
  const t = useTranslations('autonomy.board')
  return (
    <div data-tour="autonomy.ladder">
      <DrawerLabel>{t('ladderTitle')}</DrawerLabel>
      <ol className="space-y-0">
        {RUNGS.map((rung, i) => {
          const isNow = rung === currentRung
          return (
            <li key={rung} className="flex gap-3">
              <div className="flex flex-col items-center">
                <span
                  className={`size-2.5 rounded-full shrink-0 mt-1 ${isNow ? 'bg-primary' : 'bg-border'}`}
                  aria-hidden="true"
                />
                {i < RUNGS.length - 1 && <span className="w-px flex-1 bg-border-subtle" aria-hidden="true" />}
              </div>
              <div className={`pb-4 min-w-0 ${isNow ? '' : 'opacity-60'}`}>
                <div className="flex items-center gap-1.5">
                  <span className={`text-xs font-bold ${isNow ? 'text-foreground' : 'text-muted'}`}>
                    {t(`autonomyLevel.${rung}`)}
                  </span>
                  {isNow && (
                    <span className="text-[9px] font-extrabold tracking-wider uppercase bg-primary/15 text-primary rounded px-1.5 py-0.5">
                      {t('now')}
                    </span>
                  )}
                </div>
                <p className="text-xs text-muted/85 mt-1 leading-relaxed">{ladder[rung]}</p>
              </div>
            </li>
          )
        })}
      </ol>
    </div>
  )
}
