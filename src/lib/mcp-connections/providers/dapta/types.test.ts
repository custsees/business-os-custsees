import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const source = readFileSync(path.resolve(process.cwd(), 'src/lib/mcp-connections/providers/dapta/types.ts'), 'utf8')

// Grep-based, not a runtime object check, on purpose: TypeScript interfaces
// don't exist at runtime, so the only way to guarantee DaptaSafeConnection
// (the actual GET .../connection response shape) can never widen to include
// a secret-shaped field is to check its own source definition directly — if
// a future edit adds `apiKey`/`ciphertext`/`iv`/`tag`/`headers` here, this
// fails immediately rather than relying on every future PR remembering the
// rule (dapta-mcp-integration PRP 02 security requirement).
const BANNED_FIELD_PATTERN = /apiKey|ciphertext|\biv\b|\btag\b|headers|secretKey/i

function extractInterfaceBody(name: string): string {
  const match = new RegExp(`interface ${name} \\{([\\s\\S]*?)\\n\\}`).exec(source)
  if (!match) throw new Error(`interface ${name} not found in dapta/types.ts`)
  return match[1]
}

describe('DaptaSafeConnection never represents secret-bearing material', () => {
  it('has no ciphertext/iv/tag/headers/apiKey field in its own definition', () => {
    const body = extractInterfaceBody('DaptaSafeConnection')
    expect(body).not.toMatch(BANNED_FIELD_PATTERN)
  })

  it('DaptaProviderMetadata (what provider_metadata jsonb stores) is equally clean', () => {
    const body = extractInterfaceBody('DaptaProviderMetadata')
    expect(body).not.toMatch(BANNED_FIELD_PATTERN)
  })
})
