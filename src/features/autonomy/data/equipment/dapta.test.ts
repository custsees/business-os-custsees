import { describe, it, expect } from 'vitest'
import { buildCatalog } from '../index'
import { DAPTA_PACKS } from '@/lib/mcp-connections/providers/dapta/packs'
import { DAPTA_TOOL_POLICY } from '@/lib/mcp-connections/providers/dapta/policy'
import { DAPTA_BLUEPRINT_EQUIPMENT, getDaptaEquipmentForBlueprint, getDaptaSuggestedToolsForJob } from './dapta'

const businessCatalog = buildCatalog('business')
const familyCatalog = buildCatalog('family')
const validPackIds = new Set(DAPTA_PACKS.map((p) => p.id))
const validBlueprintIds = new Set(businessCatalog.getBlueprints().map((b) => b.id))
const validFamilyBlueprintIds = new Set(familyCatalog.getBlueprints().map((b) => b.id))

describe('DAPTA_BLUEPRINT_EQUIPMENT', () => {
  it('every mapped blueprint id resolves in the real business catalog', () => {
    for (const entry of DAPTA_BLUEPRINT_EQUIPMENT) {
      expect(validBlueprintIds.has(entry.blueprintId), `unknown blueprint id: ${entry.blueprintId}`).toBe(true)
    }
  })

  it('no accidental mapping against the family catalog', () => {
    for (const entry of DAPTA_BLUEPRINT_EQUIPMENT) {
      expect(validFamilyBlueprintIds.has(entry.blueprintId), `blueprint id collided with family catalog: ${entry.blueprintId}`).toBe(false)
    }
  })

  it('has no duplicate blueprint ids', () => {
    const ids = DAPTA_BLUEPRINT_EQUIPMENT.map((e) => e.blueprintId)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('every required/optional pack id exists in DAPTA_PACKS', () => {
    for (const entry of DAPTA_BLUEPRINT_EQUIPMENT) {
      for (const packId of entry.requiredPackIds) {
        expect(validPackIds.has(packId), `unknown required pack id: ${packId} on ${entry.blueprintId}`).toBe(true)
      }
      for (const packId of entry.optionalPackIds ?? []) {
        expect(validPackIds.has(packId), `unknown optional pack id: ${packId} on ${entry.blueprintId}`).toBe(true)
      }
    }
  })

  it('requiredPackIds is never empty', () => {
    for (const entry of DAPTA_BLUEPRINT_EQUIPMENT) {
      expect(entry.requiredPackIds.length, `${entry.blueprintId} has no required packs`).toBeGreaterThan(0)
    }
  })

  it('every suggestedJobToolEvidence job id belongs to its own blueprint in the business catalog', () => {
    for (const entry of DAPTA_BLUEPRINT_EQUIPMENT) {
      const ownedJobIds = new Set(businessCatalog.getJobsByBlueprint(entry.blueprintId).map((j) => j.id))
      for (const jobId of Object.keys(entry.suggestedJobToolEvidence ?? {})) {
        expect(ownedJobIds.has(jobId), `job ${jobId} does not belong to blueprint ${entry.blueprintId}`).toBe(true)
      }
    }
  })

  it('every suggested tool name is a real, non-restricted Dapta tool', () => {
    for (const entry of DAPTA_BLUEPRINT_EQUIPMENT) {
      for (const [jobId, tools] of Object.entries(entry.suggestedJobToolEvidence ?? {})) {
        for (const tool of tools) {
          expect(tool in DAPTA_TOOL_POLICY, `unknown tool ${tool} suggested for ${jobId}`).toBe(true)
          expect(DAPTA_TOOL_POLICY[tool], `restricted tool ${tool} suggested for ${jobId}`).not.toBe('restricted')
        }
      }
    }
  })

  it('getDaptaEquipmentForBlueprint finds a mapped blueprint and returns undefined for an unmapped one', () => {
    expect(getDaptaEquipmentForBlueprint('meeting-intelligence-engineer')?.requiredPackIds).toEqual(['meetings'])
    expect(getDaptaEquipmentForBlueprint('not-a-real-blueprint-id')).toBeUndefined()
  })

  it('getDaptaSuggestedToolsForJob returns the mapped tools, or an empty array for an unmapped job', () => {
    expect(getDaptaSuggestedToolsForJob('operations--context-maintenance')).toEqual(['get_guidance', 'docs_search'])
    expect(getDaptaSuggestedToolsForJob('not-a-real-job-id')).toEqual([])
  })
})
