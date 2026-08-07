import { describe, it, expect } from 'vitest'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { TOURS } from '../data/tours'

// The single most important file in the guided-tour epic (README "Known
// hazards" #1, anchor rot). Pure filesystem scan, no jsdom — fits the
// existing Node-env vitest config (vitest.config.mts). Mirrors
// scripts/i18n-lint.mjs's walk()/SKIP_DIRS rather than a real parser, for
// the same reason that script gives: fast and greppable beats correct-but-slow.

const SRC = join(import.meta.dirname, '..', '..', '..')
const SKIP_DIRS = new Set(['node_modules', '.next', 'dist', 'build', 'standalone'])
const DATA_TOUR_RE = /data-tour="([^"{}\n]+)"/g

function* walkTsx(dir: string): Generator<string> {
  for (const entry of readdirSync(dir)) {
    if (SKIP_DIRS.has(entry)) continue
    const full = join(dir, entry)
    const stat = statSync(full)
    if (stat.isDirectory()) {
      yield* walkTsx(full)
    } else if (entry.endsWith('.tsx')) {
      yield full
    }
  }
}

function collectRenderedAnchors(): Set<string> {
  const found = new Set<string>()
  for (const file of walkTsx(SRC)) {
    const content = readFileSync(file, 'utf8')
    DATA_TOUR_RE.lastIndex = 0
    let m: RegExpExecArray | null
    while ((m = DATA_TOUR_RE.exec(content))) {
      found.add(m[1])
    }
  }
  return found
}

function getPath(obj: unknown, path: string): unknown {
  return path.split('.').reduce<unknown>((acc, key) => {
    if (acc && typeof acc === 'object' && key in acc) {
      return (acc as Record<string, unknown>)[key]
    }
    return undefined
  }, obj)
}

const esMessages: unknown = JSON.parse(readFileSync(join(SRC, 'messages', 'es.json'), 'utf8'))
const enMessages: unknown = JSON.parse(readFileSync(join(SRC, 'messages', 'en.json'), 'utf8'))

const renderedAnchors = collectRenderedAnchors()
const registeredAnchors = new Set(
  TOURS.flatMap((tour) => tour.steps.map((step) => step.anchor).filter((a): a is string => a !== null)),
)

describe('tour anchor integrity', () => {
  it('every registered step.anchor is rendered as a literal data-tour attribute somewhere in src/', () => {
    const missing = [...registeredAnchors].filter((a) => !renderedAnchors.has(a))
    expect(missing).toEqual([])
  })

  it('every rendered data-tour attribute is referenced by at least one step', () => {
    const orphans = [...renderedAnchors].filter((a) => !registeredAnchors.has(a))
    expect(orphans).toEqual([])
  })

  it('step ids are unique within a tour, with title/body i18n keys in both locales', () => {
    for (const tour of TOURS) {
      const ids = tour.steps.map((step) => step.id)
      expect(new Set(ids).size, `duplicate step id within tour "${tour.id}"`).toBe(ids.length)

      for (const step of tour.steps) {
        const titleKey = `guide.tours.${tour.id}.steps.${step.id}.title`
        const bodyKey = `guide.tours.${tour.id}.steps.${step.id}.body`
        expect(typeof getPath(esMessages, titleKey), `es.json missing ${titleKey}`).toBe('string')
        expect(typeof getPath(enMessages, titleKey), `en.json missing ${titleKey}`).toBe('string')
        expect(typeof getPath(esMessages, bodyKey), `es.json missing ${bodyKey}`).toBe('string')
        expect(typeof getPath(enMessages, bodyKey), `en.json missing ${bodyKey}`).toBe('string')
      }
    }
  })
})
