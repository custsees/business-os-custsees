import fs from 'node:fs'
import path from 'node:path'
import { z } from 'zod'

/**
 * Skills = paquetes de capacidad reutilizables entre agentes: un fragmento de
 * prompt (SKILL.md o daemon_skills.prompt, "cómo/cuándo usar esto") + un set de
 * tools (skill.json o daemon_skills.tools) que se suman al allowlist del agente
 * que los equipa. Deliberadamente sin import de config.js (mismo motivo que
 * registry-core.ts) — skillsDir viene como parámetro explícito.
 */

const skillManifestSchema = z.object({
  name: z.string().min(1),
  description: z.string().optional(),
  /** Eje de agrupación para el Command Deck (filtros, gráficas por categoría). Ausente ⇒ 'general'. */
  category: z.string().optional(),
  tools: z.array(z.string()).default([]),
  mcpServers: z.array(z.string()).optional(),
})

export type SkillManifest = z.infer<typeof skillManifestSchema>

export const remoteSkillSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  description: z.string().optional(),
  category: z.string().optional(),
  tools: z.array(z.string()).default([]),
  prompt: z.string().default(''),
})

export type RemoteSkill = z.infer<typeof remoteSkillSchema>

export interface Skill {
  name: string
  description?: string
  category?: string
  /** Contenido de SKILL.md — se añade al system prompt del agente que lo equipa. */
  promptFragment: string
  tools: string[]
  /**
   * mcp_connections slugs (cualquier provider) este skill contribuye al
   * agente que lo equipa (mcp-app-connections epic decisión 8 — "equipar un
   * skill, obtener sus conexiones", igual que `tools` ya funciona). Solo
   * skills de archivo (`skill.json`'s `mcpServers`) pueden declarar esto hoy: `daemon_skills`
   * (skills custom vía base de datos) todavía no tiene una columna
   * equivalente, así que remoteSkillSchema no la expone y esto siempre es
   * `[]` para un skill remoto — un límite de alcance real y documentado, no
   * un descuido.
   */
  connections: string[]
}

export class SkillError extends Error {
  constructor(public issues: string[]) {
    super(`skill inválido:\n${issues.map((i) => `  - ${i}`).join('\n')}`)
  }
}

/** Parsea un skill remoto (database). Fail-soft: devuelve null si viene malformado. */
export function parseRemoteSkill(raw: unknown): { id: string; skill: Skill } | null {
  const parsed = remoteSkillSchema.safeParse(raw)
  if (!parsed.success) return null
  return {
    id: parsed.data.id,
    skill: {
      name: parsed.data.name,
      description: parsed.data.description,
      category: parsed.data.category,
      promptFragment: parsed.data.prompt,
      tools: parsed.data.tools,
      connections: [],
    },
  }
}

/** Carga UN skill desde `skillsDir/<name>/{skill.json, SKILL.md}`. */
export function loadSkill(skillsDir: string, name: string): Skill {
  const dir = path.join(skillsDir, name)
  const manifestPath = path.join(dir, 'skill.json')
  const skillMdPath = path.join(dir, 'SKILL.md')

  let raw: unknown
  try {
    raw = JSON.parse(fs.readFileSync(manifestPath, 'utf8'))
  } catch (err) {
    throw new SkillError([`no se pudo leer ${manifestPath}: ${err instanceof Error ? err.message : String(err)}`])
  }
  const parsed = skillManifestSchema.safeParse(raw)
  if (!parsed.success) {
    throw new SkillError(parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`))
  }

  let promptFragment: string
  try {
    promptFragment = fs.readFileSync(skillMdPath, 'utf8').trim()
  } catch (err) {
    throw new SkillError([`no se pudo leer ${skillMdPath}: ${err instanceof Error ? err.message : String(err)}`])
  }

  return {
    name: parsed.data.name,
    description: parsed.data.description,
    category: parsed.data.category,
    promptFragment,
    tools: parsed.data.tools,
    connections: parsed.data.mcpServers ?? [],
  }
}

/**
 * Resuelve una lista de nombres de skill a su fragmento combinado y sus tools.
 * Comprueba primero remoteSkills (database-backed), cediendo fallback a los de disco.
 */
export function resolveSkills(
  skillsDir: string,
  names: string[],
  remoteSkills?: Map<string, Skill>
): { promptFragment: string; tools: string[]; connections: string[] } {
  const skills = names.map((name) => {
    if (remoteSkills?.has(name)) {
      return remoteSkills.get(name)!
    }
    return loadSkill(skillsDir, name)
  })
  const promptFragment = skills.map((s) => s.promptFragment).filter(Boolean).join('\n\n')
  const tools = [...new Set(skills.flatMap((s) => s.tools))]
  const connections = [...new Set(skills.flatMap((s) => s.connections))]
  return { promptFragment, tools, connections }
}

/** Determina si un skill es 'shipped' (disco) o 'custom' (base de datos). */
export function skillSource(
  name: string,
  skillsDir: string,
  remoteSkills?: Map<string, Skill>
): 'shipped' | 'custom' {
  if (remoteSkills?.has(name)) return 'custom'
  return 'shipped'
}

/** Nombres de skills disponibles (subcarpetas de disco ∪ base de datos). */
export function listSkillNames(skillsDir: string, remoteSkills?: Map<string, Skill>): string[] {
  const diskNames = fs.existsSync(skillsDir)
    ? fs
        .readdirSync(skillsDir, { withFileTypes: true })
        .filter((d) => d.isDirectory())
        .map((d) => d.name)
    : []
  const remoteNames = remoteSkills ? Array.from(remoteSkills.keys()) : []
  return [...new Set([...diskNames, ...remoteNames])]
}
