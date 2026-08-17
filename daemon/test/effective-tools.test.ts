import test from 'node:test'
import assert from 'node:assert/strict'
import { effectiveToolsForAgent } from '../src/agent/effective-tools.js'

// agent-mcp-equipment PRP 04, decision 2 — this fixture and every case
// below is a deliberate line-for-line mirror of
// src/lib/mcp-connections/effective-tools.test.ts's own ALLOWED/POLICIES
// and test cases. The two runtimes (vitest vs node:test) can't share one
// literal file across the app/daemon workspace boundary, but keeping the
// inputs and expectations identical means a human diffing the two files
// immediately sees any divergence between the app-side and daemon-side
// copies of this logic.
const POLICIES = {
  LIST_AGENTS: 'safe_read',
  GET_CALL_DETAIL: 'sensitive_read',
  CREATE_AGENT: 'commit',
  DELETE_WORKSPACE: 'restricted',
} as const
const ALLOWED = ['LIST_AGENTS', 'GET_CALL_DETAIL', 'CREATE_AGENT', 'DELETE_WORKSPACE']

test('returns every non-restricted workspace tool when the agent has no grant entry (undefined ⇒ all)', () => {
  assert.deepEqual(effectiveToolsForAgent(ALLOWED, POLICIES, undefined), ['LIST_AGENTS', 'GET_CALL_DETAIL', 'CREATE_AGENT'])
})

test('returns nothing for an explicit empty grant, distinct from undefined', () => {
  assert.deepEqual(effectiveToolsForAgent(ALLOWED, POLICIES, []), [])
})

test('intersects a narrowing grant with the workspace ceiling', () => {
  assert.deepEqual(effectiveToolsForAgent(ALLOWED, POLICIES, ['LIST_AGENTS']), ['LIST_AGENTS'])
})

test('drops a grant naming a tool the workspace no longer enables', () => {
  assert.deepEqual(effectiveToolsForAgent(ALLOWED, POLICIES, ['LIST_AGENTS', 'SOME_REMOVED_TOOL']), ['LIST_AGENTS'])
})

test('never returns a restricted tool even if somehow named in the grant', () => {
  assert.deepEqual(effectiveToolsForAgent(ALLOWED, POLICIES, ['DELETE_WORKSPACE']), [])
})

test('never returns a restricted tool for an undefined (all) grant either', () => {
  assert.ok(!effectiveToolsForAgent(ALLOWED, POLICIES, undefined).includes('DELETE_WORKSPACE'))
})
