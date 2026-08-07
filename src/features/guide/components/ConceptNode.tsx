'use client'

import type { ConceptId } from '../data/concepts'
import { CONCEPT_ICONS } from '../lib/concept-icons'

interface ConceptNodeProps {
  id: ConceptId
  x: number
  y: number
  label: string
  selected: boolean
  onSelect: (id: ConceptId) => void
}

/** A real <button>, not a styled <div> — keyboard-reachable by Tab,
 * activated by Enter/Space for free. Absolutely positioned over the SVG
 * edge layer at the coordinates concept-layout.ts computed. */
export function ConceptNode({ id, x, y, label, selected, onSelect }: ConceptNodeProps) {
  const Icon = CONCEPT_ICONS[id]

  return (
    <button
      type="button"
      onClick={() => onSelect(id)}
      aria-pressed={selected}
      className={`absolute flex w-[128px] -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-1.5 rounded-xl border px-2 py-2.5 text-center transition-colors ${
        selected
          ? 'border-primary bg-primary/10'
          : 'border-border-subtle bg-card hover:border-border-default hover:bg-card-hover'
      }`}
      style={{
        left: x,
        top: y,
        transitionDuration: 'var(--duration-fast)',
        transitionTimingFunction: 'var(--ease-out-expo)',
      }}
    >
      <span
        className={`flex size-9 items-center justify-center rounded-full border ${
          selected ? 'border-primary text-primary' : 'border-border-subtle text-muted'
        }`}
      >
        <Icon size={16} aria-hidden="true" />
      </span>
      <span className="text-[11px] font-medium leading-tight text-foreground/85">{label}</span>
    </button>
  )
}
