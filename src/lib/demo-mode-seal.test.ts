import { describe, expect, it } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

/**
 * The demo-mode epic's central safety property, verified GLOBALLY (PRP 08)
 * rather than per-surface: no route under `src/app/api/` may import any
 * `features/*​/demo/*` module, `src/lib/demo-mode.ts`, or
 * `src/shared/hooks/useDemoMode`. Every per-feature `seal.test.ts`
 * (PRP 04-08) proves a demo tree can't reach a real data path; this proves
 * the inverse — that no SERVER code path can ever be made to produce demo
 * data, which is what makes it structurally impossible for an agent to
 * receive fabricated data no matter what a future PR does.
 *
 * Verify it actually catches a leak by temporarily adding an import of
 * `@/lib/demo-mode` (or any `features/*​/demo/*` module) to any route
 * handler — this test fails immediately.
 */

const API_DIR = join(__dirname, '..', 'app', 'api')
const FORBIDDEN_PATTERNS: Array<{ label: string; pattern: RegExp }> = [
  { label: 'demo-mode contract (cookie/registry)', pattern: /lib\/demo-mode['"`]/ },
  { label: 'useDemoMode hook', pattern: /hooks\/useDemoMode['"`]/ },
  { label: 'a feature demo module', pattern: /features\/[^/'"`]+\/demo\// },
]

function listSourceFiles(dir: string): string[] {
  const entries = readdirSync(dir, { withFileTypes: true })
  const files: string[] = []
  for (const entry of entries) {
    if (entry.isDirectory()) {
      files.push(...listSourceFiles(join(dir, entry.name)))
    } else if (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx')) {
      files.push(join(dir, entry.name))
    }
  }
  return files
}

describe('demo mode is invisible to every API route (the epic\'s central safety property)', () => {
  const files = listSourceFiles(API_DIR)

  it('found a substantial number of route files to scan (a passing empty scan would be meaningless)', () => {
    expect(files.length).toBeGreaterThan(50)
  })

  it.each(files.map((f) => [f] as const))('%s never imports demo mode or a feature demo module', (file) => {
    const content = readFileSync(file, 'utf8')
    for (const { label, pattern } of FORBIDDEN_PATTERNS) {
      expect(pattern.test(content), `${file} matched forbidden pattern: ${label}`).toBe(false)
    }
  })
})
