'use client'

import type { ConceptCategory, ConceptId } from '../data/concepts'
import { CONCEPT_ICONS } from '../lib/concept-icons'

interface ConceptNodeProps {
  id: ConceptId
  category: ConceptCategory
  categoryLabel: string
  x: number
  y: number
  label: string
  selected: boolean
  isConnected: boolean
  isDimmed: boolean
  onSelect: (id: ConceptId) => void
}

const CATEGORY_STYLES: Record<ConceptCategory, {
  border: string
  bg: string
  iconBg: string
  text: string
  badge: string
  activeRing: string
}> = {
  catalog: {
    border: 'border-violet-500/40 hover:border-violet-500/80',
    bg: 'bg-violet-950/20 dark:bg-violet-950/40',
    iconBg: 'bg-violet-500/15 text-violet-400 border-violet-500/30',
    text: 'text-foreground font-semibold',
    badge: 'bg-violet-500/15 text-violet-400 border-violet-500/25',
    activeRing: 'ring-2 ring-violet-500/60 border-violet-400 bg-violet-500/25 shadow-[0_0_15px_rgba(139,92,246,0.3)]',
  },
  fleet: {
    border: 'border-emerald-500/40 hover:border-emerald-500/80',
    bg: 'bg-emerald-950/20 dark:bg-emerald-950/40',
    iconBg: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
    text: 'text-foreground font-semibold',
    badge: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/25',
    activeRing: 'ring-2 ring-emerald-500/60 border-emerald-400 bg-emerald-500/25 shadow-[0_0_15px_rgba(16,185,129,0.3)]',
  },
  capability: {
    border: 'border-cyan-500/40 hover:border-cyan-500/80',
    bg: 'bg-cyan-950/20 dark:bg-cyan-950/40',
    iconBg: 'bg-cyan-500/15 text-cyan-400 border-cyan-500/30',
    text: 'text-foreground font-semibold',
    badge: 'bg-cyan-500/15 text-cyan-400 border-cyan-500/25',
    activeRing: 'ring-2 ring-cyan-500/60 border-cyan-400 bg-cyan-500/25 shadow-[0_0_15px_rgba(6,182,212,0.3)]',
  },
  execution: {
    border: 'border-sky-500/40 hover:border-sky-500/80',
    bg: 'bg-sky-950/20 dark:bg-sky-950/40',
    iconBg: 'bg-sky-500/15 text-sky-400 border-sky-500/30',
    text: 'text-foreground font-semibold',
    badge: 'bg-sky-500/15 text-sky-400 border-sky-500/25',
    activeRing: 'ring-2 ring-sky-500/60 border-sky-400 bg-sky-500/25 shadow-[0_0_15px_rgba(14,165,233,0.3)]',
  },
  harness: {
    border: 'border-primary/45 hover:border-primary/80',
    bg: 'bg-primary/8 dark:bg-primary/14',
    iconBg: 'bg-primary/15 text-primary border-primary/30',
    text: 'text-foreground font-semibold',
    badge: 'bg-primary/15 text-primary border-primary/25',
    activeRing: 'ring-2 ring-primary/60 border-primary bg-primary/20 shadow-[0_0_15px_rgba(var(--primary-rgb),0.3)]',
  },
  status: {
    border: 'border-amber-500/40 hover:border-amber-500/80',
    bg: 'bg-amber-950/20 dark:bg-amber-950/40',
    iconBg: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
    text: 'text-foreground font-semibold',
    badge: 'bg-amber-500/15 text-amber-400 border-amber-500/25',
    activeRing: 'ring-2 ring-amber-500/60 border-amber-400 bg-amber-500/25 shadow-[0_0_15px_rgba(245,158,11,0.3)]',
  },
}

/** An elliptical/pill ontology node button. Keyboard-reachable by Tab,
 * activated by Enter/Space. Positioned at the coordinates computed by concept-layout.ts. */
export function ConceptNode({
  id,
  category,
  categoryLabel,
  x,
  y,
  label,
  selected,
  isConnected,
  isDimmed,
  onSelect,
}: ConceptNodeProps) {
  const Icon = CONCEPT_ICONS[id]
  const style = CATEGORY_STYLES[category]

  return (
    <button
      type="button"
      onClick={() => onSelect(id)}
      aria-pressed={selected}
      className={`absolute flex w-[150px] -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-1 rounded-[22px] border px-2.5 py-2 text-center transition-all ${
        selected
          ? style.activeRing
          : isConnected
            ? `${style.border} ${style.bg} ring-1 ring-primary/40`
            : `${style.border} ${style.bg} hover:scale-[1.03]`
      } ${isDimmed ? 'opacity-35 grayscale-[0.3]' : 'opacity-100'}`}
      style={{
        left: x,
        top: y,
        transitionDuration: 'var(--duration-fast)',
        transitionTimingFunction: 'var(--ease-out-expo)',
      }}
    >
      <span className={`inline-block max-w-[130px] truncate rounded-full border px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wider ${style.badge}`}>
        {categoryLabel}
      </span>
      <div className="flex items-center justify-center gap-1.5 w-full">
        <span
          className={`flex size-6 shrink-0 items-center justify-center rounded-full border ${style.iconBg}`}
        >
          <Icon size={13} aria-hidden="true" />
        </span>
        <span className={`text-[11px] leading-tight truncate ${style.text}`}>{label}</span>
      </div>
    </button>
  )
}
