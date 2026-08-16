import { describe, expect, it } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

/**
 * The demo chat's core safety property (demo-mode epic, PRP 08, mirroring
 * PRP 04/05/06's own `seal.test.ts`): must never import the real chat's
 * SSE streaming hook, a Supabase client, or fetch a real chat route.
 *
 * Verify it actually catches a leak by temporarily adding one of the
 * forbidden imports to any file here — this test fails immediately.
 */

const DEMO_DIR = join(__dirname)
const FORBIDDEN_PATTERNS: Array<{ label: string; pattern: RegExp }> = [
  { label: 'Supabase client import', pattern: /lib\/supabase\/(client|server|service)['"`]/ },
  { label: 'real chat hook (useChat)', pattern: /hooks\/useChat['"`]/ },
  { label: "fetch('/api/chat'", pattern: /fetch\(['"`]\/api\/chat/ },
]

function listSourceFiles(dir: string): string[] {
  const entries = readdirSync(dir, { withFileTypes: true })
  const files: string[] = []
  for (const entry of entries) {
    if (entry.name.endsWith('.test.ts')) continue
    if (entry.isDirectory()) {
      files.push(...listSourceFiles(join(dir, entry.name)))
    } else if (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx')) {
      files.push(join(dir, entry.name))
    }
  }
  return files
}

describe('demo chat write-sealing (no path to /api/chat or a real model turn)', () => {
  const files = listSourceFiles(DEMO_DIR)

  it('found more than zero source files to scan (a passing empty scan would be meaningless)', () => {
    expect(files.length).toBeGreaterThan(0)
  })

  it.each(files.map((f) => [f] as const))('%s never imports a real-data path', (file) => {
    const content = readFileSync(file, 'utf8')
    for (const { label, pattern } of FORBIDDEN_PATTERNS) {
      expect(pattern.test(content), `${file} matched forbidden pattern: ${label}`).toBe(false)
    }
  })
})
