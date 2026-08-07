import { describe, it, expect } from 'vitest'
import { ensureProjectForName } from './ensure-project'
import { PROJECT_COLOR_HEXES } from '../palette'
import type { createServiceClient } from '@/lib/supabase/service'

type ServiceClient = ReturnType<typeof createServiceClient>

/**
 * Hand-rolled fake matching exactly the three query shapes
 * ensureProjectForName issues against `projects` — no mocking library, per
 * this repo's established test style (see hire.test.ts). Not a general
 * Supabase stub; it throws on anything unexpected so a shape drift in the
 * implementation fails loudly here instead of silently in production.
 */
function createFakeService(opts: {
  existingRow?: { id: string; status: string } | null
  activeCount?: number
  insertError?: { message: string } | null
  insertedId?: string
}) {
  let insertCalls = 0
  let insertedRow: { name: string; color: string; position: number } | null = null

  const client = {
    from(table: string) {
      if (table !== 'projects') throw new Error(`unexpected table: ${table}`)
      return {
        select(_columns: string, selectOpts?: { count?: 'exact'; head?: boolean }) {
          if (selectOpts?.count === 'exact' && selectOpts?.head) {
            return {
              eq(_col: string, _val: string) {
                return Promise.resolve({ count: opts.activeCount ?? 0, data: null, error: null })
              },
            }
          }
          return {
            eq(_col: string, _val: string) {
              return {
                maybeSingle() {
                  return Promise.resolve({ data: opts.existingRow ?? null, error: null })
                },
              }
            },
          }
        },
        insert(row: { name: string; color: string; position: number }) {
          insertCalls += 1
          insertedRow = row
          return {
            select(_columns: string) {
              return {
                single() {
                  if (opts.insertError) {
                    return Promise.resolve({ data: null, error: opts.insertError })
                  }
                  return Promise.resolve({ data: { id: opts.insertedId ?? 'new-project-id' }, error: null })
                },
              }
            },
          }
        },
      }
    },
  }

  return {
    client: client as unknown as ServiceClient,
    insertCallCount: () => insertCalls,
    lastInsertedRow: () => insertedRow,
  }
}

describe('ensureProjectForName', () => {
  it('reuses an existing active project with zero inserts', async () => {
    const fake = createFakeService({ existingRow: { id: 'proj-1', status: 'active' } })
    const result = await ensureProjectForName(fake.client, 'Invoice Reconciliation', 'proj-1')
    expect(result).toEqual({ projectId: 'proj-1', created: false })
    expect(fake.insertCallCount()).toBe(0)
  })

  it('creates a fresh project when the existing one is closed', async () => {
    const fake = createFakeService({ existingRow: { id: 'proj-1', status: 'closed' }, activeCount: 3 })
    const result = await ensureProjectForName(fake.client, 'Invoice Reconciliation', 'proj-1')
    expect(result.created).toBe(true)
    expect(result.projectId).toBe('new-project-id')
    expect(fake.insertCallCount()).toBe(1)
    expect(fake.lastInsertedRow()).toEqual({
      name: 'Invoice Reconciliation',
      color: PROJECT_COLOR_HEXES[3 % PROJECT_COLOR_HEXES.length],
      position: 3,
    })
  })

  it('creates a fresh project when the existing id no longer resolves', async () => {
    const fake = createFakeService({ existingRow: null, activeCount: 0 })
    const result = await ensureProjectForName(fake.client, 'Invoice Reconciliation', 'stale-id')
    expect(result.created).toBe(true)
    expect(fake.insertCallCount()).toBe(1)
  })

  it('creates a project on first build (no prior id) with rotated palette color', async () => {
    const fake = createFakeService({ activeCount: 12 })
    const result = await ensureProjectForName(fake.client, 'Invoice Reconciliation', null)
    expect(result.created).toBe(true)
    expect(fake.lastInsertedRow()?.color).toBe(PROJECT_COLOR_HEXES[12 % PROJECT_COLOR_HEXES.length])
    expect(fake.lastInsertedRow()?.position).toBe(12)
  })

  it('surfaces an insert error instead of throwing', async () => {
    const fake = createFakeService({ activeCount: 0, insertError: { message: 'insert failed' } })
    const result = await ensureProjectForName(fake.client, 'Invoice Reconciliation', null)
    expect(result).toEqual({ projectId: null, created: false, error: 'insert failed' })
  })
})
