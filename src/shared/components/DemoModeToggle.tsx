'use client'

import { useTranslations } from 'next-intl'
import { RotateCcw } from 'lucide-react'
import { useDemoMode } from '@/shared/hooks/useDemoMode'
import { resetAllDemoSurfaces } from '@/lib/demo-mode'
import { useToast } from '@/shared/components/toast'

/**
 * Settings' Demo Mode switch (demo-mode epic, PRP 01) — the ONLY control
 * for demo mode anywhere in the app (epic decision 4: no header toggle, no
 * per-page chips). A single on/off switch, not a multi-option picker like
 * `PaletteToggle`/`MissionControlSkinToggle` — there is nothing to choose
 * between, only on or off.
 *
 * The reset affordance only appears while demo is on (epic PRP 01's reset
 * contract): it clears every surface's demo-local edits back to the
 * pristine dataset without touching the switch itself.
 */
export function DemoModeToggle() {
  const t = useTranslations('settings.demoMode')
  const { demo, setDemo } = useDemoMode()
  const { success } = useToast()

  const handleReset = () => {
    resetAllDemoSurfaces()
    success(t('resetDone'))
  }

  return (
    <div className="flex flex-col items-end gap-2">
      <button
        type="button"
        role="switch"
        aria-checked={demo}
        onClick={() => setDemo(!demo)}
        className={`nav-item flex items-center gap-2 px-3 py-1.5 text-xs ${demo ? 'nav-item-active' : ''}`}
      >
        <span
          className="relative inline-flex h-4 w-7 shrink-0 items-center rounded-full transition-colors"
          style={{ background: demo ? 'var(--primary)' : 'var(--border-subtle)' }}
          aria-hidden="true"
        >
          <span
            className="inline-block size-3 translate-x-0.5 rounded-full bg-white transition-transform"
            style={{ transform: demo ? 'translateX(0.75rem)' : 'translateX(0.125rem)' }}
          />
        </span>
        {t(demo ? 'enabled' : 'enable')}
      </button>
      {demo && (
        <button
          type="button"
          onClick={handleReset}
          className="flex items-center gap-1 text-[11px] text-muted hover:text-foreground"
        >
          <RotateCcw className="size-3" />
          {t('reset')}
        </button>
      )}
    </div>
  )
}
