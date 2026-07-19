import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseAgentsConfig, synthesizeDefaultAgent, AgentRegistryError } from '../src/agent/registry-core.js'

// registry-core.ts deliberately does not import config.js (which requires
// OPENCLAW_GATEWAY_TOKEN) — these tests exercise that pure core directly, no
// daemon env needed. registry.ts (the config-wired singleton other daemon
// code consumes) is a thin wrapper over this file.

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const daemonRoot = path.join(__dirname, '..')
const fallback = { model: 'fallback-model', effort: 'fallback-effort' }

test('sin agents.json: un agente por defecto derivado del env', () => {
  const agent = synthesizeDefaultAgent({ name: 'TestAgent', model: 'test-model', effort: 'test-effort' })
  assert.equal(agent.id, 'default')
  assert.equal(agent.name, 'TestAgent')
  assert.equal(agent.model, 'test-model')
  assert.equal(agent.effort, 'test-effort')
  assert.equal(agent.isDefault, true)
  assert.equal(agent.personaFragment, '')
})

test('agents.example.json: se resuelve a 2 perfiles, cada uno con su persona', () => {
  const raw = JSON.parse(fs.readFileSync(path.join(daemonRoot, 'agents.example.json'), 'utf8'))
  const agents = parseAgentsConfig(raw, daemonRoot, fallback)
  assert.equal(agents.length, 2)

  const operator = agents.find((a) => a.id === 'operator')
  const assistant = agents.find((a) => a.id === 'assistant')
  assert.ok(operator, 'debe existir el agente operator')
  assert.ok(assistant, 'debe existir el agente assistant')
  assert.equal(operator!.isDefault, true)
  assert.equal(assistant!.isDefault, false)

  // Personas leídas de disco, no vacías, y DISTINTAS entre sí.
  assert.ok(operator!.personaFragment.length > 0)
  assert.ok(assistant!.personaFragment.length > 0)
  assert.notEqual(operator!.personaFragment, assistant!.personaFragment)

  // model/effort declarados explícitamente ⇒ no cae al fallback.
  assert.equal(operator!.model, 'claude-opus-4-8')
  assert.equal(assistant!.model, 'claude-sonnet-5')

  // tools/skills declarados aquí, ignorados hasta PRP 03 — pero deben sobrevivir el parseo.
  assert.deepEqual(assistant!.tools, ['query_tasks', 'query_events', 'query_finances', 'notify_owner', 'WebSearch', 'Read'])
})

test('agente sin model/effort propio cae al fallback', () => {
  const raw = { agents: [{ id: 'a', name: 'A', default: true }] }
  const [agent] = parseAgentsConfig(raw, daemonRoot, fallback)
  assert.equal(agent.model, fallback.model)
  assert.equal(agent.effort, fallback.effort)
})

test('rechaza cero agentes default', () => {
  const raw = { agents: [{ id: 'a', name: 'A' }] }
  assert.throws(() => parseAgentsConfig(raw, daemonRoot, fallback), AgentRegistryError)
})

test('rechaza dos agentes default', () => {
  const raw = { agents: [
    { id: 'a', name: 'A', default: true },
    { id: 'b', name: 'B', default: true },
  ] }
  assert.throws(() => parseAgentsConfig(raw, daemonRoot, fallback), AgentRegistryError)
})

test('rechaza ids duplicados', () => {
  const raw = { agents: [
    { id: 'a', name: 'A', default: true },
    { id: 'a', name: 'A2' },
  ] }
  assert.throws(() => parseAgentsConfig(raw, daemonRoot, fallback), AgentRegistryError)
})

test('rechaza systemPromptFile ilegible', () => {
  const raw = { agents: [{ id: 'a', name: 'A', default: true, systemPromptFile: './no-existe-de-verdad.md' }] }
  assert.throws(() => parseAgentsConfig(raw, daemonRoot, fallback), AgentRegistryError)
})

test('rechaza un shape que no cumple el schema (agents no es array)', () => {
  assert.throws(() => parseAgentsConfig({ agents: 'nope' }, daemonRoot, fallback), AgentRegistryError)
})
