import fs from 'node:fs'
import path from 'node:path'
import { z } from 'zod'

/**
 * Skills = paquetes de capacidad reutilizables entre agentes: un fragmento de
 * prompt (SKILL.md, "cómo/cuándo usar esto") + un set de tools (skill.json)
 * que se suman al allowlist del agente que los equipa. Deliberadamente sin
 * import de config.js (mismo motivo que registry-core.ts) — skillsDir viene
 * como parámetro explícito, así skills.test.ts no necesita OPENCLAW_GATEWAY_TOKEN.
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

export interface Skill {
  name: string
  description?: string
  category?: string
  /** Contenido de SKILL.md — se añade al system prompt del agente que lo equipa. */
  promptFragment: string
  tools: string[]
}

export class SkillError extends Error {
  constructor(public issues: string[]) {
    super(`skill inválido:\n${issues.map((i) => `  - ${i}`).join('\n')}`)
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
  }
}

/**
 * Resuelve una lista de nombres de skill a su fragmento combinado (unidos con
 * doble salto de línea, en el orden declarado) y sus tools UNIONADOS (sin
 * duplicados). Un skill inexistente o mal formado hace fallar la carga
 * completa (fail-fast) — igual que agents.json: un agente que "cree" tener
 * una guía/tool que en realidad no cargó es un gap silencioso de
 * comportamiento, no algo para ignorar con un warning.
 */
export function resolveSkills(skillsDir: string, names: string[]): { promptFragment: string; tools: string[] } {
  const skills = names.map((name) => loadSkill(skillsDir, name))
  const promptFragment = skills.map((s) => s.promptFragment).filter(Boolean).join('\n\n')
  const tools = [...new Set(skills.flatMap((s) => s.tools))]
  return { promptFragment, tools }
}

/** Nombres de skills disponibles (subcarpetas de skillsDir) — catálogo para el editor de agentes (PRP 10). */
export function listSkillNames(skillsDir: string): string[] {
  if (!fs.existsSync(skillsDir)) return []
  return fs
    .readdirSync(skillsDir, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
}
