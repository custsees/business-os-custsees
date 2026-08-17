import { describe, expect, it } from 'vitest'
import { CURATED_TOOLKITS, curatedSlugsForMode, isCuratedToolkit } from './curated'

describe('CURATED_TOOLKITS', () => {
  it('has unique, non-empty, slug-shaped entries', () => {
    expect(CURATED_TOOLKITS.length).toBeGreaterThan(0)
    const slugs = CURATED_TOOLKITS.map((t) => t.slug)
    expect(new Set(slugs).size).toBe(slugs.length)
    for (const slug of slugs) {
      expect(slug).toMatch(/^[a-z][a-z0-9_]*$/)
    }
  })
})

describe('isCuratedToolkit', () => {
  it('accepts a curated slug and rejects an uncurated one', () => {
    expect(isCuratedToolkit(CURATED_TOOLKITS[0].slug)).toBe(true)
    expect(isCuratedToolkit('definitely-not-a-real-toolkit')).toBe(false)
  })
})

describe('curatedSlugsForMode', () => {
  it('includes mode-agnostic toolkits in every mode', () => {
    const agnostic = CURATED_TOOLKITS.find((t) => !t.mode)!
    expect(curatedSlugsForMode('business')).toContain(agnostic.slug)
    expect(curatedSlugsForMode('family')).toContain(agnostic.slug)
    expect(curatedSlugsForMode(null)).toContain(agnostic.slug)
  })

  it('excludes a mode-scoped toolkit from the other mode', () => {
    const businessOnly = CURATED_TOOLKITS.find((t) => t.mode === 'business')!
    expect(curatedSlugsForMode('business')).toContain(businessOnly.slug)
    expect(curatedSlugsForMode('family')).not.toContain(businessOnly.slug)
  })

  it('shows everything when the installation mode is unresolved (null)', () => {
    const businessOnly = CURATED_TOOLKITS.find((t) => t.mode === 'business')!
    expect(curatedSlugsForMode(null)).toContain(businessOnly.slug)
    expect(curatedSlugsForMode(null).length).toBe(CURATED_TOOLKITS.length)
  })
})
