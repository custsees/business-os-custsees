import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const migration = readFileSync(path.resolve(process.cwd(), 'supabase/migrations/20260810000000_daemon_custom_action_activation_bundles.sql'), 'utf8')

describe('database-owned Connected Action activation bundle contract', () => {
  it('locks the Action, creates/reuses the generated Skill, applies direct and equipped grants as sets, and preserves non-live evidence', () => {
    expect(migration).toMatch(/where id = p_action_id for update/i)
    expect(migration).toMatch(/insert into public\.daemon_skills/i)
    expect(migration).toMatch(/tools @> array\[p_action_id\]/i)
    expect(migration).toMatch(/set skills = \(select array_agg\(distinct id order by id\)/i)
    expect(migration).toMatch(/set custom_action_ids = \(select array_agg\(distinct id order by id\)/i)
    expect(migration).toMatch(/linked_kind, linked_ref, linked_label, self_reported/i)
    expect(migration).toMatch(/'tool', p_action_id, action_row\.name, false/i)
  })

  it('has a same-key replay result and rejects a changed plan without adding a second database bundle', () => {
    expect(migration).toMatch(/where action_id = p_action_id and idempotency_key = p_idempotency_key for update/i)
    expect(migration).toMatch(/if existing_activation\.plan_hash <> plan_hash then\s+raise exception 'activation_idempotency_conflict'/i)
    expect(migration).toMatch(/return existing_activation\.database_result/i)
    expect(migration).toMatch(/primary key \(action_id, idempotency_key\)/i)
  })

  it('keeps scheduler scheduling and enablement outside the database transaction', () => {
    expect(migration).not.toMatch(/cron expression|enabled\s*:=|crons\.json/i)
    expect(migration).toMatch(/grant execute on function public\.activate_daemon_custom_action_bundle[\s\S]*to service_role/i)
    expect(migration).toMatch(/revoke all on function public\.activate_daemon_custom_action_bundle[\s\S]*from public, anon, authenticated/i)
  })
})
