'use client'
import { useEffect } from 'react'
import { useTranslations } from 'next-intl'
import { X, Play } from 'lucide-react'
import { useAuth } from '@/hooks/useAuth'
import { useModules } from '@/shared/hooks/useModules'
import { JOURNEYS } from '@/features/guide/data/journeys'
import { useStartTour } from '@/features/guide/hooks/useStartTour'

interface ShortcutGroup {
  title: string
  shortcuts: { keys: string[]; description: string }[]
}

const SHORTCUT_GROUPS: ShortcutGroup[] = [
  {
    title: 'Navigation',
    shortcuts: [
      { keys: ['J'], description: 'Move focus down' },
      { keys: ['K'], description: 'Move focus up' },
      { keys: ['Enter'], description: 'Open focused task' },
      { keys: ['Esc'], description: 'Close panel / deselect' },
    ],
  },
  {
    title: 'Actions',
    shortcuts: [
      { keys: ['C'], description: 'Create new task' },
      { keys: ['S'], description: 'Change status' },
      { keys: ['P'], description: 'Change priority' },
      { keys: ['A'], description: 'Assign agent' },
      { keys: ['X'], description: 'Mark done' },
    ],
  },
  {
    title: 'View',
    shortcuts: [
      { keys: ['Cmd', 'K'], description: 'Search / Commands' },
      { keys: ['['], description: 'Toggle sidebar' },
      { keys: ['Cmd', '⌥', 'T'], description: 'Toggle theme (dark/light)' },
      { keys: ['Cmd', '⌥', 'S'], description: 'Show / hide shortcuts' },
      { keys: ['?'], description: 'Show shortcuts' },
    ],
  },
]

interface KeyboardShortcutsHelpProps {
  isOpen: boolean
  onClose: () => void
}

export function KeyboardShortcutsHelp({ isOpen, onClose }: KeyboardShortcutsHelpProps) {
  // Guided-tour epic PRP 04 — the "manual door" to launching a tour (no
  // second sidebar icon; this panel is already the house's "how do I use
  // this thing" surface, already bound to `?`/Cmd+Opt+S). New content only,
  // through useTranslations — SHORTCUT_GROUPS above stays hardcoded
  // (allowlisted, pre-existing legacy), but that allowlist entry is not
  // cover to add MORE hardcoded strings here.
  const t = useTranslations('guide.shortcuts')
  const tJourneys = useTranslations('guide.journeys')
  const { role } = useAuth()
  const { isEnabled } = useModules()
  const startTour = useStartTour()
  const launchableJourneys = JOURNEYS.filter(
    (j) => j.available && (j.requiresModule === null || isEnabled(j.requiresModule)) && (!j.requiresRole || j.requiresRole.includes(role)),
  )

  useEffect(() => {
    if (!isOpen) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        onClose()
      }
    }
    window.addEventListener('keydown', handleKeyDown, true)
    return () => window.removeEventListener('keydown', handleKeyDown, true)
  }, [isOpen, onClose])

  if (!isOpen) return null

  return (
    <>
      <div className="fixed inset-0 bg-black/60 z-50" onClick={onClose} />
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 pointer-events-none">
        <div
          className="pointer-events-auto w-full max-w-md bg-card border border-border rounded-2xl shadow-elevation-lg overflow-hidden"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Specular rim */}
          <div className="absolute inset-x-0 top-0 h-[1px] bg-gradient-to-r from-transparent via-white/20 to-transparent rounded-t-2xl" />

          {/* Header */}
          <div className="flex items-center justify-between px-5 py-3 border-b border-border-subtle">
            <h2 className="text-sm font-semibold text-foreground">Keyboard Shortcuts</h2>
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg hover:bg-card-active text-muted hover:text-foreground/85 transition-colors"
            >
              <X size={16} />
            </button>
          </div>

          {/* Content */}
          <div className="p-5 space-y-5 max-h-[60vh] overflow-y-auto">
            {SHORTCUT_GROUPS.map((group) => (
              <div key={group.title}>
                <h3 className="text-[10px] uppercase tracking-widest text-muted/80 font-semibold mb-2">
                  {group.title}
                </h3>
                <div className="space-y-1.5">
                  {group.shortcuts.map((shortcut) => (
                    <div
                      key={shortcut.description}
                      className="flex items-center justify-between py-1"
                    >
                      <span className="text-xs text-foreground/70">{shortcut.description}</span>
                      <div className="flex items-center gap-1">
                        {shortcut.keys.map((key) => (
                          <kbd
                            key={key}
                            className="min-w-[24px] px-1.5 py-0.5 text-[10px] font-mono text-center text-foreground/75 bg-card-active border border-border rounded"
                          >
                            {key}
                          </kbd>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}

            {launchableJourneys.length > 0 && (
              <div>
                <h3 className="text-[10px] uppercase tracking-widest text-muted/80 font-semibold mb-2">
                  {t('toursGroup')}
                </h3>
                <div className="space-y-1.5">
                  {launchableJourneys.map((journey) => (
                    <button
                      key={journey.id}
                      type="button"
                      onClick={() => {
                        onClose()
                        startTour(journey.id)
                      }}
                      className="flex w-full items-center justify-between gap-2 rounded-lg py-1 text-left transition-colors hover:bg-card-hover"
                    >
                      <span className="text-xs text-foreground/70">{tJourneys(`${journey.id}.name`)}</span>
                      <Play size={12} className="shrink-0 text-primary" aria-hidden="true" />
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  )
}
