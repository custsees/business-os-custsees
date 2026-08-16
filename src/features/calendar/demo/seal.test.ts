import { describe, expect, it } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

/**
 * The demo calendar's core safety property (demo-mode epic, PRP 05,
 * mirroring PRP 04's `features/tasks/demo/seal.test.ts`): a demo
 * create/edit/delete must be structurally unable to reach Google or the
 * real mirror. Every write in this feature runs through
 * `useDemoCalendarStore`'s own actions and nowhere else, so the strongest
 * proof is that this directory's source never imports any of the
 * real-data code paths in the first place.
 *
 * Verify it actually catches a leak by temporarily adding one of the
 * forbidden imports to any file here — this test fails immediately.
 */

const DEMO_DIR = join(__dirname)
// Every pattern ends on a quote/backtick boundary and drops the `@/` alias
// requirement so it matches a RELATIVE import too (e.g. `../hooks/
// useCalendarCommandCenter` from a file inside this same feature) — an
// absolute-only pattern would silently miss that (the same gap found and
// fixed retroactively in `features/tasks/demo/seal.test.ts` while writing
// PRP 06's equivalent test for Finanzas).
const FORBIDDEN_PATTERNS: Array<{ label: string; pattern: RegExp }> = [
  { label: 'Supabase client import', pattern: /lib\/supabase\/(client|server|service)['"`]/ },
  { label: 'local-first import (upsertLocalEvent queues to the real sync endpoint)', pattern: /lib\/local-first['"`]/ },
  { label: 'real calendar hook', pattern: /hooks\/(useCalendarCommandCenter|useCronCalendarLayer|useGoogleCalendarConnections)['"`]/ },
  { label: "fetch('/api/calendar'", pattern: /fetch\(['"`]\/api\/calendar/ },
]

function listSourceFiles(dir: string): string[] {
  const entries = readdirSync(dir, { withFileTypes: true })
  const files: string[] = []
  for (const entry of entries) {
    if (entry.name.endsWith('.test.ts')) continue
    if (entry.isDirectory()) {
      if (entry.name === 'data') continue // fixture JSON only, not code
      files.push(...listSourceFiles(join(dir, entry.name)))
    } else if (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx')) {
      files.push(join(dir, entry.name))
    }
  }
  return files
}

describe('demo calendar write-sealing (no path to Google or the real mirror)', () => {
  const files = listSourceFiles(DEMO_DIR)

  it('found more than zero source files to scan (a passing empty scan would be meaningless)', () => {
    expect(files.length).toBeGreaterThan(0)
  })

  it.each(files.map((f) => [f] as const))('%s never imports a real-data write path', (file) => {
    const content = readFileSync(file, 'utf8')
    for (const { label, pattern } of FORBIDDEN_PATTERNS) {
      expect(pattern.test(content), `${file} matched forbidden pattern: ${label}`).toBe(false)
    }
  })
})
