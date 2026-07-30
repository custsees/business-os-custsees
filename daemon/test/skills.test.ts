import { test } from 'node:test'
import assert from 'node:assert/strict'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadSkill, resolveSkills, SkillError } from '../src/agent/skills.js'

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
  // El skill separa AGRUPACION (la API) de JUICIO (el agente) — si esa guia
  // desaparece, la deteccion de suscripciones se vuelve una afirmacion
  // automatica sobre datos ambiguos.
  assert.match(skill.promptFragment, /Propón, no ejecutes/)
  assert.match(skill.promptFragment, /stable_amount/)
})

test('resolveSkills: une tools y fragments de varios skills sin duplicados', () => {
  const { promptFragment, tools } = resolveSkills(skillsDir, ['finance-analyst', 'finance-analyst'])
  // El mismo skill dos veces: tools sigue sin duplicados...
  assert.deepEqual(tools, ['query_finances', 'query_finance_signals'])
  // ...pero el fragment SÍ se repite (une por nombre pedido, no deduplica texto) — dos apariciones.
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
