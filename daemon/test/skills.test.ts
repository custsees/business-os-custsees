import { test } from 'node:test'
import assert from 'node:assert/strict'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadSkill, resolveSkills, SkillError, parseRemoteSkill, type Skill } from '../src/agent/skills.js'
import { readCachedSkills, writeCachedSkills } from '../src/agent/skills-config.js'

// skills.ts does not import config.js — these tests run with no daemon env.

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const skillsDir = path.join(__dirname, '..', 'skills')
const fixturesSkillsDir = path.join(__dirname, 'fixtures', 'skills')

test('loadSkill: finance-analyst resuelve al tool set + fragment esperados', () => {
  const skill = loadSkill(skillsDir, 'finance-analyst')
  assert.equal(skill.name, 'finance-analyst')
  assert.deepEqual(skill.tools, ['query_finances', 'query_finance_signals'])
  assert.ok(skill.promptFragment.length > 0)
  assert.match(skill.promptFragment, /query_finances/)
  assert.match(skill.promptFragment, /Propón, no ejecutes/)
  assert.match(skill.promptFragment, /stable_amount/)
})

test('resolveSkills: une tools y fragments de varios skills sin duplicados', () => {
  const { promptFragment, tools } = resolveSkills(skillsDir, ['finance-analyst', 'finance-analyst'])
  assert.deepEqual(tools, ['query_finances', 'query_finance_signals'])
  const occurrences = promptFragment.split('finance-analyst').length - 1
  assert.ok(occurrences >= 1)
})

test('resolveSkills: lista vacía ⇒ fragment vacío y sin tools', () => {
  const { promptFragment, tools } = resolveSkills(skillsDir, [])
  assert.equal(promptFragment, '')
  assert.deepEqual(tools, [])
})

test('loadSkill: un nombre inexistente lanza SkillError', () => {
  assert.throws(() => loadSkill(skillsDir, 'no-existe-de-verdad'), SkillError)
})

test('loadSkill: un skill.json inválido (falta name) lanza SkillError', () => {
  assert.throws(() => loadSkill(fixturesSkillsDir, 'broken-skill'), SkillError)
})

test('resolveSkills: prioritiza remoteSkills sobre disco si la clave existe', () => {
  const remoteSkills = new Map<string, Skill>([
    [
      'remote-custom-skill',
      {
        name: 'Remote Skill Name',
        description: 'Remote desc',
        category: 'test',
        promptFragment: 'Prompt desde remote map',
        tools: ['custom_remote_tool'],
        connections: [],
      },
    ],
  ])

  const { promptFragment, tools } = resolveSkills(skillsDir, ['remote-custom-skill', 'finance-analyst'], remoteSkills)
  assert.deepEqual(tools, ['custom_remote_tool', 'query_finances', 'query_finance_signals'])
  assert.match(promptFragment, /Prompt desde remote map/)
  assert.match(promptFragment, /query_finances/)
})

test('parseRemoteSkill: parsea un objeto raw válido y rechaza uno malformado', () => {
  const valid = parseRemoteSkill({
    id: 'my-skill',
    name: 'My Skill',
    description: 'A test skill',
    category: 'custom',
    tools: ['tool_a'],
    prompt: 'Do something',
  })
  assert.ok(valid)
  assert.equal(valid.id, 'my-skill')
  assert.equal(valid.skill.name, 'My Skill')
  assert.deepEqual(valid.skill.tools, ['tool_a'])

  const invalid = parseRemoteSkill({
    id: '', // id vacío es inválido
    name: 'Invalid Skill',
  })
  assert.equal(invalid, null)
})

test('writeCachedSkills / readCachedSkills: escribe y recupera la caché de skills', () => {
  const mockSkills = [
    { id: 'cached-skill', name: 'Cached Skill', tools: ['cached_tool'], prompt: 'Cached prompt' }
  ]
  writeCachedSkills(mockSkills)
  const restored = readCachedSkills()
  assert.ok(Array.isArray(restored))
  assert.equal(restored.length, 1)
  assert.equal((restored[0] as { id: string }).id, 'cached-skill')
})
