import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { GLOSSARY_CORE_IDEAS, GLOSSARY_TERMS } from './glossary'

// Bilingual-completeness guard for the Glossary tab (guide-glossary epic,
// PRP 03) — same idea as `./anchors.test.ts`'s tour-anchor check: read
// messages/*.json directly and fail loudly if any id this file declares is
// missing its i18n content in either locale. Content authoring for ~60
// entries × 2 locales is exactly the kind of thing that silently drifts
// without a test like this.

const SRC = join(import.meta.dirname, '..', '..', '..')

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

function expectNonEmptyString(locale: string, messages: unknown, path: string) {
  const fullPath = `guide.${path}`
  const value = getPath(messages, fullPath)
  expect(value, `${locale}: ${fullPath} should exist`).toEqual(expect.any(String))
  expect((value as string).length, `${locale}: ${fullPath} should not be empty`).toBeGreaterThan(0)
}

describe('glossary bilingual coverage', () => {
  it.each(GLOSSARY_CORE_IDEAS)('core idea "%s" has title+body in both locales', (id) => {
    for (const [locale, messages] of [['en', enMessages], ['es', esMessages]] as const) {
      expectNonEmptyString(locale, messages, `glossary.coreIdeas.items.${id}.title`)
      expectNonEmptyString(locale, messages, `glossary.coreIdeas.items.${id}.body`)
    }
  })

  it.each(GLOSSARY_TERMS)('term "$id" has name+body in both locales', ({ id }) => {
    for (const [locale, messages] of [['en', enMessages], ['es', esMessages]] as const) {
      expectNonEmptyString(locale, messages, `glossary.terms.${id}.name`)
      expectNonEmptyString(locale, messages, `glossary.terms.${id}.body`)
    }
  })

  it.each(['models', 'tools', 'platforms', 'jargon'] as const)('category "%s" is labeled in both locales', (id) => {
    for (const [locale, messages] of [['en', enMessages], ['es', esMessages]] as const) {
      expectNonEmptyString(locale, messages, `glossary.categories.${id}`)
    }
  })
})
