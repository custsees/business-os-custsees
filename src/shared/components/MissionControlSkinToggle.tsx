'use client'

import { useTranslations } from 'next-intl'
import { MISSION_CONTROL_SKINS, type MissionControlSkinId } from '@/features/mission-control'
import { useMissionControlSkin } from '@/features/mission-control/hooks/useMissionControlSkin'

/**
 * Settings' Mission Control skin picker (mission-control-skins epic,
 * PRP 02), modeled on `PaletteToggle.tsx` — same swatch-button shape, same
 * `aria-pressed` pattern. Called with no `initialSkin`: Settings is a
 * separate, entirely client-rendered route with no server-resolved skin to
 * thread in (see `useMissionControlSkin`'s own doc comment for why that's
 * fine here).
 *
 * Swatch colors are hardcoded, same reasoning as `PaletteToggle`: a skin
 * that isn't the active `[data-mc-skin]` has no resolvable CSS vars to
 * preview from, and a picker needs to show options that aren't applied.
 */
const SWATCH: Record<MissionControlSkinId, [string, string]> = {
  paper: ['#5B2FE0', '#F44838'],
  widgets: ['#007AFF', '#34C759'],
  hud: ['#683ACC', '#FF9101'],
}

export function MissionControlSkinToggle({ compact = false }: { compact?: boolean }) {
  const t = useTranslations('settings.missionControlSkin')
  const { skin, setSkin } = useMissionControlSkin()

  return (
    <div className={compact ? 'flex gap-1.5' : 'flex flex-wrap gap-2'} role="group" aria-label={t('title')}>
      {MISSION_CONTROL_SKINS.map((id) => {
        const [a, b] = SWATCH[id]
        const isActive = skin === id
        return (
          <button
            key={id}
            type="button"
            onClick={() => setSkin(id)}
            aria-pressed={isActive}
            className={`nav-item flex items-center gap-1.5 ${compact ? 'p-1.5' : 'px-2.5 py-1.5 text-xs'} ${isActive ? 'nav-item-active' : ''}`}
            title={t(id)}
          >
            <span
              className="size-3.5 shrink-0 rounded-full border border-border-subtle"
              style={{ background: `linear-gradient(135deg, ${a} 50%, ${b} 50%)` }}
              aria-hidden="true"
            />
            {!compact && <span>{t(id)}</span>}
          </button>
        )
      })}
    </div>
  )
}
