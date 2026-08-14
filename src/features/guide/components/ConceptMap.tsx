'use client'

import { useMemo } from 'react'
import { useTranslations } from 'next-intl'
import { CONCEPT_NODES, CONCEPT_EDGES, type ConceptId } from '../data/concepts'
import { layoutConcepts, edgePath, edgeLabelPosition, contentSize } from '../lib/concept-layout'
import { ConceptNode } from './ConceptNode'

interface ConceptMapProps {
  selected: ConceptId | null
  onSelect: (id: ConceptId) => void
}

// Fixed authoring viewport for the desktop column spacing — concept-layout
// only tightens spacing below its own 640px threshold, so this constant
// just needs to sit above that.
const VIEWPORT = { width: 940, height: 420 }

const FALLBACK_CATEGORIES: Record<string, string> = {
  catalog: 'Catálogo',
  fleet: 'Flota',
  capability: 'Capability',
  execution: 'Tablero',
  harness: 'Harness',
  status: 'Estado',
}

const FALLBACK_EDGES: Record<string, string> = {
  department_job: 'agrupa',
  job_blueprint: 'gestionado por',
  automation_agent: 'runs through',
  job_build: 'dispara',
  agent_blueprint: 'ejecuta',
  agent_skill: 'equips',
  agent_equipment: 'holds',
  skill_action: 'grants',
  connection_action: 'backs',
  build_project: 'crea',
  project_task: 'contiene',
  task_evidence: 'requiere',
  action_evidence: 'proves',
  evidence_live: 'pasa a',
}

const FALLBACK_CONCEPT_NAMES: Record<ConceptId, string> = {
  department: 'Department',
  job: 'Job',
  blueprint: 'Agent Blueprint',
  automation: 'Automation',
  agent: 'Agent',
  skill: 'Skill',
  equipment: 'Agent Equipment',
  connection: 'Connection',
  action: 'Action',
  build: 'Build',
  project: 'Project',
  task: 'Task',
  evidence: 'Evidence',
  live: 'Live',
}

/** The hero diagram: hand-authored SVG ontology map (decision 9), not mermaid —
 * mermaid hardcodes `theme: 'dark'` and is chat-coupled, neither of which this
 * surface can accept. Edges render in a background <svg> with relationship badges;
 * nodes are real HTML <button>s absolutely positioned on top, so keyboard/focus
 * behavior comes from the platform instead of being reimplemented. */
export function ConceptMap({ selected, onSelect }: ConceptMapProps) {
  const t = useTranslations('guide.concepts')

  const resolveCategoryLabel = (category: string) => {
    try {
      const res = t(`categories.${category}`)
      if (res && !res.includes('.')) return res
    } catch {
      // fallback
    }
    return FALLBACK_CATEGORIES[category] || category
  }

  const resolveEdgeLabel = (key: string) => {
    try {
      const res = t(`edges.${key}`)
      if (res && !res.includes('.')) return res
    } catch {
      // fallback
    }
    return FALLBACK_EDGES[key] || key
  }

  const resolveConceptName = (id: ConceptId) => {
    const key = `${id}.name`
    return t.has(key) ? t(key) : FALLBACK_CONCEPT_NAMES[id]
  }

  const positioned = useMemo(() => layoutConcepts(CONCEPT_NODES, VIEWPORT), [])
  const size = useMemo(() => contentSize(CONCEPT_NODES, VIEWPORT), [])
  const byId = useMemo(() => new Map(positioned.map((p) => [p.id, p] as const)), [positioned])

  // Set of nodes directly connected to the selected node
  const connectedNodeIds = useMemo(() => {
    if (!selected) return new Set<ConceptId>()
    const set = new Set<ConceptId>([selected])
    for (const edge of CONCEPT_EDGES) {
      if (edge.from === selected) set.add(edge.to)
      if (edge.to === selected) set.add(edge.from)
    }
    return set
  }, [selected])

  return (
    <div className="overflow-x-auto overflow-y-hidden rounded-2xl border border-border/80 bg-card/60 p-3 shadow-sm scrollbar-thin scrollbar-thumb-border/80 scrollbar-track-transparent">
      <div className="relative" style={{ width: size.width, height: size.height, minWidth: '100%' }}>
        {/* SVG Edges Layer */}
        <svg className="absolute inset-0" width={size.width} height={size.height} aria-hidden="true">
          <defs>
            <marker
              id="arrow-default"
              markerWidth="9"
              markerHeight="9"
              refX="8"
              refY="4.5"
              orient="auto"
            >
              <path d="M 1 1 L 8 4.5 L 1 8 Z" fill="var(--border-default)" opacity="0.9" />
            </marker>
            <marker
              id="arrow-primary"
              markerWidth="9"
              markerHeight="9"
              refX="8"
              refY="4.5"
              orient="auto"
            >
              <path d="M 1 1 L 8 4.5 L 1 8 Z" fill="var(--color-primary, #6366f1)" />
            </marker>
            <marker
              id="arrow-emerald"
              markerWidth="9"
              markerHeight="9"
              refX="8"
              refY="4.5"
              orient="auto"
            >
              <path d="M 1 1 L 8 4.5 L 1 8 Z" fill="var(--color-emerald-500, #10b981)" />
            </marker>
          </defs>

          {CONCEPT_EDGES.map((edge) => {
            const from = byId.get(edge.from)
            const to = byId.get(edge.to)
            if (!from || !to) return null

            const isEdgeConnected = selected !== null && (edge.from === selected || edge.to === selected)
            const isDimmed = selected !== null && !isEdgeConnected

            const markerId = isEdgeConnected
              ? edge.kind === 'declares'
                ? 'arrow-emerald'
                : 'arrow-primary'
              : 'arrow-default'

            return (
              <g key={`${edge.from}-${edge.to}`} className="transition-opacity duration-200">
                <path
                  d={edgePath(from, to, edge.kind)}
                  fill="none"
                  stroke={
                    isEdgeConnected
                      ? edge.kind === 'declares'
                        ? 'var(--color-emerald-500, #10b981)'
                        : 'var(--color-primary, #6366f1)'
                      : 'var(--border-default)'
                  }
                  strokeWidth={isEdgeConnected ? 2.5 : 1.5}
                  strokeDasharray={edge.kind === 'declares' ? '5 5' : undefined}
                  markerEnd={`url(#${markerId})`}
                  opacity={isDimmed ? 0.25 : 0.85}
                />
              </g>
            )
          })}
        </svg>

        {/* Edge Relationship Badges (HTML over midpoint for rich styling/theming) */}
        {CONCEPT_EDGES.map((edge) => {
          const from = byId.get(edge.from)
          const to = byId.get(edge.to)
          if (!from || !to) return null

          const mid = edgeLabelPosition(from, to, edge.kind)
          const isEdgeConnected = selected !== null && (edge.from === selected || edge.to === selected)
          const isDimmed = selected !== null && !isEdgeConnected
          const labelText = resolveEdgeLabel(edge.labelKey)

          return (
            <div
              key={`label-${edge.from}-${edge.to}`}
              className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-full border px-2 py-0.5 text-[10px] font-medium transition-all ${
                isEdgeConnected
                  ? 'border-primary/50 bg-background text-primary shadow-sm font-semibold scale-105 z-10'
                  : 'border-border/60 bg-card/90 text-muted-foreground/80'
              } ${isDimmed ? 'opacity-30' : 'opacity-90'}`}
              style={{ left: mid.x, top: mid.y }}
            >
              {labelText}
            </div>
          )
        })}

        {/* Ontology Nodes Layer */}
        {CONCEPT_NODES.map((node) => {
          const pos = byId.get(node.id)
          if (!pos) return null
          const isSelected = selected === node.id
          const isConnected = selected !== null && connectedNodeIds.has(node.id) && !isSelected
          const isDimmed = selected !== null && !connectedNodeIds.has(node.id)

          return (
            <ConceptNode
              key={node.id}
              id={node.id}
              category={node.category}
              categoryLabel={resolveCategoryLabel(node.category)}
              x={pos.x}
              y={pos.y}
              label={resolveConceptName(node.id)}
              selected={isSelected}
              isConnected={isConnected}
              isDimmed={isDimmed}
              onSelect={onSelect}
            />
          )
        })}
      </div>
    </div>
  )
}
