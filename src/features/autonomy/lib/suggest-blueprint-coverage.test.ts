import { describe, it, expect } from 'vitest'
import { buildCatalog } from '../data'
import { shouldShowHireButton, computeHiringReport, suggestBlueprintCoverage, type CoverageStatus } from './suggest-blueprint-coverage'

describe('suggestBlueprintCoverage', () => {
  const catalog = buildCatalog('business')
  const blueprint = catalog.getBlueprints('en')[0]

  it('reaches deployed only via an ACTIVE agent\'s declared blueprint_ids', () => {
    const agentBlueprintIds = new Map([
      ['dev-lead', { name: 'Dev Lead', blueprintIds: [blueprint.id], isActive: true }],
    ])
    const result = suggestBlueprintCoverage(catalog, blueprint, null, null, agentBlueprintIds)
    expect(result.status).toBe('deployed')
    expect(result.links).toEqual([{ kind: 'agent', ref: 'dev-lead', label: 'Dev Lead' }])
  })

  it('a still-in-review draft (isActive: false) caps at planned, not deployed', () => {
    const agentBlueprintIds = new Map([
      ['draft-agent', { name: 'Draft Agent', blueprintIds: [blueprint.id], isActive: false }],
    ])
    const result = suggestBlueprintCoverage(catalog, blueprint, null, null, agentBlueprintIds)
    expect(result.status).toBe('planned')
  })

  it('no declaration at all leaves the blueprint unfulfilled', () => {
    const result = suggestBlueprintCoverage(catalog, blueprint, null, null, null)
    expect(result.status).toBe('unfulfilled')
  })
})

describe('shouldShowHireButton', () => {
  it('hides for a member session (canEdit: false) regardless of status', () => {
    expect(shouldShowHireButton(false, undefined)).toBe(false)
    expect(shouldShowHireButton(false, 'unfulfilled')).toBe(false)
    expect(shouldShowHireButton(false, 'deployed')).toBe(false)
  })

  it('shows for an unfulfilled or planned blueprint when canEdit is true', () => {
    expect(shouldShowHireButton(true, 'unfulfilled')).toBe(true)
    expect(shouldShowHireButton(true, 'planned')).toBe(true)
    expect(shouldShowHireButton(true, undefined)).toBe(true)
  })

  it('hides once a blueprint already has a confirmed deployed link', () => {
    expect(shouldShowHireButton(true, 'deployed')).toBe(false)
  })
})

describe('computeHiringReport', () => {
  const catalog = buildCatalog('business')
  const allBlueprints = catalog.getBlueprints('en')

  it('assigns every blueprint in the real business catalog to exactly one department bucket, summing to the total', () => {
    const report = computeHiringReport(catalog, 'en', new Map())
    const sum = report.reduce((acc, d) => acc + d.total, 0)
    expect(sum).toBe(allBlueprints.length)
    // Every unrecognized/absent status defaults to 'unfulfilled' -> open.
    expect(report.reduce((acc, d) => acc + d.open, 0)).toBe(allBlueprints.length)
    expect(report.reduce((acc, d) => acc + d.filled, 0)).toBe(0)
    expect(report.reduce((acc, d) => acc + d.inProgress, 0)).toBe(0)
  })

  it('maps deployed/planned/unfulfilled to filled/inProgress/open per the epic decision log', () => {
    const [a, b, c] = allBlueprints
    const coverage = new Map<string, { status: CoverageStatus }>([
      [a.id, { status: 'deployed' }],
      [b.id, { status: 'planned' }],
      [c.id, { status: 'unfulfilled' }],
    ])
    const report = computeHiringReport(catalog, 'en', coverage)
    expect(report.reduce((acc, d) => acc + d.filled, 0)).toBe(1)
    expect(report.reduce((acc, d) => acc + d.inProgress, 0)).toBe(1)
    // c's explicit 'unfulfilled' plus every other blueprint with no map
    // entry at all also count as open.
    expect(report.reduce((acc, d) => acc + d.open, 0)).toBe(allBlueprints.length - 2)
  })

  it('groups a blueprint with no department under a "general" bucket rather than dropping it', () => {
    const report = computeHiringReport(catalog, 'en', new Map())
    const generalBucketBlueprintCount = allBlueprints.filter((b) => !catalog.getBlueprintDepartment(b.id, 'en')).length
    const general = report.find((d) => d.departmentId === 'general')
    if (generalBucketBlueprintCount > 0) {
      expect(general?.total).toBe(generalBucketBlueprintCount)
      expect(general?.departmentName).toBeNull()
    } else {
      expect(general).toBeUndefined()
    }
  })
})
