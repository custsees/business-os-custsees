import { useTranslations } from 'next-intl'
import { LANE_TIER_VAR } from '../../lib/board-model'
import type { Autonomy } from '../../data'

/** Three swatches using the exact lane fills (LANE_TIER_VAR, shared with
 * LaneRow so these can't silently drift apart — PRP 28 Part 2). The swatches
 * are department-colored (they mix in --active-dept-color), same as the
 * lanes themselves — this legend explains the autonomy ramp, not a separate
 * fixed palette. */
export function Legend() {
  const t = useTranslations('autonomy.board.lane')
  const items: { autonomy: Autonomy; bg: string }[] = (['manual', 'assisted', 'autonomous'] as const).map(
    (autonomy) => ({ autonomy, bg: LANE_TIER_VAR[autonomy] }),
  )
  return (
    <div className="flex items-center gap-3 text-[11px] text-muted">
      {items.map(({ autonomy, bg }) => (
        <span key={autonomy} className="inline-flex items-center gap-1.5">
          <span
            className="size-2.5 rounded-[3px] border border-border-subtle"
            style={{ background: bg }}
            aria-hidden="true"
          />
          {t(`${autonomy}.name`)}
        </span>
      ))}
    </div>
  )
}
