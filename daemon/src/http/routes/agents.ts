import type { IncomingMessage } from 'node:http'
import path from 'node:path'
import { route, json, readJson } from '../server.js'
import { registry } from '../../agent/registry.js'
import { listSkillNames } from '../../agent/skills.js'
import { MODELS, EFFORTS, modelDescription, effortDescription } from '../../agent/commands.js'
import { resolveLocale, type Locale } from '../../i18n.js'
import { DAEMON_ALLOWLIST_IDS } from '../../agent/tools/index.js'
import { config } from '../../config.js'

function localeFromQuery(req: IncomingMessage): Locale {
  const url = new URL(req.url ?? '/', 'http://internal')
  return resolveLocale(url.searchParams.get('locale'))
}

export function registerAgentRoutes(): void {
  // Flota declarada en agents.json (PRP multi-agent 01) — usada por el picker de
  // chat. Deliberadamente delgado: id/name/description/model/effort/default nada
  // más. El detalle de tools/skills/persona vive en GET /agents/config (abajo),
  // que la app SOLO expone vía una ruta owner/admin-gated — nunca a través de
  // esto, para que un member no vea config de otros agentes por este camino
  // (ver PRPs/10-settings-tabs-and-agents-config.md).
  route('GET', '/agents', (_req, res) => {
    const agents = registry.list().map((a) => ({
      id: a.id,
      name: a.name,
      description: a.description,
      model: a.model,
      effort: a.effort,
      default: a.isDefault,
    }))
    json(res, 200, { agents })
  })

  // GET /agents/config — detalle completo para el tab de Agentes en Settings.
  route('GET', '/agents/config', (req, res) => {
    const locale = localeFromQuery(req)
    const list = registry.list()
    const skillsDir = path.join(path.dirname(config.AGENTS_CONFIG), 'skills')
    const agents = list.map((a) => ({
      id: a.id,
      name: a.name,
      description: a.description,
      model: a.model,
      effort: a.effort,
      default: a.isDefault,
      tools: a.tools ?? null,
      skills: a.skills ?? null,
      canDelegateTo: a.canDelegateTo ?? [],
      effectiveAllowedTools: a.effectiveAllowedTools,
      persona: a.personaFragment,
    }))
    json(res, 200, {
      agents,
      capabilities: {
        tools: DAEMON_ALLOWLIST_IDS,
        skills: listSkillNames(skillsDir),
        agentIds: list.map((a) => a.id),
      },
      models: MODELS.map((m) => ({ ...m, description: modelDescription(m.value, locale) })),
      efforts: EFFORTS.map((e) => ({ ...e, description: effortDescription(e.value, locale) })),
    })
  })

  // PUT /agents/:id — patch parcial. Ver registry.update() para la validación real.
  route('PUT', '/agents/:id', async (req, res, params) => {
    const body = await readJson(req)
    const result = registry.update(params.id, body)
    if (!result.ok) {
      json(res, result.status, { error: result.error })
      return
    }
    json(res, 200, { ok: true })
  })
}
