import { describe, expect, it } from 'vitest'
import fixture from './__fixtures__/tool-discovery-2026-08-13.json'
import { DAPTA_TOOL_POLICY } from './policy'
import {
  DAPTA_PACKS, GUIDANCE_PACK_ID, computeDefaultDaptaAllowedTools, daptaConfiguredPackIds, daptaPackForTool, normalizeDaptaSelection,
} from './packs'

const fixtureNames = new Set(fixture.tools.map((tool) => tool.name))

describe('DAPTA_PACKS structural closure', () => {
  it('has no duplicate pack ids', () => {
    const ids = DAPTA_PACKS.map((pack) => pack.id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('every referenced tool exists in the discovery fixture', () => {
    for (const pack of DAPTA_PACKS) {
      for (const tool of pack.tools) {
        expect(fixtureNames.has(tool), `${pack.id} references unknown tool ${tool}`).toBe(true)
      }
    }
  })

  it('every referenced tool has a policy', () => {
    for (const pack of DAPTA_PACKS) {
      for (const tool of pack.tools) {
        expect(DAPTA_TOOL_POLICY[tool], `${pack.id}'s ${tool} has no policy`).toBeDefined()
      }
    }
  })

  it('no restricted tool appears in any pack', () => {
    for (const pack of DAPTA_PACKS) {
      for (const tool of pack.tools) {
        expect(DAPTA_TOOL_POLICY[tool], `${pack.id} contains restricted tool ${tool}`).not.toBe('restricted')
      }
    }
  })

  it('every commit has its corresponding preview in the same management pack', () => {
    for (const pack of DAPTA_PACKS) {
      for (const tool of pack.tools) {
        if (!tool.startsWith('commit_')) continue
        const previewName = `preview_${tool.slice('commit_'.length)}`
        if (previewName in DAPTA_TOOL_POLICY) {
          expect(pack.tools, `${pack.id} has ${tool} without ${previewName}`).toContain(previewName)
        }
      }
    }
  })

  it('a tool never appears in more than one pack', () => {
    const seen = new Map<string, string>()
    for (const pack of DAPTA_PACKS) {
      for (const tool of pack.tools) {
        expect(seen.has(tool), `${tool} appears in both ${seen.get(tool)} and ${pack.id}`).toBe(false)
        seen.set(tool, pack.id)
      }
    }
  })

  it('covers every non-restricted fixture tool at least once, or leaves it deliberately Advanced-only', () => {
    // get_workspace_company_context is the one documented exception (safe,
    // but no curated pack fits it — Advanced-only by design, see policy.ts).
    const advancedOnly = new Set(['get_workspace_company_context'])
    const packed = new Set(DAPTA_PACKS.flatMap((pack) => pack.tools))
    for (const name of fixtureNames) {
      if (DAPTA_TOOL_POLICY[name] === 'restricted') continue
      if (advancedOnly.has(name)) continue
      expect(packed.has(name), `${name} is not in any pack and not documented as Advanced-only`).toBe(true)
    }
  })
})

describe('daptaPackForTool', () => {
  it('resolves a known tool to its pack', () => {
    expect(daptaPackForTool('list_agents')).toBe('voice-overview')
  })
  it('returns null for an unpacked tool', () => {
    expect(daptaPackForTool('get_workspace_company_context')).toBeNull()
  })
  it('returns null for a restricted tool', () => {
    expect(daptaPackForTool('get_flow_webhook_url')).toBeNull()
  })
})

describe('computeDefaultDaptaAllowedTools', () => {
  const defaults = computeDefaultDaptaAllowedTools()

  it('includes guidance', () => {
    const guidance = DAPTA_PACKS.find((pack) => pack.id === GUIDANCE_PACK_ID)!
    for (const tool of guidance.tools) expect(defaults).toContain(tool)
  })

  it('includes every defaultOn pack and nothing else', () => {
    const expected = new Set(DAPTA_PACKS.filter((pack) => pack.defaultOn).flatMap((pack) => pack.tools))
    expect(new Set(defaults)).toEqual(expected)
  })

  it('excludes every sensitive/off-by-default pack', () => {
    for (const pack of DAPTA_PACKS.filter((p) => !p.defaultOn)) {
      for (const tool of pack.tools) expect(defaults).not.toContain(tool)
    }
  })
})

describe('normalizeDaptaSelection', () => {
  it('adds guidance automatically when anything else is selected', () => {
    const result = normalizeDaptaSelection(['list_agents'])
    const guidance = DAPTA_PACKS.find((pack) => pack.id === GUIDANCE_PACK_ID)!
    for (const tool of guidance.tools) expect(result).toContain(tool)
  })

  it('leaves guidance out for a genuinely empty selection', () => {
    expect(normalizeDaptaSelection([])).toEqual([])
  })

  it('pulls in the matching preview when only the commit is selected', () => {
    const result = normalizeDaptaSelection(['commit_update_voice_agent'])
    expect(result).toContain('preview_update_voice_agent')
    expect(result).toContain('commit_update_voice_agent')
  })

  it('is idempotent', () => {
    const once = normalizeDaptaSelection(['commit_create_flow'])
    const twice = normalizeDaptaSelection(once)
    expect(new Set(twice)).toEqual(new Set(once))
  })
})

describe('daptaConfiguredPackIds', () => {
  it('returns empty for an empty selection', () => {
    expect(daptaConfiguredPackIds([])).toEqual([])
  })

  it('reports a pack only once every one of its tools is selected', () => {
    const meetings = DAPTA_PACKS.find((p) => p.id === 'meetings')!
    const allButOne = meetings.tools.slice(0, -1)
    expect(daptaConfiguredPackIds(allButOne)).not.toContain('meetings')
    expect(daptaConfiguredPackIds(meetings.tools)).toContain('meetings')
  })

  it('reports every fully-covered pack for a real full default selection', () => {
    const defaults = computeDefaultDaptaAllowedTools()
    const expected = DAPTA_PACKS.filter((p) => p.defaultOn).map((p) => p.id)
    expect(daptaConfiguredPackIds(defaults).sort()).toEqual([...expected].sort())
  })
})
