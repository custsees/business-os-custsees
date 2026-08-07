'use client'

import { useMemo } from 'react'
import { useTranslations } from 'next-intl'
import { CONCEPT_NODES, CONCEPT_EDGES, type ConceptId } from '../data/concepts'
import { layoutConcepts, edgePath, contentSize } from '../lib/concept-layout'
import { ConceptNode } from './ConceptNode'

interface ConceptMapProps {
  selected: ConceptId | null
  onSelect: (id: ConceptId) => void
}

// Fixed authoring viewport for the desktop column spacing — concept-layout
// only tightens spacing below its own 640px threshold, so this constant
// just needs to sit above that.
const VIEWPORT = { width: 960, height: 420 }

/** The hero diagram: hand-authored SVG (decision 9), not mermaid — mermaid
 * hardcodes `theme: 'dark'` and is chat-coupled, neither of which this
 * surface can accept. Edges render in a background <svg>; nodes are real
 * HTML <button>s absolutely positioned on top, so keyboard/focus behavior
 * comes from the platform instead of being reimplemented. */
export function ConceptMap({ selected, onSelect }: ConceptMapProps) {
  const t = useTranslations('guide.concepts')

  const positioned = useMemo(() => layoutConcepts(CONCEPT_NODES, VIEWPORT), [])
  const size = useMemo(() => contentSize(CONCEPT_NODES, VIEWPORT), [])
  const byId = useMemo(() => new Map(positioned.map((p) => [p.id, p] as const)), [positioned])

  return (
    <div className="overflow-x-auto overflow-y-hidden rounded-xl border border-border-subtle bg-card/40">
      <div className="relative" style={{ width: size.width, height: size.height, minWidth: '100%' }}>
        <svg className="absolute inset-0" width={size.width} height={size.height} aria-hidden="true">
          {CONCEPT_EDGES.map((edge) => {
            const from = byId.get(edge.from)
            const to = byId.get(edge.to)
            if (!from || !to) return null
            return (
              <path
                key={`${edge.from}-${edge.to}`}
                d={edgePath(from, to, edge.kind)}
                fill="none"
                stroke="var(--border-default)"
                strokeWidth={1.5}
                strokeDasharray={edge.kind === 'declares' ? '4 4' : undefined}
              />
            )
          })}
        </svg>

        {CONCEPT_NODES.map((node) => {
          const pos = byId.get(node.id)
          if (!pos) return null
          return (
            <ConceptNode
              key={node.id}
              id={node.id}
              x={pos.x}
              y={pos.y}
              label={t(`${node.id}.name`)}
              selected={selected === node.id}
              onSelect={onSelect}
            />
          )
        })}
      </div>
    </div>
  )
}
