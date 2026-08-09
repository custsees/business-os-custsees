import fs from 'node:fs'
import path from 'node:path'
import { config } from '../config.js'
import { log } from '../log.js'
import { mcFetch } from '../mc/client.js'

export type RemoteSkillsResult =
  | { status: 'ok'; skills: unknown[] }
  | { status: 'unreachable' }

/**
 * `GET /api/openclaw/skills-config` (app) — habilidades personalizadas vía Supabase (PRP 01).
 * `status: 'unreachable'` cubre cualquier fallo y dispara el uso de la caché local
 * `skills-cache.json`. Una respuesta 2xx con `skills: []` es un vacío autoritativo.
 */
export async function fetchRemoteSkills(): Promise<RemoteSkillsResult> {
  const res = await mcFetch<{ skills?: unknown[] }>('/api/openclaw/skills-config', { method: 'GET' })
  if (!res.ok) return { status: 'unreachable' }
  return { status: 'ok', skills: res.body.skills ?? [] }
}

function cachePath(): string {
  return path.join(config.DATA_DIR, 'skills-cache.json')
}

export function readCachedSkills(): unknown[] | null {
  try {
    const raw = fs.readFileSync(cachePath(), 'utf8')
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed?.skills) ? parsed.skills : null
  } catch {
    return null
  }
}

export function writeCachedSkills(skills: unknown[]): void {
  try {
    const tmpPath = `${cachePath()}.tmp`
    fs.mkdirSync(config.DATA_DIR, { recursive: true })
    fs.writeFileSync(tmpPath, JSON.stringify({ skills, cachedAt: new Date().toISOString() }, null, 2), 'utf8')
    fs.renameSync(tmpPath, cachePath())
  } catch (err) {
    log.warn({ err }, 'no se pudo escribir la caché local de habilidades')
  }
}
