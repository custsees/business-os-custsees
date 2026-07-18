'use client'

import { useTranslations } from 'next-intl'
import { Monitor, Moon, Sun } from 'lucide-react'
import { useTheme } from '@/shared/contexts/theme-context'

const iconByTheme = {
  dark: Moon,
  light: Sun,
  system: Monitor,
}

// Keys hold suffixes into shared.theme.* (not literal text).
const THEME_LABEL_KEY = {
  dark: 'dark',
  light: 'light',
  system: 'system',
}

export function ThemeToggle({ compact = false, binary = false }: { compact?: boolean; binary?: boolean }) {
  const t = useTranslations('shared.theme')
  const { theme, resolvedTheme, cycleTheme, toggleTheme } = useTheme()
  // En modo binario el boton refleja el tema RESUELTO (dark/light) y alterna entre
  // ambos — identico al atajo Cmd+Option+T. En modo ciclo muestra los 3 estados.
  const displayKey = binary ? resolvedTheme : theme
  const Icon = iconByTheme[displayKey]
  const label = t(THEME_LABEL_KEY[displayKey])

  return (
    <button
      type="button"
      onClick={binary ? toggleTheme : cycleTheme}
      className={compact ? 'icon-btn size-9' : 'nav-item w-full'}
      title={binary ? t('titleBinary', { label }) : t('titleCycle', { label, resolved: resolvedTheme })}
      aria-label={t('ariaLabel', { label })}
    >
      <Icon className="size-5 md:size-[15px]" />
      {!compact && <span>{label}</span>}
    </button>
  )
}
