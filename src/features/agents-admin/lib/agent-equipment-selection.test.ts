import { describe, expect, it } from 'vitest'
import {
  applyBlueprintRecommendation,
  computeEquipmentSave,
  initialSelectionFromEquipment,
  isBlueprintRecommended,
  setConnectionFullGrant,
  toggleConnectionGranted,
  toggleTool,
} from './agent-equipment-selection'
import { getDaptaEquipmentForBlueprint } from '@/features/autonomy/data/equipment/dapta'
import { getDaptaPack } from '@/lib/mcp-connections/providers/dapta/packs'

describe('initialSelectionFromEquipment', () => {
  it('only seeds keys for connections the agent already holds', () => {
    const selection = initialSelectionFromEquipment([
      { slug: 'dapta', isGranted: true, grantedTools: ['LIST_AGENTS'] },
      { slug: 'stripe', isGranted: false, grantedTools: undefined },
    ])
    expect(selection).toEqual({ dapta: ['LIST_AGENTS'] })
  })

  it('seeds a full-grant connection as null, not an empty array', () => {
    const selection = initialSelectionFromEquipment([{ slug: 'dapta', isGranted: true, grantedTools: undefined }])
    expect(selection.dapta).toBeNull()
  })
})

describe('toggleConnectionGranted', () => {
  it('checking a connection defaults it to a full grant', () => {
    expect(toggleConnectionGranted({}, 'dapta', true)).toEqual({ dapta: null })
  })

  it('unchecking removes the key entirely', () => {
    expect(toggleConnectionGranted({ dapta: ['LIST_AGENTS'] }, 'dapta', false)).toEqual({})
  })
})

describe('setConnectionFullGrant', () => {
  it('collapses a narrowed grant back to null', () => {
    expect(setConnectionFullGrant({ dapta: ['LIST_AGENTS'] }, 'dapta')).toEqual({ dapta: null })
  })
})

describe('toggleTool', () => {
  const workspaceTools = ['LIST_AGENTS', 'GET_CALL_DETAIL', 'CREATE_AGENT']

  it('materializes a full grant into "all except the one just unchecked"', () => {
    const result = toggleTool({ dapta: null }, 'dapta', workspaceTools, 'GET_CALL_DETAIL')
    expect(result.dapta).toEqual(['LIST_AGENTS', 'CREATE_AGENT'])
  })

  it('adds a tool to an existing narrowed grant', () => {
    const result = toggleTool({ dapta: ['LIST_AGENTS'] }, 'dapta', workspaceTools, 'CREATE_AGENT')
    expect(result.dapta).toEqual(['LIST_AGENTS', 'CREATE_AGENT'])
  })

  it('removes a tool already in the narrowed grant', () => {
    const result = toggleTool({ dapta: ['LIST_AGENTS', 'CREATE_AGENT'] }, 'dapta', workspaceTools, 'LIST_AGENTS')
    expect(result.dapta).toEqual(['CREATE_AGENT'])
  })
})

describe('applyBlueprintRecommendation', () => {
  const blueprintId = 'support-answerer'
  const requirement = getDaptaEquipmentForBlueprint(blueprintId)!
  const requiredTools = [...new Set(requirement.requiredPackIds.flatMap((id) => getDaptaPack(id)?.tools ?? []))]

  it('is a no-op with no blueprint id', () => {
    expect(applyBlueprintRecommendation({}, null, requiredTools)).toEqual({})
  })

  it('is a no-op for a blueprint with no Dapta mapping', () => {
    expect(applyBlueprintRecommendation({}, 'not-a-real-blueprint', requiredTools)).toEqual({})
  })

  it('is a no-op when Dapta workspace tools are unavailable (not connected/configured)', () => {
    expect(applyBlueprintRecommendation({}, blueprintId, undefined)).toEqual({})
  })

  it('never overwrites an existing selection, including an explicit empty (unchecked) one', () => {
    const selection = { dapta: [] as string[] }
    expect(applyBlueprintRecommendation(selection, blueprintId, requiredTools)).toBe(selection)
  })

  it('ticks the required packs\' tools for a real mapped blueprint when the workspace has them all enabled', () => {
    const result = applyBlueprintRecommendation({}, blueprintId, requiredTools)
    expect(new Set(result.dapta)).toEqual(new Set(requiredTools))
  })

  it('only ticks the tools the workspace actually enables, never a tool nobody turned on', () => {
    const partiallyEnabled = requiredTools.slice(0, 1)
    const result = applyBlueprintRecommendation({}, blueprintId, partiallyEnabled)
    expect(result.dapta).toEqual(partiallyEnabled)
  })

  it('is a no-op when none of the required tools are enabled workspace-wide', () => {
    expect(applyBlueprintRecommendation({}, blueprintId, ['SOME_UNRELATED_TOOL'])).toEqual({})
  })
})

describe('isBlueprintRecommended', () => {
  const blueprintId = 'support-answerer'
  const requirement = getDaptaEquipmentForBlueprint(blueprintId)!
  const requiredTools = [...new Set(requirement.requiredPackIds.flatMap((id) => getDaptaPack(id)?.tools ?? []))]

  it('is false for a non-dapta slug', () => {
    expect(isBlueprintRecommended({ stripe: ['X'] }, blueprintId, 'stripe', requiredTools)).toBe(false)
  })

  it('is true immediately after applying the recommendation, false after any manual edit', () => {
    const recommended = applyBlueprintRecommendation({}, blueprintId, requiredTools)
    expect(isBlueprintRecommended(recommended, blueprintId, 'dapta', requiredTools)).toBe(true)

    const edited = toggleTool(recommended, 'dapta', recommended.dapta!, recommended.dapta![0])
    expect(isBlueprintRecommended(edited, blueprintId, 'dapta', requiredTools)).toBe(false)
  })
})

describe('computeEquipmentSave', () => {
  const original = [
    { slug: 'dapta', isGranted: true, definitionVersion: 3 },
    { slug: 'stripe', isGranted: false, definitionVersion: 1 },
    { slug: 'notion', isGranted: true, definitionVersion: 2 },
  ]

  it('includes every currently-selected connection in `connections`', () => {
    const save = computeEquipmentSave({ dapta: ['LIST_AGENTS'], stripe: null }, original)
    expect(save.connections).toEqual([
      { slug: 'dapta', tools: ['LIST_AGENTS'], definitionVersion: 3 },
      { slug: 'stripe', tools: null, definitionVersion: 1 },
    ])
  })

  it('revokes a connection that was granted but is no longer selected', () => {
    const save = computeEquipmentSave({}, original)
    expect(save.connections).toEqual([])
    expect(save.revoke).toEqual([
      { slug: 'dapta', definitionVersion: 3 },
      { slug: 'notion', definitionVersion: 2 },
    ])
  })

  it('omits a connection that was never granted and is still unselected from both lists', () => {
    const save = computeEquipmentSave({}, [{ slug: 'stripe', isGranted: false, definitionVersion: 1 }])
    expect(save.connections).toEqual([])
    expect(save.revoke).toEqual([])
  })
})
