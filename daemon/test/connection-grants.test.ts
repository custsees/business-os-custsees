import test from 'node:test'
import assert from 'node:assert/strict'
import { resolveEffectiveComposioConnectionIds } from '../src/agent/connection-grants.js'

const known = new Set(['gmail', 'notion'])

test('Composio connection grants are direct-or-Skill, deduplicated, and never inferred from an unrestricted tool scope', () => {
  assert.deepEqual(resolveEffectiveComposioConnectionIds({ directComposioConnectionIds: [], resolvedSkillConnectionIds: [] }, known), [])
  assert.deepEqual(resolveEffectiveComposioConnectionIds({ directComposioConnectionIds: ['gmail'], resolvedSkillConnectionIds: [] }, known), ['gmail'])
  assert.deepEqual(resolveEffectiveComposioConnectionIds({ directComposioConnectionIds: [], resolvedSkillConnectionIds: ['notion'] }, known), ['notion'])
  assert.deepEqual(resolveEffectiveComposioConnectionIds({ directComposioConnectionIds: ['gmail'], resolvedSkillConnectionIds: ['gmail', 'notion'] }, known), ['gmail', 'notion'])
})

test('a revoked, renamed, or never-active connection slug is dropped, not surfaced as a runtime grant', () => {
  assert.deepEqual(resolveEffectiveComposioConnectionIds({ directComposioConnectionIds: ['revoked-slug'], resolvedSkillConnectionIds: ['missing-slug'] }, known), [])
  assert.deepEqual(resolveEffectiveComposioConnectionIds({ directComposioConnectionIds: ['gmail'], resolvedSkillConnectionIds: [] }, new Set()), [])
})
