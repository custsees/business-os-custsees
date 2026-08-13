import type { IncomingMessage } from 'node:http'
import path from 'node:path'
import { route, json } from '../server.js'
import { registry } from '../../agent/registry.js'
import { scheduler } from '../../scheduler/scheduler.js'
import { listSkillNames } from '../../agent/skills.js'
import { EFFORTS, modelDescription, effortDescription } from '../../agent/commands.js'
import { getModelCatalogFresh } from '../../agent/model-catalog.js'
import { resolveLocale, type Locale } from '../../i18n.js'
import { DAEMON_ALLOWLIST_IDS, TOOL_CATEGORIES } from '../../agent/tools/index.js'
import { config } from '../../config.js'

function localeFromQuery(req: IncomingMessage): Locale {
  const url = new URL(req.url ?? '/', 'http://internal')
  return resolveLocale(url.searchParams.get('locale'))
}

export function registerAgentRoutes(): void {
  // Flota resuelta (Supabase vía la app, o daemon/agents.json legacy — ver
  // PRPs/completed/13-agent-fleet-supabase-config.md) — usada por el picker de chat.
  route('GET', '/agents', (_req, res) => {
    const agents = registry.list().map((a) => ({
      id: a.id,
      name: a.name,
      description: a.description,
      model: a.model,
      effort: a.effort,
      default: a.isDefault,
      avatar: a.avatar,
      color: a.color,
    }))
    json(res, 200, { agents })
  })

  // GET /agents/config — SOLO catálogos (tools/skills/models/efforts disponibles)
  route('GET', '/agents/config', async (req, res) => {
    const locale = localeFromQuery(req)
    const list = registry.list()
    const skillsDir = path.join(path.dirname(config.AGENTS_CONFIG), 'skills')
    const catalog = await getModelCatalogFresh()
    const actions = [...registry.getCustomActions().values()].map((action) => ({ id: action.id, name: action.name, provider: action.provider }))
    json(res, 200, {
      agents: list.map((a) => ({ id: a.id, effectiveAllowedTools: a.effectiveAllowedTools, effectiveCustomActionIds: a.effectiveCustomActionIds })),
      capabilities: {
        tools: DAEMON_ALLOWLIST_IDS,
        toolCategories: TOOL_CATEGORIES,
        actions,
        actionCategory: { id: 'connected-actions', label: 'connectedActions', tools: actions.map((action) => action.id) },
        skills: listSkillNames(skillsDir, registry.getSkillsMap()),
        agentIds: list.map((a) => a.id),
      },
      models: catalog.models.map((m) => ({ ...m, description: modelDescription(m.value, locale) })),
      efforts: EFFORTS.map((e) => ({ ...e, description: effortDescription(e.value, locale) })),
      discovery: catalog.discovery,
    })
  })

  // POST /agents/reload — la app lo llama justo después de un create/update/disable exitoso
  route('POST', '/agents/reload', async (_req, res) => {
    await registry.reload()
    scheduler.resyncMode()
    json(res, 200, { ok: true })
  })
}
