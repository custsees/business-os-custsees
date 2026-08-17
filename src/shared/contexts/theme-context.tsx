'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'

export type ThemeMode = 'light' | 'dark' | 'system'

/** A NEW axis, orthogonal to ThemeMode (mission-control epic, PRP 01) — a
 * palette picks the accent identity; mode still picks light vs. dark
 * ground. `tissue` is the default and reproduces today's look exactly. */
export type PaletteId = 'tissue' | 'acrylic' | 'chartreuse'
export const PALETTES: readonly PaletteId[] = ['tissue', 'acrylic', 'chartreuse']

interface ThemeContextValue {
  theme: ThemeMode
  resolvedTheme: 'light' | 'dark'
  setTheme: (theme: ThemeMode) => void
  cycleTheme: () => void
  toggleTheme: () => void
  palette: PaletteId
  setPalette: (palette: PaletteId) => void
}

const STORAGE_KEY = 'business-os-theme'
// Sibling of STORAGE_KEY, not `mc:*` — that prefix already belongs to
// src/shared/stores/tasks-store.ts's `mc:showBacklog`.
const PALETTE_STORAGE_KEY = 'business-os-palette'
const ThemeContext = createContext<ThemeContextValue | null>(null)

function isPaletteId(value: string | null): value is PaletteId {
  return value === 'tissue' || value === 'acrylic' || value === 'chartreuse'
}

function getSystemTheme(): 'light' | 'dark' {
  if (typeof window === 'undefined') return 'dark'
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

function applyTheme(theme: ThemeMode, palette: PaletteId): 'light' | 'dark' {
  if (typeof document === 'undefined') return 'dark'
  const resolved = theme === 'system' ? getSystemTheme() : theme
  const root = document.documentElement

  root.classList.toggle('dark', resolved === 'dark')
  root.dataset.theme = resolved
  root.dataset.palette = palette
  root.style.colorScheme = resolved

  return resolved
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<ThemeMode>('dark')
  const [resolvedTheme, setResolvedTheme] = useState<'light' | 'dark'>('dark')
  const [palette, setPaletteState] = useState<PaletteId>('tissue')

  useEffect(() => {
    const stored = window.localStorage.getItem(STORAGE_KEY) as ThemeMode | null
    const nextTheme = stored === 'light' || stored === 'dark' || stored === 'system' ? stored : 'dark'
    const storedPalette = window.localStorage.getItem(PALETTE_STORAGE_KEY)
    const nextPalette = isPaletteId(storedPalette) ? storedPalette : 'tissue'

    setThemeState(nextTheme)
    setPaletteState(nextPalette)
    setResolvedTheme(applyTheme(nextTheme, nextPalette))
  }, [])

  useEffect(() => {
    if (theme !== 'system') return

    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const onChange = () => setResolvedTheme(applyTheme('system', palette))

    media.addEventListener('change', onChange)
    return () => media.removeEventListener('change', onChange)
  }, [theme, palette])

  const setTheme = useCallback((nextTheme: ThemeMode) => {
    window.localStorage.setItem(STORAGE_KEY, nextTheme)
    setThemeState(nextTheme)
    setResolvedTheme(applyTheme(nextTheme, palette))
  }, [palette])

  const setPalette = useCallback((nextPalette: PaletteId) => {
    window.localStorage.setItem(PALETTE_STORAGE_KEY, nextPalette)
    setPaletteState(nextPalette)
    applyTheme(theme, nextPalette)
  }, [theme])

  const cycleTheme = useCallback(() => {
    const nextTheme: ThemeMode = theme === 'dark' ? 'light' : theme === 'light' ? 'system' : 'dark'
    setTheme(nextTheme)
  }, [setTheme, theme])

  // Toggle binario dark<->light (atajo Cmd+Option+T y boton del sidebar).
  const toggleTheme = useCallback(() => {
    setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')
  }, [resolvedTheme, setTheme])

  // Atajo global Cmd+Option+T. Gotcha Mac: Option+T produce el caracter '†', por
  // lo que e.key NO es 't' — hay que matchear contra e.code === 'KeyT'.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.altKey && e.code === 'KeyT') {
        e.preventDefault()
        toggleTheme()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [toggleTheme])

  const value = useMemo(
    () => ({ theme, resolvedTheme, setTheme, cycleTheme, toggleTheme, palette, setPalette }),
    [cycleTheme, resolvedTheme, setTheme, theme, toggleTheme, palette, setPalette]
  )

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}

export function useTheme() {
  const value = useContext(ThemeContext)
  if (!value) throw new Error('useTheme must be used within ThemeProvider')
  return value
}
