import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseAgentsConfig, synthesizeDefaultAgent, AgentRegistryError } from '../src/agent/registry-core.js'

// registry-core.ts deliberately does not import config.js (which requires
// OPENCLAW_GATEWAY_TOKEN) — these tests exercise that pure core directly, no
// daemon env needed. registry.ts (the config-wired singleton other daemon
// code consumes) is a thin wrapper over this file. skills.ts has the same
// property, so resolving agents.example.json's equipped skills here doesn't
// need the daemon env either.

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const daemonRoot = path.join(__dirname, '..')
const skillsDir = path.join(daemonRoot, 'skills')
const fallback = { model: 'fallback-model', effort: 'fallback-effort' }

test('sin agents.json: un agente por defecto derivado del env', () => {
  const agent = synthesizeDefaultAgent({ name: 'TestAgent', model: 'test-model', effort: 'test-effort' })
  assert.equal(agent.id, 'default')
  assert.equal(agent.name, 'TestAgent')
  assert.equal(agent.model, 'test-model')
  assert.equal(agent.effort, 'test-effort')
  assert.equal(agent.isDefault, true)
  assert.equal(agent.personaFragment, '')
  assert.equal(agent.resolvedToolIds, undefined)
})

test('agents.example.json: se resuelve a 3 perfiles, cada uno con su persona', () => {
  const raw = JSON.parse(fs.readFileSync(path.join(daemonRoot, 'agents.example.json'), 'utf8'))
  const agents = parseAgentsConfig(raw, daemonRoot, skillsDir, fallback)
  assert.equal(agents.length, 3)

  const operator = agents.find((a) => a.id === 'operator')
  const assistant = agents.find((a) => a.id === 'assistant')
  const eventsScout = agents.find((a) => a.id === 'events-scout')
  assert.ok(operator, 'debe existir el agente operator')
  assert.ok(assistant, 'debe existir el agente assistant')
  assert.ok(eventsScout, 'debe existir el agente events-scout')
  assert.equal(operator!.isDefault, true)
  assert.equal(assistant!.isDefault, false)
  assert.equal(eventsScout!.isDefault, false)

  // Personas leídas de disco, no vacías, y DISTINTAS entre sí.
  assert.ok(operator!.personaFragment.length > 0)
  assert.ok(assistant!.personaFragment.length > 0)
  assert.notEqual(operator!.personaFragment, assistant!.personaFragment)

  // model/effort declarados explícitamente ⇒ no cae al fallback.
  assert.equal(operator!.model, 'claude-opus-4-8')
  assert.equal(assistant!.model, 'claude-sonnet-5')

  // operator no declara `tools` ⇒ sin restricción (undefined, compat hacia atrás).
  assert.equal(operator!.resolvedToolIds, undefined)
  assert.deepEqual(operator!.canDelegateTo, ['assistant'])

  // assistant declara tools SIN query_finances — lo obtiene solo vía el skill
  // finance-analyst (que este test también resuelve, prueba real de la unión).
  assert.deepEqual(
    [...assistant!.tools!].sort(),
    ['WebSearch', 'Read', 'notify_owner', 'query_events', 'query_tasks'].sort(),
  )
  assert.ok(!assistant!.tools!.includes('query_finances'), 'query_finances NO debe estar en los tools declarados')
  assert.ok(assistant!.resolvedToolIds!.includes('query_finances'), 'pero SÍ en resolvedToolIds vía el skill')
  assert.ok(assistant!.personaFragment.includes('finance-analyst'), 'la persona debe incluir la guía del SKILL.md equipado')

  // events-scout declara tools:[] (no undefined) + el skill local-events-scout ⇒
  // resolvedToolIds es EXACTAMENTE lo que el skill otorga, least-privilege real (PRP 09).
  assert.deepEqual(eventsScout!.tools, [])
  assert.deepEqual(
    [...eventsScout!.resolvedToolIds!].sort(),
    ['WebFetch', 'query_local_event_sources', 'store_local_events'].sort(),
  )
  assert.ok(eventsScout!.personaFragment.includes('eventos locales'), 'la persona debe incluir la guía del skill local-events-scout')
})

test('agente sin model/effort propio cae al fallback', () => {
  const raw = { agents: [{ id: 'a', name: 'A', default: true }] }
  const [agent] = parseAgentsConfig(raw, daemonRoot, skillsDir, fallback)
  assert.equal(agent.model, fallback.model)
  assert.equal(agent.effort, fallback.effort)
})

test('agente con tools=[] pero sin skills: resolvedToolIds es un array vacío, no undefined', () => {
  const raw = { agents: [{ id: 'a', name: 'A', default: true, tools: [] }] }
  const [agent] = parseAgentsConfig(raw, daemonRoot, skillsDir, fallback)
  assert.deepEqual(agent.resolvedToolIds, [])
})

test('rechaza un skill inexistente', () => {
  const raw = { agents: [{ id: 'a', name: 'A', default: true, skills: ['no-existe-de-verdad'] }] }
  assert.throws(() => parseAgentsConfig(raw, daemonRoot, skillsDir, fallback), AgentRegistryError)
})

test('rechaza cero agentes default', () => {
  const raw = { agents: [{ id: 'a', name: 'A' }] }
  assert.throws(() => parseAgentsConfig(raw, daemonRoot, skillsDir, fallback), AgentRegistryError)
})

test('rechaza dos agentes default', () => {
  const raw = { agents: [
    { id: 'a', name: 'A', default: true },
    { id: 'b', name: 'B', default: true },
  ] }
  assert.throws(() => parseAgentsConfig(raw, daemonRoot, skillsDir, fallback), AgentRegistryError)
})

test('rechaza ids duplicados', () => {
  const raw = { agents: [
    { id: 'a', name: 'A', default: true },
    { id: 'a', name: 'A2' },
  ] }
  assert.throws(() => parseAgentsConfig(raw, daemonRoot, skillsDir, fallback), AgentRegistryError)
})

test('rechaza systemPromptFile ilegible', () => {
  const raw = { agents: [{ id: 'a', name: 'A', default: true, systemPromptFile: './no-existe-de-verdad.md' }] }
  assert.throws(() => parseAgentsConfig(raw, daemonRoot, skillsDir, fallback), AgentRegistryError)
})

test('rechaza un shape que no cumple el schema (agents no es array)', () => {
  assert.throws(() => parseAgentsConfig({ agents: 'nope' }, daemonRoot, skillsDir, fallback), AgentRegistryError)
})
