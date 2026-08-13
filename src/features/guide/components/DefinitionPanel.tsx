'use client'

import { useEffect, useRef } from 'react'
import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { X, ArrowRight } from 'lucide-react'
import { CONCEPT_NODES, type ConceptId } from '../data/concepts'
import { CONCEPT_ICONS } from '../lib/concept-icons'
import { useModules } from '@/shared/hooks/useModules'

interface DefinitionPanelProps {
  id: ConceptId
  onClose: () => void
}

// Required for these two — the whole reason this hub exists is the "agent"/
// "skill" collision docs/AGENT-TAXONOMY.md §1 documents (already caused a
// real bug once). Optional everywhere else.
const REQUIRES_NOT_THIS: ReadonlySet<ConceptId> = new Set(['blueprint', 'automation', 'agent', 'skill', 'connection', 'action'])

/** Same focus-management idiom as JobDrawer.tsx: capture whatever had focus
 * on open, move focus into the panel, restore it on close. Not a modal (no
 * backdrop, no Tab trap) — this panel sits alongside the page, not over it. */
export function DefinitionPanel({ id, onClose }: DefinitionPanelProps) {
  const t = useTranslations('guide.concepts')
  const tCommon = useTranslations('common')
  const panelRef = useRef<HTMLDivElement>(null)
  const previouslyFocused = useRef<HTMLElement | null>(null)
  const { isEnabled } = useModules()

  useEffect(() => {
    previouslyFocused.current = document.activeElement as HTMLElement | null
    panelRef.current?.focus()

    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      previouslyFocused.current?.focus()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  const node = CONCEPT_NODES.find((n) => n.id === id)
  const Icon = CONCEPT_ICONS[id]
  const showRoute = !!node?.route && (node.requiresModule === null || isEnabled(node.requiresModule))

  return (
    <div
      ref={panelRef}
      tabIndex={-1}
      role="region"
      aria-label={t(`${id}.name`)}
      className="h-full rounded-xl border border-border-subtle bg-card p-4 outline-none motion-safe:animate-[fadeIn_0.2s_var(--ease-out-expo)]"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-full border border-primary/30 bg-primary/10 text-primary">
            <Icon size={16} aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-foreground">{t(`${id}.name`)}</h3>
            <p className="text-xs text-muted">{t(`${id}.summary`)}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={tCommon('close')}
          className="icon-btn-ghost size-7 shrink-0"
        >
          <X size={14} />
        </button>
      </div>

      <p className="mt-3 text-xs leading-relaxed text-foreground/85">{t(`${id}.body`)}</p>

      <p className="mt-3 text-[11px] italic leading-relaxed text-muted">{t(`${id}.example`)}</p>

      {REQUIRES_NOT_THIS.has(id) && (
        <div className="mt-3 rounded-lg border border-warning/25 bg-warning/5 p-2.5">
          <p className="text-[11px] font-medium text-foreground/80">{t('notThisLabel')}</p>
          <p className="mt-0.5 text-[11px] text-muted">{t(`${id}.notThis`)}</p>
        </div>
      )}

      {showRoute && node?.route && (
        <Link
          href={node.route}
          className="mt-3 inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:text-primary-hover"
        >
          {t('viewSurface')} <ArrowRight size={12} aria-hidden="true" />
        </Link>
      )}
    </div>
  )
}
