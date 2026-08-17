'use client'

import { useTranslations } from 'next-intl'
import { MISSION_CONTROL_SKINS, type MissionControlSkinId } from '../registry'
import { useMissionControlSkin } from '../../hooks/useMissionControlSkin'

/**
 * The on-page skin switcher, styled in Paper's own materials
 * (mission-control-skins epic, PRP 02, decision 4). Each skin renders its
 * own version of this — the Settings section (`MissionControlSkinToggle`)
 * is the other, shared entry point that works the same way from any route.
 */
export function SkinSwitch({ skin: initialSkin }: { skin: MissionControlSkinId }) {
  const t = useTranslations('settings.missionControlSkin')
  const { skin, setSkin } = useMissionControlSkin(initialSkin)

  return (
    <div className="mc-skin-switch" role="group" aria-label={t('title')}>
      {MISSION_CONTROL_SKINS.map((id) => (
        <button
          key={id}
          type="button"
          onClick={() => setSkin(id)}
          aria-pressed={skin === id}
          className={`mc-skin-switch-btn ${skin === id ? 'mc-active' : ''}`}
        >
          {t(id)}
        </button>
      ))}
    </div>
  )
}
