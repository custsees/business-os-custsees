'use client'

import { useTranslations } from 'next-intl'
import { PALETTES, type PaletteId, useTheme } from '@/shared/contexts/theme-context'

/** Swatch preview colors, mirroring each palette's light-mode `--primary`/
 * `--gold` from globals.css. Hardcoded on purpose — CSS vars for a palette
 * that ISN'T the active `[data-palette]` aren't resolvable from here, and a
 * settings picker needs to preview options that aren't currently applied. */
const SWATCH: Record<PaletteId, [string, string]> = {
  tissue: ['#683acc', '#ff9101'],
  acrylic: ['#3b5bdb', '#ff3d8a'],
  chartreuse: ['#5f8a00', '#ff4b3e'],
}

export function PaletteToggle({ compact = false }: { compact?: boolean }) {
  const t = useTranslations('settings.palette')
  const { palette, setPalette } = useTheme()

  return (
    <div className={compact ? 'flex gap-1.5' : 'flex flex-wrap gap-2'} role="group" aria-label={t('title')}>
      {PALETTES.map((id) => {
        const [a, b] = SWATCH[id]
        const isActive = palette === id
        return (
          <button
            key={id}
            type="button"
            onClick={() => setPalette(id)}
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
