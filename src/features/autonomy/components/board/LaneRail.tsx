import { UserRound, Users, Bot } from 'lucide-react'
import { useTranslations } from 'next-intl'
import type { Autonomy } from '../../data'

/** Lane rail — icon, name, description, job-count pill. Fill ramp
 * (PRP 28 Part 2, "darkness = where a human's attention is needed") comes
 * from --autonomy-tier-{light,mid,dark} applied by the parent LaneRow, not
 * here. */

const LANE_ICON: Record<Autonomy, typeof UserRound> = {
  manual: UserRound,
  assisted: Users,
  autonomous: Bot,
}

interface LaneRailProps {
  autonomy: Autonomy
  count: number
  ink: 'default' | 'inverted'
}

export function LaneRail({ autonomy, count, ink }: LaneRailProps) {
  const t = useTranslations('autonomy.board.lane')
  const Icon = LANE_ICON[autonomy]
  const textClass = ink === 'inverted' ? 'text-white' : 'text-foreground'
  const subClass = ink === 'inverted' ? 'text-white/60' : 'text-muted'

  return (
    <div className="flex flex-col gap-1.5 p-3.5 border-r border-border-subtle w-[11.75rem] shrink-0">
      <div
        className={`size-8 rounded-[9px] border flex items-center justify-center ${
          ink === 'inverted' ? 'border-white/15 bg-white/5' : 'border-border-default bg-background'
        }`}
      >
        <Icon size={16} className={textClass} aria-hidden="true" />
      </div>
      <div className={`text-sm font-bold ${textClass}`}>{t(`${autonomy}.name`)}</div>
      <div className={`text-[11px] leading-snug ${subClass}`}>{t(`${autonomy}.desc`)}</div>
      <div className={`text-[11px] font-medium mt-0.5 ${subClass}`}>{t('jobCount', { count })}</div>
    </div>
  )
}
