import fs from 'node:fs'
import path from 'node:path'
import { z } from 'zod'
import { log } from '../log.js'
import { resolveSkills, type Skill } from './skills.js'

// Núcleo puro del registro de agentes — deliberadamente SIN import de
// config.js. config.ts exige OPENCLAW_GATEWAY_TOKEN (sin default) y falla al
// importarse sin él; este archivo existe para que registry.test.ts pueda
// probar el parseo/validación sin necesitar el entorno completo del daemon
// (mismo motivo que log.ts evita depender de config.js — ver ese archivo).
// skills.ts tiene la MISMA propiedad (sin config.js), así que importarlo aquí
// no rompe esa garantía. registry.ts es el wrapper delgado que sí lee
// config.js, y además hace la intersección final con el techo del daemon
// (tools/index.ts, que SÍ arrastra config.js vía mc/client.ts) — ver ese archivo.

const agentSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  description: z.string().optional(),
  /** Ruta legacy (daemon/agents.json, un solo archivo local) — ver readPersonaFile. */
  systemPromptFile: z.string().optional(),
  /** Texto de persona ya resuelto (flota vía Supabase, PRP 13) — gana sobre systemPromptFile si está presente. */
  persona: z.string().optional(),
  model: z.string().optional(),
  effort: z.string().optional(),
  default: z.boolean().optional().default(false),
  /** Soft-disable (PRP 13): false oculta el agente de pickers/delegación sin borrar su fila/historial. */
  isActive: z.boolean().optional().default(true),
  tools: z.array(z.string()).optional(),
  customActionIds: z.array(z.string()).nullable().optional(),
  mcpConnectionIds: z.array(z.string()).nullable().optional(),
  /** agent-mcp-equipment PRP 04: connection slug -> granted tool names, mirroring the app's agent_fleet_config.mcp_tool_grants. A slug absent from this map means every tool that connection currently has enabled — the same "absent means all" default PRP 01 established app-side. */
  mcpToolGrants: z.record(z.string(), z.array(z.string())).nullable().optional(),
  skills: z.array(z.string()).optional(),
  canDelegateTo: z.array(z.string()).optional(),
  /** agent-mcp-equipment PRP 04: who can even select/chat with this agent app-side (agent_fleet_config.visible_to_roles, DB not-null). The daemon has no other use for this today — it exists solely so delegation-roster.ts can decide which teammates are safe to mention to the default agent's audience without threading a new per-turn requester-role field through the whole chat API contract. */
  visibleToRoles: z.array(z.string()).optional(),
  /** Visual identity for the /chat agent panel (PRP 22) — a short glyph/emoji + a CSS color. Both optional: absent ⇒ the client derives a fallback. */
  avatar: z.string().optional(),
  color: z.string().optional(),
})

const agentsFileSchema = z.object({
  agents: z.array(agentSchema).min(1, 'la flota debe declarar al menos un agente'),
})

export type AgentConfigEntry = z.infer<typeof agentSchema>

/** Perfil resuelto de un agente: lo que el motor y las rutas HTTP consumen. */
export interface AgentProfile {
  id: string
  name: string
  description?: string
  /** Persona completa: systemPromptFile/persona del agente + SKILL.md de cada skill equipado, unidos. */
  personaFragment: string
  model: string
  effort: string
  isDefault: boolean
  isActive: boolean
  /** Visual identity for the /chat agent panel (PRP 22) — undefined ⇒ client derives a fallback. */
  avatar?: string
  color?: string
  /** agent-mcp-equipment PRP 04 — ver el comentario en agentSchema. */
  visibleToRoles?: string[]
  /** Tal como se declararon en la fuente (introspección/GET /agents) — no usar para scoping, ver resolvedToolIds. */
  tools?: string[]
  skills?: string[]
  canDelegateTo?: string[]
  /**
   * `tools` ∪ tools de cada skill equipado, bare ids, SIN intersectar aún con
   * el techo del daemon ni cualificar a nombres MCP (eso es de registry.ts,
   * que sí puede importar tools/index.ts). `undefined` ⇔ el agente no declaró
   * `tools` ⇒ "usa el set completo" (compat hacia atrás) — los skills en ese
   * caso solo aportan guía de prompt, no tools nuevas (ya tiene todo).
   */
  resolvedToolIds?: string[]
  resolvedSkillToolIds: string[]
  directCustomActionIds: string[]
  /** mcp_connections ids (slugs) this agent is directly granted, any provider (mcp-app-connections decisión 6 — siempre explícito, nunca inferido de `tools: null`). */
  directMcpConnectionIds: string[]
  /** agent-mcp-equipment PRP 04: connection slug -> granted tool names. Slug ausente ⇒ todas las tools que esa conexión tenga habilitadas hoy (el techo workspace-wide sigue siendo el límite — ver effective-tools.ts). */
  directMcpToolGrants: Record<string, string[]>
  /** Slugs que aportan los skills equipados (decisión 8 — "equipar un skill, obtener sus conexiones"). */
  resolvedSkillConnectionIds: string[]
}

/** Agrupa los issues de validación de un intento de carga fallido. */
export class AgentRegistryError extends Error {
  constructor(public issues: string[]) {
    super(`configuración de flota inválida:\n${issues.map((i) => `  - ${i}`).join('\n')}`)
  }
}

function readPersonaFile(configDir: string, file: string | undefined): string {
  if (!file) return ''
  const resolved = path.isAbsolute(file) ? file : path.join(configDir, file)
  try {
    return fs.readFileSync(resolved, 'utf8').trim()
  } catch (err) {
    throw new AgentRegistryError([
      `systemPromptFile no se pudo leer: ${resolved} (${err instanceof Error ? err.message : String(err)})`,
    ])
  }
}

/**
 * Persona propia del agente (sin skills todavía): `persona` (texto ya
 * resuelto — fila de Supabase, PRP 13) gana si viene no-vacío; si no,
 * `systemPromptFile` (ruta legacy), solo resoluble cuando hay un `configDir`
 * — la flota fetcheada de la app nunca trae `systemPromptFile` poblado
 * (ese campo es puramente informativo/de migración en la fila; ver
 * PRPs/completed/13-agent-fleet-supabase-config.md).
 */
function resolveOwnPersona(e: AgentConfigEntry, configDir: string | null): string {
  if (e.persona !== undefined && e.persona.trim().length > 0) return e.persona.trim()
  if (configDir) return readPersonaFile(configDir, e.systemPromptFile)
  return ''
}

function buildProfile(
  e: AgentConfigEntry,
  configDir: string | null,
  skillsDir: string,
  fallback: { model: string; effort: string },
  remoteSkills?: Map<string, Skill>,
): AgentProfile {
  const ownPersona = resolveOwnPersona(e, configDir)
  let skillFragment = ''
  let skillTools: string[] = []
  let skillConnections: string[] = []
  if (e.skills && e.skills.length > 0) {
    let resolved: { promptFragment: string; tools: string[]; connections: string[] }
    try {
      resolved = resolveSkills(skillsDir, e.skills, remoteSkills)
    } catch (err) {
      const issues = err instanceof Error ? [err.message] : [String(err)]
      throw new AgentRegistryError([`agente "${e.id}": ${issues.join('; ')}`])
    }
    skillFragment = resolved.promptFragment
    skillTools = resolved.tools
    skillConnections = resolved.connections
  }
  const personaFragment = [ownPersona, skillFragment].filter(Boolean).join('\n\n')
  const resolvedToolIds = e.tools === undefined ? undefined : [...new Set([...e.tools, ...skillTools])]

  return {
    id: e.id,
    name: e.name,
    description: e.description,
    personaFragment,
    model: e.model ?? fallback.model,
    effort: e.effort ?? fallback.effort,
    isDefault: e.default ?? false,
    isActive: e.isActive ?? true,
    tools: e.tools,
    skills: e.skills,
    canDelegateTo: e.canDelegateTo,
    resolvedToolIds,
    resolvedSkillToolIds: skillTools,
    directCustomActionIds: e.customActionIds ?? [],
    directMcpConnectionIds: e.mcpConnectionIds ?? [],
    directMcpToolGrants: e.mcpToolGrants ?? {},
    resolvedSkillConnectionIds: skillConnections,
    avatar: e.avatar,
    color: e.color,
    visibleToRoles: e.visibleToRoles,
  }
}

function checkDuplicateIds(entries: AgentConfigEntry[]): void {
  const seen = new Set<string>()
  const dupes = new Set<string>()
  for (const e of entries) {
    if (seen.has(e.id)) dupes.add(e.id)
    seen.add(e.id)
  }
  if (dupes.size > 0) {
    throw new AgentRegistryError([`ids duplicados: ${[...dupes].join(', ')}`])
  }
}

/**
 * `configDir` es el directorio desde el que se resuelven los
 * `systemPromptFile` relativos (el directorio de agents.json — ruta LEGACY,
 * ver daemon/README.md). `skillsDir` es de donde se cargan los skills
 * equipados (ver ./skills.ts) — un skill inexistente o mal formado hace
 * fallar la carga completa, igual que un `systemPromptFile` ilegible: un
 * agente que "cree" tener una tool/guía que en realidad no cargó es un gap
 * silencioso de comportamiento, no un warning. `fallback` es el model/effort
 * a usar cuando un agente no declara el suyo.
 *
 * Fail-fast: agents.json lo edita a mano un humano, así que un error de forma
 * debe tumbar el arranque, no degradarse en silencio — ver parseFetchedFleet
 * para el contraste con la flota vía Supabase.
 */
export function parseAgentsConfig(
  raw: unknown,
  configDir: string,
  skillsDir: string,
  fallback: { model: string; effort: string },
  remoteSkills?: Map<string, Skill>,
): AgentProfile[] {
  const parsed = agentsFileSchema.safeParse(raw)
  if (!parsed.success) {
    throw new AgentRegistryError(parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`))
  }

  const entries = parsed.data.agents
  checkDuplicateIds(entries)

  const defaults = entries.filter((e) => e.default)
  if (defaults.length !== 1) {
    throw new AgentRegistryError([
      `debe haber exactamente un agente con "default": true (encontrados: ${defaults.length})`,
    ])
  }

  return entries.map((e) => buildProfile(e, configDir, skillsDir, fallback, remoteSkills))
}

/**
 * Flota fetcheada de `GET /api/openclaw/agents-config` (PRP 13) — sin
 * `configDir`: las personas ya vienen resueltas como texto (`persona`), nunca
 * como `systemPromptFile`. Filtra inactivos (`isActive: false`, soft-disable)
 * antes de validar.
 *
 * A diferencia de `parseAgentsConfig`, NO es fail-fast sobre "cuántos
 * default": esta flota vive en una base de datos que un admin edita en
 * caliente desde la UI, así que un momento transitorio sin default (p.ej.
 * entre dos escrituras) no debe tumbar un daemon que ya estaba corriendo —
 * se registra un warning y se usa el primer activo como default en su lugar
 * (o se apagan los defaults de más, si hay más de uno). Duplicados o skills
 * inválidos siguen siendo fatales: son bugs de datos, no transitorios de
 * edición normal.
 */
export function parseFetchedFleet(
  rows: unknown,
  skillsDir: string,
  fallback: { model: string; effort: string },
  remoteSkills?: Map<string, Skill>,
): AgentProfile[] {
  const parsed = agentsFileSchema.safeParse({ agents: rows })
  if (!parsed.success) {
    throw new AgentRegistryError(parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`))
  }

  const entries = parsed.data.agents.filter((e) => e.isActive ?? true)
  if (entries.length === 0) {
    throw new AgentRegistryError(['la flota remota no tiene ningún agente activo'])
  }
  checkDuplicateIds(entries)

  const defaults = entries.filter((e) => e.default)
  if (defaults.length === 0) {
    log.warn({ ids: entries.map((e) => e.id) }, 'flota remota sin default activo — se usa el primero como default')
    entries[0].default = true
  } else if (defaults.length > 1) {
    log.warn({ ids: defaults.map((e) => e.id) }, 'flota remota con más de un default activo — se usa el primero')
    for (const e of defaults.slice(1)) e.default = false
  }

  return entries.map((e) => buildProfile(e, null, skillsDir, fallback, remoteSkills))
}

/** El agente único "de siempre" cuando no hay flota configurada — preserva el comportamiento previo byte a byte. */
export function synthesizeDefaultAgent(opts: {
  name: string
  agentMdPath?: string
  model: string
  effort: string
}): AgentProfile {
  let personaFragment = ''
  if (opts.agentMdPath) {
    try {
      personaFragment = fs.readFileSync(opts.agentMdPath, 'utf8').trim()
    } catch (err) {
      log.warn({ err, path: opts.agentMdPath }, 'AGENT_MD no se pudo leer; se ignora')
    }
  }
  return {
    id: 'default',
    name: opts.name,
    personaFragment,
    model: opts.model,
    effort: opts.effort,
    isDefault: true,
    isActive: true,
    // Sin tools/skills declarables por env — este agente siempre tiene el set completo (compat).
    resolvedToolIds: undefined,
    resolvedSkillToolIds: [],
    directCustomActionIds: [],
    directMcpConnectionIds: [],
    directMcpToolGrants: {},
    resolvedSkillConnectionIds: [],
  }
}
