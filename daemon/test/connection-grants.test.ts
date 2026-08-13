import test from 'node:test'
import assert from 'node:assert/strict'
import { resolveEffectiveMcpConnectionIds } from '../src/agent/connection-grants.js'

const known = new Set(['gmail', 'notion'])

test('MCP connection grants are direct-or-Skill, deduplicated, and never inferred from an unrestricted tool scope', () => {
  assert.deepEqual(resolveEffectiveMcpConnectionIds({ directMcpConnectionIds: [], resolvedSkillConnectionIds: [] }, known), [])
  assert.deepEqual(resolveEffectiveMcpConnectionIds({ directMcpConnectionIds: ['gmail'], resolvedSkillConnectionIds: [] }, known), ['gmail'])
  assert.deepEqual(resolveEffectiveMcpConnectionIds({ directMcpConnectionIds: [], resolvedSkillConnectionIds: ['notion'] }, known), ['notion'])
  assert.deepEqual(resolveEffectiveMcpConnectionIds({ directMcpConnectionIds: ['gmail'], resolvedSkillConnectionIds: ['gmail', 'notion'] }, known), ['gmail', 'notion'])
})

test('a revoked, renamed, or never-active connection slug is dropped, not surfaced as a runtime grant', () => {
  assert.deepEqual(resolveEffectiveMcpConnectionIds({ directMcpConnectionIds: ['revoked-slug'], resolvedSkillConnectionIds: ['missing-slug'] }, known), [])
  assert.deepEqual(resolveEffectiveMcpConnectionIds({ directMcpConnectionIds: ['gmail'], resolvedSkillConnectionIds: [] }, new Set()), [])
})
