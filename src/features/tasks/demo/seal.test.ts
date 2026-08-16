import { describe, expect, it } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

/**
 * The demo board's core safety property (demo-mode epic, PRP 04, hazard 1):
 * a demo drag/edit/create/delete must be STRUCTURALLY unable to reach the
 * real database — not merely guarded by an `if (demo)` check someone could
 * forget. Every write in this feature runs through `useDemoBoardStore`'s
 * own zustand actions and nowhere else, so the strongest proof available is
 * that this directory's source never imports any of the real-data code
 * paths in the first place.
 *
 * This is a source scan, not a stub-and-throw unit test, because there is
 * nothing to stub: if this test passes, `src/features/tasks/demo/` cannot
 * construct a Supabase client, cannot call `local-first`'s
 * `upsertLocalTask` (which queues to the real sync endpoint by default),
 * and cannot fetch `/api/tasks` or `/api/projects`. Verify it actually
 * catches a leak by temporarily adding one of the forbidden imports to any
 * file here — this test fails immediately.
 */

const DEMO_DIR = join(__dirname)
// Every pattern ends on a quote/backtick boundary and drops the `@/` alias
// requirement so it matches a RELATIVE import too (e.g. `../hooks/useTasks`
// from a file inside this same feature) — an absolute-only pattern like
// `@/features/tasks/hooks/useTasks` would silently miss that (found while
// writing PRP 06's equivalent test for Finanzas; fixed here retroactively
// after confirming the same gap existed in this file).
const FORBIDDEN_PATTERNS: Array<{ label: string; pattern: RegExp }> = [
  { label: 'Supabase client import', pattern: /lib\/supabase\/(client|server|service)['"`]/ },
  { label: 'local-first import (upsertLocalTask queues to the real sync endpoint)', pattern: /lib\/local-first['"`]/ },
  { label: 'real tasks store', pattern: /stores\/tasks-store['"`]/ },
  { label: 'real tasks hook', pattern: /hooks\/useTasks['"`]/ },
  { label: 'real projects store', pattern: /stores\/projects-store['"`]/ },
  { label: 'real projects hook', pattern: /hooks\/useProjects['"`]/ },
  { label: "fetch('/api/tasks'", pattern: /fetch\(['"`]\/api\/tasks/ },
  { label: "fetch('/api/projects'", pattern: /fetch\(['"`]\/api\/projects/ },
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

describe('demo board write-sealing (no path to the real database)', () => {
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
