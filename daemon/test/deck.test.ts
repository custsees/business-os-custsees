import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { loadSkill } from '../src/agent/skills.js'

// transcripts.ts importa config.js (exige OPENCLAW_GATEWAY_TOKEN) — se fija un
// valor dummy ANTES del import dinámico; ningún test toca red ni transcripts reales.
process.env.OPENCLAW_GATEWAY_TOKEN = process.env.OPENCLAW_GATEWAY_TOKEN || 'test-token'
const { extractSessionStats, normalizeTranscript } = await import('../src/deck/transcripts.js')
const { buildCustomActions } = await import('../src/deck/inventory.js')

function entry(type: 'user' | 'assistant', content: unknown, timestamp?: string) {
  return { type, timestamp, message: { role: type, content } }
}

test('extractSessionStats: cuenta turnos, tool_use y rangos de tiempo', () => {
  const entries = [
    entry('user', 'hola', '2026-07-01T10:00:00Z'),
    entry('assistant', [
      { type: 'text', text: 'voy a consultar' },
      { type: 'tool_use', name: 'mcp__business-os__query_tasks', id: 't1', input: {} },
    ], '2026-07-01T10:00:05Z'),
    entry('user', [{ type: 'tool_result', tool_use_id: 't1', content: '[]' }], '2026-07-01T10:00:06Z'),
    entry('assistant', [
      { type: 'tool_use', name: 'mcp__business-os__query_tasks', id: 't2', input: {} },
      { type: 'tool_use', name: 'WebFetch', id: 't3', input: {} },
    ], '2026-07-01T10:00:10Z'),
    entry('user', 'gracias', '2026-07-01T10:01:00Z'),
    { type: 'system', subtype: 'init' }, // metadato del SDK — se ignora
  ]
  const stats = extractSessionStats('s1', entries)
  assert.equal(stats.turns, 2) // tool_result NO es un turno humano
  assert.equal(stats.toolCalls, 3)
  assert.equal(stats.toolCounts['mcp__business-os__query_tasks'], 2)
  assert.equal(stats.toolCounts['WebFetch'], 1)
  assert.equal(stats.firstAt, '2026-07-01T10:00:00Z')
  assert.equal(stats.lastAt, '2026-07-01T10:01:00Z')
  assert.equal(stats.toolLastUsed['mcp__business-os__query_tasks'], '2026-07-01T10:00:10Z')
})

test('extractSessionStats: entradas con forma inesperada no rompen ni cuentan', () => {
  const stats = extractSessionStats('s2', [null, 42, 'raro', {}, { type: 'assistant' }, { type: 'assistant', message: { content: 'texto plano' } }])
  assert.equal(stats.turns, 0)
  assert.equal(stats.toolCalls, 0)
  assert.equal(stats.firstAt, null)
})

test('normalizeTranscript: user/assistant con texto y nombres de tools, sin payloads', () => {
  const entries = [
    entry('user', 'crea una tarea', '2026-07-01T10:00:00Z'),
    entry('assistant', [
      { type: 'text', text: 'creada ✅' },
      { type: 'tool_use', name: 'mcp__business-os__create_task', id: 't1', input: { title: 'SECRETO' } },
    ], '2026-07-01T10:00:05Z'),
    entry('user', [{ type: 'tool_result', tool_use_id: 't1', content: 'ok' }]),
    { type: 'system' },
  ]
  const norm = normalizeTranscript(entries)
  assert.equal(norm.length, 2) // el tool_result (sin texto ni tools) se omite
  assert.deepEqual(norm[0], { role: 'user', text: 'crea una tarea', tools: [], timestamp: '2026-07-01T10:00:00Z' })
  assert.equal(norm[1].role, 'assistant')
  assert.equal(norm[1].text, 'creada ✅')
  assert.deepEqual(norm[1].tools, ['mcp__business-os__create_task'])
  // El input de la tool jamás llega al contrato normalizado.
  assert.ok(!JSON.stringify(norm).includes('SECRETO'))
})

test('skill.json: category opcional fluye por loadSkill; ausente ⇒ undefined', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'deck-skills-'))
  fs.mkdirSync(path.join(dir, 'con-cat'))
  fs.writeFileSync(path.join(dir, 'con-cat', 'skill.json'), JSON.stringify({ name: 'con-cat', category: 'finance', tools: ['query_finanzas'] }))
  fs.writeFileSync(path.join(dir, 'con-cat', 'SKILL.md'), '# skill')
  fs.mkdirSync(path.join(dir, 'sin-cat'))
  fs.writeFileSync(path.join(dir, 'sin-cat', 'skill.json'), JSON.stringify({ name: 'sin-cat', tools: [] }))
  fs.writeFileSync(path.join(dir, 'sin-cat', 'SKILL.md'), '# skill')

  assert.equal(loadSkill(dir, 'con-cat').category, 'finance')
  assert.equal(loadSkill(dir, 'sin-cat').category, undefined)
})

test('deck Connected Actions: only public identity, grants, and safe usage are projected', () => {
  const actions = [{ id: 'send_update', name: 'Send update', description: 'Send a review update', provider: 'slack', inputParams: [] }]
  const agents = [{ id: 'operator', directCustomActionIds: ['send_update'], effectiveCustomActionIds: ['send_update'], skills: ['updates'] }]
  const skills = new Map([['updates', { name: 'updates', promptFragment: '', tools: ['send_update'], connections: [] }]])
  const usage = [{ tool: 'mcp__business-os__send_update', count: 3, lastUsedAt: '2026-08-10T10:00:00Z', byAgent: { operator: 3 } }]
  const result = buildCustomActions(actions, agents, skills, usage)
  assert.deepEqual(result[0], {
    id: 'send_update', name: 'Send update', description: 'Send a review update', provider: 'slack', state: 'active', isActive: true,
    directAgentIds: ['operator'], usedBySkills: ['updates'], originJobId: null, generatedSkillId: null, generatedCronId: null,
    invocations: 3, lastUsedAt: '2026-08-10T10:00:00Z', lastUseOk: null,
  })
  assert.ok(!JSON.stringify(result).match(/endpoint|payload|template|inputParams/i))
})
