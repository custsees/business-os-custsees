import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const migration = readFileSync(path.resolve(process.cwd(), 'supabase/migrations/20260813010000_mcp_revoke_rpc.sql'), 'utf8')

describe('revoke_mcp_connection RPC contract (dapta-mcp-integration PRP 02)', () => {
  it('locks the row, 404s a missing connection, and clears every agent grant before clearing the row itself', () => {
    expect(migration).toMatch(/where id = p_slug\s+for update/i)
    expect(migration).toMatch(/raise exception 'connection_not_found'/i)
    expect(migration).toMatch(/set mcp_connection_ids = array_remove\(coalesce\(mcp_connection_ids, '\{\}'::text\[\]\), p_slug\)/i)
    expect(migration).toMatch(/where coalesce\(mcp_connection_ids, '\{\}'::text\[\]\) @> array\[p_slug\]::text\[\]/i)
  })

  it('sets the row to revoked/inactive and clears both encrypted envelopes atomically, in the same statement', () => {
    expect(migration).toMatch(/set state = 'revoked',\s*\n\s*is_active = false/i)
    expect(migration).toMatch(/mcp_url_ciphertext = null/i)
    expect(migration).toMatch(/mcp_url_iv = null/i)
    expect(migration).toMatch(/mcp_url_tag = null/i)
    expect(migration).toMatch(/mcp_headers_ciphertext = null/i)
    expect(migration).toMatch(/mcp_headers_iv = null/i)
    expect(migration).toMatch(/mcp_headers_tag = null/i)
  })

  it('is service-role only, never callable by an authenticated browser session', () => {
    expect(migration).toMatch(/revoke all on function public\.revoke_mcp_connection\(text\) from public, anon, authenticated/i)
    expect(migration).toMatch(/grant execute on function public\.revoke_mcp_connection\(text\) to service_role/i)
  })
})
