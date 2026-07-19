import fs from 'node:fs'
import path from 'node:path'
import { z } from 'zod'
import { log } from '../log.js'

// Núcleo puro del registro de agentes — deliberadamente SIN import de
// config.js. config.ts exige OPENCLAW_GATEWAY_TOKEN (sin default) y falla al
// importarse sin él; este archivo existe para que registry.test.ts pueda
// probar el parseo/validación sin necesitar el entorno completo del daemon
// (mismo motivo que log.ts evita depender de config.js — ver ese archivo).
// registry.ts es el wrapper delgado que sí lee config.js y llama a estas
// funciones con los valores del entorno real.

const agentSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  description: z.string().optional(),
  systemPromptFile: z.string().optional(),
  model: z.string().optional(),
  effort: z.string().optional(),
  default: z.boolean().optional().default(false),
  // Declarados aquí, consumidos a partir de PRP 03 (scoping de tools/skills).
  tools: z.array(z.string()).optional(),
  skills: z.array(z.string()).optional(),
  canDelegateTo: z.array(z.string()).optional(),
})

const agentsFileSchema = z.object({
  agents: z.array(agentSchema).min(1, 'agents.json debe declarar al menos un agente'),
})

export type AgentConfigEntry = z.infer<typeof agentSchema>

/** Perfil resuelto de un agente: lo que el motor y las rutas HTTP consumen. */
export interface AgentProfile {
  id: string
  name: string
  description?: string
  /** Contenido de systemPromptFile (o '' si no se declaró) — fragmento de persona, NO el prompt completo. */
  personaFragment: string
  model: string
  effort: string
  isDefault: boolean
  tools?: string[]
  skills?: string[]
  canDelegateTo?: string[]
}

/** Agrupa los issues de validación de un intento de carga fallido. */
export class AgentRegistryError extends Error {
  constructor(public issues: string[]) {
    super(`agents.json inválido:\n${issues.map((i) => `  - ${i}`).join('\n')}`)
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
 * `configDir` es el directorio desde el que se resuelven los
 * `systemPromptFile` relativos (el directorio de agents.json). `fallback` es
 * el model/effort a usar cuando un agente no declara el suyo — lo trae el
 * caller (normalmente config.AGENT_MODEL/AGENT_EFFORT) en vez de leerlo aquí.
 */
export function parseAgentsConfig(
  raw: unknown,
  configDir: string,
  fallback: { model: string; effort: string },
): AgentProfile[] {
  const parsed = agentsFileSchema.safeParse(raw)
  if (!parsed.success) {
    throw new AgentRegistryError(parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`))
  }

  const entries = parsed.data.agents
  const seen = new Set<string>()
  const dupes = new Set<string>()
  for (const e of entries) {
    if (seen.has(e.id)) dupes.add(e.id)
    seen.add(e.id)
  }
  if (dupes.size > 0) {
    throw new AgentRegistryError([`ids duplicados: ${[...dupes].join(', ')}`])
  }

  const defaults = entries.filter((e) => e.default)
  if (defaults.length !== 1) {
    throw new AgentRegistryError([
      `debe haber exactamente un agente con "default": true (encontrados: ${defaults.length})`,
    ])
  }

  return entries.map((e) => ({
    id: e.id,
    name: e.name,
    description: e.description,
    personaFragment: readPersonaFile(configDir, e.systemPromptFile),
    model: e.model ?? fallback.model,
    effort: e.effort ?? fallback.effort,
    isDefault: e.default ?? false,
    tools: e.tools,
    skills: e.skills,
    canDelegateTo: e.canDelegateTo,
  }))
}

/** El agente único "de siempre" cuando no hay agents.json — preserva el comportamiento previo byte a byte. */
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
  }
}
