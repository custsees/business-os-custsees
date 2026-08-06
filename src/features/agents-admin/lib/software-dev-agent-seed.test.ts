import { describe, it, expect } from 'vitest'
import { buildCatalog } from '@/features/autonomy/data'

// software-dev-department epic, PRP 03 — 20260806010000_software_dev_agent_fleet_seed.sql
// inserts blueprint_ids directly via SQL (migrations bypass the app's own
// unknownBlueprints() API validation), so nothing else catches a typo'd or
// drifted id. This test hardcodes the same 3 arrays and checks them against
// the real catalog — the closest thing to validating the migration without a
// live Supabase project to actually run it against.
const SEEDED_BLUEPRINT_IDS: Record<string, string[]> = {
  'dev-lead': ['schema-architect', 'code-reviewer', 'ci-cd-architect'],
  'code-agent': ['feature-builder', 'ui-component-engineer', 'db-migrator', 'api-contract-builder', 'repo-scaffolder'],
  'qa-agent': ['test-automator', 'vulnerability-scanner', 'runtime-sentinel', 'deployment-manager'],
}

describe('software-dev agent fleet seed', () => {
  const catalog = buildCatalog('business')
  const realBlueprintIds = new Set(catalog.getBlueprints('es').map((b) => b.id))

  it('every seeded agent’s blueprint_ids resolve to a real business-catalog blueprint', () => {
    for (const [agentId, blueprintIds] of Object.entries(SEEDED_BLUEPRINT_IDS)) {
      for (const id of blueprintIds) {
        expect(realBlueprintIds.has(id), `${agentId} declares unresolved blueprint '${id}'`).toBe(true)
      }
    }
  })

  it('the 3 agents partition all 12 software-dev blueprints with no overlap and no gaps', () => {
    const softwareDevBlueprintIds = catalog.getBlueprints('es')
      .filter((b) => catalog.getBlueprintDepartment(b.id, 'es')?.id === 'software-dev')
      .map((b) => b.id)
      .sort()

    const seededIds = Object.values(SEEDED_BLUEPRINT_IDS).flat().sort()
    expect(seededIds).toEqual(softwareDevBlueprintIds)

    const seenTwice = seededIds.filter((id, i) => seededIds.indexOf(id) !== i)
    expect(seenTwice).toEqual([])
  })
})
