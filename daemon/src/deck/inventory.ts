import path from 'node:path'
import { config } from '../config.js'
import { log } from '../log.js'
import { registry } from '../agent/registry.js'
import { loadSkill, listSkillNames, skillSource, SkillError } from '../agent/skills.js'
import { qualifyToolId } from '../agent/tools/index.js'
import { scheduler } from '../scheduler/scheduler.js'
import { cronState } from '../scheduler/state.js'
import { sessionStore } from '../sessions/store.js'
import { scanTranscripts, invalidateScanCache, type SessionScanStats } from './transcripts.js'
import type {
  DeckAgentInfo,
  DeckCustomActionInfo,
  DeckCronInfo,
  DeckInventory,
  DeckSessionInfo,
  DeckSkillInfo,
  DeckToolUsage,
} from './types.js'
import type { PublicCustomAction } from '../agent/custom-actions-config.js'
import type { Skill } from '../agent/skills.js'

/**
 * Command Deck (PRP-01) — arma el inventario completo de la instalación:
 * skills + agentes (registry) + crons (scheduler) + sesiones y uso de tools
 * (transcripts SDK). Todo computado, nada persistido salvo la caché de scan.
 */

const RESULT_PREVIEW_CHARS = 280
const RESULT_FULL_CHARS = 4000
const PERSONA_EXCERPT_CHARS = 400

function skillsDir(): string {
  return path.join(path.dirname(config.AGENTS_CONFIG), 'skills')
}

function buildAgents(sessions: DeckSessionInfo[]): DeckAgentInfo[] {
  return registry.list().map((agent) => {
    const own = sessions.filter((s) => s.agentId === agent.id)
    const lastActiveAt = own.reduce<string | null>((max, s) => {
      const t = s.lastAt
      return t && (!max || t > max) ? t : max
    }, null)
    return {
      id: agent.id,
      name: agent.name,
      description: agent.description,
      model: agent.model,
      effort: agent.effort,
      isDefault: agent.isDefault,
      personaExcerpt: agent.personaFragment.slice(0, PERSONA_EXCERPT_CHARS),
      skills: agent.skills ?? [],
      tools: agent.effectiveAllowedTools,
      canDelegateTo: agent.canDelegateTo ?? [],
      sessions: own.length,
      lastActiveAt,
    }
  })
}

function buildCrons(): DeckCronInfo[] {
  return scheduler.list().tasks.map((task) => {
    const st = cronState.get(task.id)
    return {
      id: task.id,
      label: task.label,
      schedule: task.schedule,
      agentId: task.agentId,
      status: task.status,
      prompt: task.prompt,
      nextRun: task.next_run,
      lastRun: task.last_run,
      lastStatus: st.lastStatus,
      lastResultPreview: task.last_result ? task.last_result.slice(0, RESULT_PREVIEW_CHARS) : null,
      lastResult: task.last_result ? task.last_result.slice(0, RESULT_FULL_CHARS) : null,
    }
  })
}

function buildToolUsage(
  scans: SessionScanStats[],
  agentBySession: Map<string, string>,
): DeckToolUsage[] {
  const byTool = new Map<string, DeckToolUsage>()
  for (const scan of scans) {
    const agentId = agentBySession.get(scan.sessionId) ?? 'unknown'
    for (const [tool, count] of Object.entries(scan.toolCounts)) {
      let entry = byTool.get(tool)
      if (!entry) {
        entry = { tool, count: 0, lastUsedAt: null, byAgent: {} }
        byTool.set(tool, entry)
      }
      entry.count += count
      entry.byAgent[agentId] = (entry.byAgent[agentId] ?? 0) + count
      const last = scan.toolLastUsed[tool]
      if (last && (!entry.lastUsedAt || last > entry.lastUsedAt)) entry.lastUsedAt = last
    }
  }
  return [...byTool.values()].sort((a, b) => b.count - a.count)
}

function buildSkills(agents: DeckAgentInfo[], toolUsage: DeckToolUsage[]): DeckSkillInfo[] {
  const usageByTool = new Map(toolUsage.map((u) => [u.tool, u] as const))
  const dir = skillsDir()
  const remoteSkills = registry.getSkillsMap()
  const out: DeckSkillInfo[] = []

  for (const name of listSkillNames(dir, remoteSkills)) {
    let skill
    try {
      if (remoteSkills.has(name)) {
        skill = remoteSkills.get(name)!
      } else {
        skill = loadSkill(dir, name)
      }
    } catch (err) {
      // Un skill roto no debe tumbar el inventario — se reporta como entrada mínima.
      const issues = err instanceof SkillError ? err.issues.join('; ') : String(err)
      log.warn({ name, issues }, 'deck: skill ilegible — se lista sin detalle')
      out.push({
        name,
        description: undefined,
        category: 'general',
        tools: [],
        prompt: '',
        source: skillSource(name, dir, remoteSkills),
        usedByAgents: [],
        invocations: 0,
        lastInvokedAt: null,
      })
      continue
    }
    const usedByAgents = agents.filter((a) => a.skills.includes(name)).map((a) => a.id)
    let invocations = 0
    let lastInvokedAt: string | null = null
    for (const bare of skill.tools) {
      const usage = usageByTool.get(qualifyToolId(bare))
      if (!usage) continue
      for (const agentId of usedByAgents) {
        invocations += usage.byAgent[agentId] ?? 0
      }
      if (usage.lastUsedAt && (!lastInvokedAt || usage.lastUsedAt > lastInvokedAt)) {
        lastInvokedAt = usage.lastUsedAt
      }
    }
    out.push({
      name: skill.name,
      description: skill.description,
      category: skill.category ?? 'general',
      tools: skill.tools,
      prompt: skill.promptFragment,
      source: skillSource(name, dir, remoteSkills),
      usedByAgents,
      invocations,
      lastInvokedAt,
    })
  }
  return out.sort((a, b) => b.invocations - a.invocations || a.name.localeCompare(b.name))
}

/** Maps the daemon's public Action catalog and resolved grants into Deck-safe
 * observability. This intentionally knows nothing about Connections or HTTP
 * execution fields; the app overlays additional safe lifecycle provenance. */
export function buildCustomActions(
  actions: readonly PublicCustomAction[],
  agents: Array<{ id: string; directCustomActionIds: string[]; effectiveCustomActionIds: string[]; skills?: string[] }>,
  skills: ReadonlyMap<string, Skill>,
  toolUsage: DeckToolUsage[],
): DeckCustomActionInfo[] {
  return actions.map((action) => {
    const usage = toolUsage.find((entry) => entry.tool === `mcp__business-os__${action.id}`)
    return {
      id: action.id,
      name: action.name,
      description: action.description,
      provider: action.provider,
      state: 'active' as const,
      isActive: true as const,
      directAgentIds: agents.filter((agent) => agent.directCustomActionIds.includes(action.id)).map((agent) => agent.id),
      usedBySkills: [...skills.entries()].filter(([, skill]) => skill.tools.includes(action.id)).map(([id]) => id),
      originJobId: null,
      generatedSkillId: null,
      generatedCronId: null,
      invocations: usage?.count ?? 0,
      lastUsedAt: usage?.lastUsedAt ?? null,
      lastUseOk: null,
    }
  }).sort((a, b) => b.invocations - a.invocations || a.name.localeCompare(b.name))
}

export async function buildInventory(opts: { force?: boolean } = {}): Promise<DeckInventory> {
  if (opts.force) await invalidateScanCache()
  const scan = await scanTranscripts(opts.force ?? false)
  const sessionMap = await sessionStore.all()

  // sdkSessionId → chatKey/agentId (sessions.json es la fuente de "resumable").
  const bySdkId = new Map<string, { chatKey: string; agentId: string }>()
  for (const [chatKey, entry] of Object.entries(sessionMap)) {
    bySdkId.set(entry.sdkSessionId, { chatKey, agentId: entry.agentId })
  }
  const agentBySession = new Map<string, string>()
  for (const scanStats of scan.sessions) {
    const mapped = bySdkId.get(scanStats.sessionId)
    if (mapped) agentBySession.set(scanStats.sessionId, mapped.agentId)
  }

  const sessions: DeckSessionInfo[] = scan.sessions
    .map((s) => {
      const mapped = bySdkId.get(s.sessionId)
      return {
        chatKey: mapped?.chatKey ?? null,
        sdkSessionId: s.sessionId,
        agentId: mapped?.agentId ?? null,
        turns: s.turns,
        toolCalls: s.toolCalls,
        firstPrompt: s.firstPrompt,
        summary: s.summary,
        firstAt: s.firstAt,
        lastAt: s.lastAt,
        resumable: mapped !== undefined,
      }
    })
    .sort((a, b) => (b.lastAt ?? '').localeCompare(a.lastAt ?? ''))

  const toolUsage = buildToolUsage(scan.sessions, agentBySession)
  const agents = buildAgents(sessions)
  const skills = buildSkills(agents, toolUsage)
  const crons = buildCrons()
  const customActions = buildCustomActions([...registry.getCustomActions().values()], registry.list(), registry.getSkillsMap(), toolUsage)

  return {
    scannedAt: new Date().toISOString(),
    transcriptsAvailable: scan.available,
    skills,
    agents,
    crons,
    sessions,
    toolUsage,
    customActions,
  }
}
