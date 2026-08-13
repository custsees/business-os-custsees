import type { ModuleId } from '@/lib/modules'

/**
 * The product nouns the loop is built from (guided-tour epic, PRP
 * 01). Data holds ids and structure only — every human-readable string
 * lives in i18n (`guide.concepts.*`), the same split the autonomy catalog
 * uses between `catalog.json` and `copy.*.json`.
 */
export type ConceptId =
  | 'department'
  | 'job'
  | 'blueprint'
  | 'automation'
  | 'agent'
  | 'skill'
  | 'connection'
  | 'action'
  | 'build'
  | 'project'
  | 'task'
  | 'evidence'
  | 'live'

export type ConceptCategory = 'catalog' | 'fleet' | 'capability' | 'execution' | 'harness' | 'status'

export interface ConceptNodeDef {
  id: ConceptId
  category: ConceptCategory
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
  labelKey: string
  /** 'flow' = the main path; 'declares' = the Agent→Blueprint back-reference. */
  kind: 'flow' | 'declares'
}

// Layout:
//   col0        col1              col2                col3        col4
//   department  job ─────────────► blueprint
//                │                    ▲ (declares, dashed)
//                ▼                    │
//               automation         agent
//               build
//                │
//                ▼
//               project ──► task ──► evidence ──► live
export const CONCEPT_NODES: readonly ConceptNodeDef[] = [
  { id: 'department', category: 'catalog', column: 0, row: 0, route: '/autonomia', requiresModule: 'autonomy' },
  { id: 'job', category: 'catalog', column: 1, row: 0, route: '/autonomia', requiresModule: 'autonomy' },
  { id: 'blueprint', category: 'catalog', column: 2, row: 0, route: '/autonomia?view=blueprints', requiresModule: 'autonomy' },
  { id: 'skill', category: 'fleet', column: 3, row: 0, route: '/capabilities?tab=skills', requiresModule: null },
  { id: 'automation', category: 'harness', column: 1, row: 1, route: '/capabilities?tab=automations', requiresModule: null },
  { id: 'build', category: 'execution', column: 0, row: 1, route: null, requiresModule: null },
  { id: 'agent', category: 'fleet', column: 2, row: 1, route: '/capabilities?tab=agents', requiresModule: null },
  { id: 'connection', category: 'capability', column: 3, row: 1, route: '/capabilities?tab=integrations', requiresModule: null },
  { id: 'action', category: 'capability', column: 4, row: 1, route: '/capabilities?tab=integrations', requiresModule: null },
  { id: 'project', category: 'execution', column: 1, row: 2, route: '/board', requiresModule: null },
  { id: 'task', category: 'execution', column: 2, row: 2, route: '/board', requiresModule: null },
  { id: 'evidence', category: 'status', column: 4, row: 2, route: null, requiresModule: null },
  { id: 'live', category: 'status', column: 5, row: 2, route: null, requiresModule: null },
]

export const CONCEPT_EDGES: readonly ConceptEdgeDef[] = [
  { from: 'department', to: 'job', labelKey: 'department_job', kind: 'flow' },
  { from: 'job', to: 'blueprint', labelKey: 'job_blueprint', kind: 'flow' },
  { from: 'automation', to: 'agent', labelKey: 'automation_agent', kind: 'flow' },
  { from: 'agent', to: 'skill', labelKey: 'agent_skill', kind: 'flow' },
  { from: 'skill', to: 'action', labelKey: 'skill_action', kind: 'flow' },
  { from: 'connection', to: 'action', labelKey: 'connection_action', kind: 'flow' },
  { from: 'job', to: 'build', labelKey: 'job_build', kind: 'flow' },
  // Not a step after blueprint — an agent CLAIMS one via
  // agent_fleet_config.blueprint_ids. Drawn as a dashed back-edge; getting
  // this wrong would teach the taxonomy incorrectly.
  { from: 'agent', to: 'blueprint', labelKey: 'agent_blueprint', kind: 'declares' },
  { from: 'build', to: 'project', labelKey: 'build_project', kind: 'flow' },
  { from: 'project', to: 'task', labelKey: 'project_task', kind: 'flow' },
  { from: 'task', to: 'evidence', labelKey: 'task_evidence', kind: 'flow' },
  { from: 'action', to: 'evidence', labelKey: 'action_evidence', kind: 'flow' },
  { from: 'evidence', to: 'live', labelKey: 'evidence_live', kind: 'flow' },
]
