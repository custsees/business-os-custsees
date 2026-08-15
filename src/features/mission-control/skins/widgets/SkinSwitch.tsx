'use client'

import { useTranslations } from 'next-intl'
import { MISSION_CONTROL_SKINS, type MissionControlSkinId } from '../registry'
import { useMissionControlSkin } from '../../hooks/useMissionControlSkin'

/**
 * The on-page skin switcher, styled as Widgets' own segmented control
 * (mission-control-skins epic, PRP 03, decision 4) — each skin renders its
 * own version; the Settings section (`MissionControlSkinToggle`) is the
 * other, shared entry point.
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
