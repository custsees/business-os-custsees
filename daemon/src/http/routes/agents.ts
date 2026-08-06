import type { IncomingMessage } from 'node:http'
import path from 'node:path'
import { route, json } from '../server.js'
import { registry } from '../../agent/registry.js'
import { scheduler } from '../../scheduler/scheduler.js'
import { listSkillNames } from '../../agent/skills.js'
import { EFFORTS, modelDescription, effortDescription } from '../../agent/commands.js'
import { getModelCatalogFresh } from '../../agent/model-catalog.js'
import { resolveLocale, type Locale } from '../../i18n.js'
import { DAEMON_ALLOWLIST_IDS } from '../../agent/tools/index.js'
import { config } from '../../config.js'

function localeFromQuery(req: IncomingMessage): Locale {
  const url = new URL(req.url ?? '/', 'http://internal')
  return resolveLocale(url.searchParams.get('locale'))
}

export function registerAgentRoutes(): void {
  // Flota resuelta (Supabase vía la app, o daemon/agents.json legacy — ver
  // PRPs/completed/13-agent-fleet-supabase-config.md) — usada por el picker de chat.
  // Deliberadamente delgado: id/name/description/model/effort/default/avatar/
  // color nada más. El detalle completo vive en agent_fleet_config, leído
  // directamente por la app — nunca a través de esto, para que un member no
  // vea config de otros agentes por este camino (ver
  // PRPs/completed/10-settings-tabs-and-agents-config.md). avatar/color (PRP
  // 22) se incluyen porque son identidad visual pública del agente en el
  // panel de /chat, no configuración sensible.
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

  // GET /agents/config — SOLO catálogos (tools/skills/models/efforts
  // disponibles) + effectiveAllowedTools por id, ya resuelto. El detalle
  // editable (nombre/descripción/persona/tools/skills/delegación) vive en
  // agent_fleet_config (Supabase) y lo lee directamente
  // /api/settings/agents en la app — este endpoint ya NO devuelve esos
  // campos, para no tener dos fuentes de verdad que puedan divergir.
  route('GET', '/agents/config', async (req, res) => {
    const locale = localeFromQuery(req)
    const list = registry.list()
    const skillsDir = path.join(path.dirname(config.AGENTS_CONFIG), 'skills')
    const catalog = await getModelCatalogFresh()
    json(res, 200, {
      agents: list.map((a) => ({ id: a.id, effectiveAllowedTools: a.effectiveAllowedTools })),
      capabilities: {
        tools: DAEMON_ALLOWLIST_IDS,
        skills: listSkillNames(skillsDir),
        agentIds: list.map((a) => a.id),
      },
      models: catalog.models.map((m) => ({ ...m, description: modelDescription(m.value, locale) })),
      efforts: EFFORTS.map((e) => ({ ...e, description: effortDescription(e.value, locale) })),
      discovery: catalog.discovery,
    })
  })

  // POST /agents/reload — la app lo llama justo después de un create/update/
  // disable exitoso en agent_fleet_config, para que el registro recargue de
  // inmediato en vez de esperar al refresh periódico (AGENTS_CONFIG_REFRESH_MS).
  // También es lo que la app llama tras un flip de autonomy.mode en Settings
  // (autonomy-family-mode PRP 06) — registry.reload() trae el nuevo modo,
  // y scheduler.resyncMode() arranca/para las instancias de croner de los
  // jobs con `mode` fijo para que coincidan de inmediato, sin esperar a que
  // alguno de ellos se edite individualmente.
  route('POST', '/agents/reload', async (_req, res) => {
    await registry.reload()
    scheduler.resyncMode()
    json(res, 200, { ok: true })
  })
}
