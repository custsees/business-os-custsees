import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseAgentsConfig, parseFetchedFleet, synthesizeDefaultAgent, AgentRegistryError } from '../src/agent/registry-core.js'
import type { Skill } from '../src/agent/skills.js'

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

test('agents.example.json: cada perfil se resuelve con su persona', () => {
  const raw = JSON.parse(fs.readFileSync(path.join(daemonRoot, 'agents.example.json'), 'utf8'))
  const agents = parseAgentsConfig(raw, daemonRoot, skillsDir, fallback)
  assert.ok(agents.length >= 3)
  assert.equal(agents.filter((a) => a.isDefault).length, 1, 'exactamente un agente por defecto')

  const operator = agents.find((a) => a.id === 'operator')
  const assistant = agents.find((a) => a.id === 'assistant')
  const eventsScout = agents.find((a) => a.id === 'events-scout')
  assert.ok(operator, 'debe existir el agente operator')
  assert.ok(assistant, 'debe existir el agente assistant')
  assert.ok(eventsScout, 'debe existir el agente events-scout')
  assert.equal(operator!.isDefault, true)
  assert.equal(assistant!.isDefault, false)
  assert.equal(eventsScout!.isDefault, false)

  assert.ok(operator!.personaFragment.length > 0)
  assert.ok(assistant!.personaFragment.length > 0)
  assert.notEqual(operator!.personaFragment, assistant!.personaFragment)

  assert.equal(operator!.model, 'claude-opus-5')
  assert.equal(assistant!.model, 'claude-sonnet-5')

  assert.equal(operator!.resolvedToolIds, undefined)
  assert.ok(operator!.canDelegateTo!.includes('assistant'))
  assert.ok(operator!.canDelegateTo!.includes('finance'))

  assert.deepEqual(
    [...assistant!.tools!].sort(),
    ['WebSearch', 'Read', 'notify_owner', 'query_events', 'query_tasks'].sort(),
  )
  assert.ok(!assistant!.tools!.includes('query_finances'), 'query_finances NO debe estar en los tools declarados')
  assert.ok(assistant!.resolvedToolIds!.includes('query_finances'), 'pero SÍ en resolvedToolIds vía el skill')
  assert.ok(assistant!.personaFragment.includes('finance-analyst'), 'la persona debe incluir la guía del SKILL.md equipado')

  assert.deepEqual(eventsScout!.tools, [])
  assert.deepEqual(
    [...eventsScout!.resolvedToolIds!].sort(),
    ['WebFetch', 'query_local_event_sources', 'store_local_events'].sort(),
  )
  assert.ok(eventsScout!.personaFragment.includes('eventos locales'), 'la persona debe incluir la guía del skill local-events-scout')
})

test('agents.example.json: el agente finance es least-privilege y ve el dinero de nadie más', () => {
  const raw = JSON.parse(fs.readFileSync(path.join(daemonRoot, 'agents.example.json'), 'utf8'))
  const finance = parseAgentsConfig(raw, daemonRoot, skillsDir, fallback).find((a) => a.id === 'finance')
  assert.ok(finance, 'debe existir el agente finance')

  for (const forbidden of ['create_task', 'update_task', 'create_event', 'query_tasks', 'query_events']) {
    assert.ok(!finance!.resolvedToolIds!.includes(forbidden), `${forbidden} no debería estar en el set de finance`)
  }
  for (const needed of ['import_movements', 'fetch_finance_document', 'store_memory', 'Read']) {
    assert.ok(finance!.resolvedToolIds!.includes(needed), `falta ${needed}`)
  }
  assert.deepEqual([...finance!.skills!].sort(), ['finance-analyst', 'statement-ingestion'])
  assert.match(finance!.personaFragment, /Nunca inventes una cifra/)
  assert.match(finance!.personaFragment, /statement-ingestion/)
  const entry = (raw.agents as { id: string; visibleToRoles?: string[] }[]).find((a) => a.id === 'finance')
  assert.deepEqual(entry!.visibleToRoles, ['owner', 'admin'])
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

test('parseFetchedFleet: persona inline, sin lectura de archivo', () => {
  const rows = [{ id: 'a', name: 'A', default: true, persona: 'Eres A.' }]
  const [agent] = parseFetchedFleet(rows, skillsDir, fallback)
  assert.equal(agent.personaFragment, 'Eres A.')
})

test('parseFetchedFleet: resuelven skills pasados en remoteSkills map', () => {
  const remoteSkills = new Map<string, Skill>([
    [
      'db-custom-skill',
      {
        name: 'DB Custom Skill',
        description: 'DB skill description',
        category: 'test',
        promptFragment: 'Prompt de skill en base de datos',
        tools: ['custom_db_tool'],
        connections: [],
      },
    ],
  ])

  const rows = [{ id: 'a', name: 'A', default: true, persona: 'Eres A.', tools: ['base_tool'], skills: ['db-custom-skill'] }]
  const [agent] = parseFetchedFleet(rows, skillsDir, fallback, remoteSkills)
  assert.ok(agent.resolvedToolIds!.includes('custom_db_tool'))
  assert.ok(agent.resolvedToolIds!.includes('base_tool'))
  assert.match(agent.personaFragment, /Prompt de skill en base de datos/)
})

test('parseFetchedFleet retains direct and Skill-derived Connected Action ids as separate axes', () => {
  const remoteSkills = new Map<string, Skill>([
    ['action-skill', { name: 'Action Skill', promptFragment: '', tools: ['send_update'], connections: [] }],
  ])
  const [agent] = parseFetchedFleet([
    { id: 'a', name: 'A', default: true, persona: 'Eres A.', tools: undefined, skills: ['action-skill'], customActionIds: ['send_update', 'other_action'] },
  ], skillsDir, fallback, remoteSkills)
  assert.deepEqual(agent.directCustomActionIds, ['send_update', 'other_action'])
  assert.deepEqual(agent.resolvedSkillToolIds, ['send_update'])
  assert.equal(agent.resolvedToolIds, undefined, 'unrestricted static tools remain a distinct axis')
})

test('parseFetchedFleet: directMcpToolGrants defaults to {} when mcpToolGrants is absent, and carries the map through unchanged when present', () => {
  const [withoutGrants] = parseFetchedFleet([
    { id: 'a', name: 'A', default: true, persona: 'Eres A.', mcpConnectionIds: ['dapta'] },
  ], skillsDir, fallback)
  assert.deepEqual(withoutGrants.directMcpToolGrants, {})

  const [withGrants] = parseFetchedFleet([
    { id: 'a', name: 'A', default: true, persona: 'Eres A.', mcpConnectionIds: ['dapta'], mcpToolGrants: { dapta: ['list_agents'] } },
  ], skillsDir, fallback)
  assert.deepEqual(withGrants.directMcpToolGrants, { dapta: ['list_agents'] })
})

test('parseFetchedFleet: filtra agentes inactivos (isActive: false)', () => {
  const rows = [
    { id: 'a', name: 'A', default: true, persona: 'Eres A.' },
    { id: 'b', name: 'B', persona: 'Eres B.', isActive: false },
  ]
  const agents = parseFetchedFleet(rows, skillsDir, fallback)
  assert.equal(agents.length, 1)
  assert.equal(agents[0].id, 'a')
})

test('parseFetchedFleet: cero activos ⇒ AgentRegistryError (no hay nada que servir)', () => {
  const rows = [{ id: 'a', name: 'A', default: true, persona: 'Eres A.', isActive: false }]
  assert.throws(() => parseFetchedFleet(rows, skillsDir, fallback), AgentRegistryError)
})

test('parseFetchedFleet: sin ningún default ⇒ NO lanza, usa el primero como default (con warning)', () => {
  const rows = [
    { id: 'a', name: 'A', persona: 'Eres A.' },
    { id: 'b', name: 'B', persona: 'Eres B.' },
  ]
  const agents = parseFetchedFleet(rows, skillsDir, fallback)
  assert.equal(agents.length, 2)
  assert.equal(agents.find((a) => a.id === 'a')!.isDefault, true)
  assert.equal(agents.find((a) => a.id === 'b')!.isDefault, false)
})

test('parseFetchedFleet: dos agentes default ⇒ NO lanza, se queda con el primero', () => {
  const rows = [
    { id: 'a', name: 'A', default: true, persona: 'Eres A.' },
    { id: 'b', name: 'B', default: true, persona: 'Eres B.' },
  ]
  const agents = parseFetchedFleet(rows, skillsDir, fallback)
  assert.equal(agents.find((a) => a.id === 'a')!.isDefault, true)
  assert.equal(agents.find((a) => a.id === 'b')!.isDefault, false)
})

test('parseFetchedFleet: sigue rechazando ids duplicados y skills inexistentes', () => {
  assert.throws(
    () => parseFetchedFleet([
      { id: 'a', name: 'A', default: true, persona: 'x' },
      { id: 'a', name: 'A2', persona: 'y' },
    ], skillsDir, fallback),
    AgentRegistryError,
  )
  assert.throws(
    () => parseFetchedFleet([
      { id: 'a', name: 'A', default: true, persona: 'x', skills: ['no-existe-de-verdad'] },
    ], skillsDir, fallback),
    AgentRegistryError,
  )
})
