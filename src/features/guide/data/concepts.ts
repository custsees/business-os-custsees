import type { ModuleId } from '@/lib/modules'

/**
 * The nine nouns the product's loop is built from (guided-tour epic, PRP
 * 01). Data holds ids and structure only — every human-readable string
 * lives in i18n (`guide.concepts.*`), the same split the autonomy catalog
 * uses between `catalog.json` and `copy.*.json`.
 */
export type ConceptId =
  | 'department'
  | 'job'
  | 'blueprint'
  | 'agent'
  | 'build'
  | 'project'
  | 'task'
  | 'evidence'
  | 'live'

export interface ConceptNodeDef {
  id: ConceptId
  /** Column in the flow, 0-based. Drives layout, not styling. */
  column: number
  /** Row within the column, for the two-track section. */
  row: number
  /** Which surface this concept lives on — the definition panel deep-links here. Null when the concept has no standalone surface (e.g. `build`, `live` are states inside the JobDrawer, not pages). */
  route: string | null
  /** Module this concept's surface requires; null = always present. */
  requiresModule: ModuleId | null
}

export interface ConceptEdgeDef {
  from: ConceptId
  to: ConceptId
  /** 'flow' = the main path; 'declares' = the Agent→Blueprint back-reference. */
  kind: 'flow' | 'declares'
}

// Layout:
//   col0        col1              col2                col3        col4
//   department  job ─────────────► blueprint
//                │                    ▲ (declares, dashed)
//                ▼                    │
//               build              agent
//                │
//                ▼
//               project ──► task ──► evidence ──► live
export const CONCEPT_NODES: readonly ConceptNodeDef[] = [
  { id: 'department', column: 0, row: 0, route: '/autonomia', requiresModule: 'autonomy' },
  { id: 'job', column: 1, row: 0, route: '/autonomia', requiresModule: 'autonomy' },
  { id: 'blueprint', column: 2, row: 0, route: '/autonomia?view=blueprints', requiresModule: 'autonomy' },
  { id: 'build', column: 1, row: 1, route: null, requiresModule: null },
  { id: 'agent', column: 2, row: 1, route: '/capabilities?tab=agents', requiresModule: null },
  { id: 'project', column: 1, row: 2, route: '/board', requiresModule: null },
  { id: 'task', column: 2, row: 2, route: '/board', requiresModule: null },
  { id: 'evidence', column: 3, row: 2, route: null, requiresModule: null },
  { id: 'live', column: 4, row: 2, route: null, requiresModule: null },
]

export const CONCEPT_EDGES: readonly ConceptEdgeDef[] = [
  { from: 'department', to: 'job', kind: 'flow' },
  { from: 'job', to: 'blueprint', kind: 'flow' },
  { from: 'job', to: 'build', kind: 'flow' },
  // Not a step after blueprint — an agent CLAIMS one via
  // agent_fleet_config.blueprint_ids. Drawn as a dashed back-edge; getting
  // this wrong would teach the taxonomy incorrectly.
  { from: 'agent', to: 'blueprint', kind: 'declares' },
  { from: 'build', to: 'project', kind: 'flow' },
  { from: 'project', to: 'task', kind: 'flow' },
  { from: 'task', to: 'evidence', kind: 'flow' },
  { from: 'evidence', to: 'live', kind: 'flow' },
]
