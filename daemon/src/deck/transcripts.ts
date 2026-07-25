import fs from 'node:fs/promises'
import path from 'node:path'
import { listSessions, getSessionMessages } from '@anthropic-ai/claude-agent-sdk'
import { config } from '../config.js'
import { log } from '../log.js'
import { AGENT_HOME } from '../agent/engine.js'
import type { DeckTranscriptEntry } from './types.js'

/**
 * Command Deck (PRP-01) — escaneo de transcripts SDK para estadísticas de uso.
 * La ubicación/lectura de transcripts es 100% del SDK (listSessions /
 * getSessionMessages, igual que sessions/transcripts.ts) — aquí solo se
 * extraen conteos y se cachean incrementalmente por sesión.
 */

export interface SessionScanStats {
  sessionId: string
  turns: number
  toolCalls: number
  toolCounts: Record<string, number>
  /** tool → timestamp ISO del último uso visto (mejor esfuerzo: timestamp de la entrada). */
  toolLastUsed: Record<string, string>
  firstAt: string | null
  lastAt: string | null
  firstPrompt: string
  summary: string
  lastModified: number
}

interface CacheEntry {
  lastModified: number
  fileSize: number
  stats: SessionScanStats
}

type ScanCache = Record<string, CacheEntry>

const CACHE_FILE = () => path.join(config.DATA_DIR, 'deck-scan-cache.json')

/**
 * Extracción pura sobre las entradas crudas del transcript (las mismas que
 * devuelve getSessionMessages). Defensiva a propósito: el JSONL del SDK no es
 * un contrato nuestro — cualquier entrada con forma inesperada se ignora.
 */
export function extractSessionStats(sessionId: string, entries: unknown[]): Omit<SessionScanStats, 'firstPrompt' | 'summary' | 'lastModified'> {
  let turns = 0
  let toolCalls = 0
  const toolCounts: Record<string, number> = {}
  const toolLastUsed: Record<string, string> = {}
  let firstAt: string | null = null
  let lastAt: string | null = null

  for (const raw of entries) {
    if (typeof raw !== 'object' || raw === null) continue
    const entry = raw as { type?: unknown; timestamp?: unknown; message?: unknown }
    const ts = typeof entry.timestamp === 'string' ? entry.timestamp : null
    if (ts) {
      if (!firstAt || ts < firstAt) firstAt = ts
      if (!lastAt || ts > lastAt) lastAt = ts
    }
    const message = (typeof entry.message === 'object' && entry.message !== null)
      ? entry.message as { role?: unknown; content?: unknown }
      : undefined
    const content = Array.isArray(message?.content) ? message.content : undefined

    if (entry.type === 'user') {
      // Un "turno" = mensaje del humano; los tool_result también llegan como
      // type:'user', se distinguen por el contenido.
      const isToolResult = content?.some((c) => typeof c === 'object' && c !== null && (c as { type?: unknown }).type === 'tool_result')
      if (!isToolResult) turns += 1
      continue
    }
    if (entry.type === 'assistant' && content) {
      for (const block of content) {
        if (typeof block !== 'object' || block === null) continue
        const b = block as { type?: unknown; name?: unknown }
        if (b.type === 'tool_use' && typeof b.name === 'string') {
          toolCalls += 1
          toolCounts[b.name] = (toolCounts[b.name] ?? 0) + 1
          if (ts) toolLastUsed[b.name] = ts
        }
      }
    }
  }

  return { sessionId, turns, toolCalls, toolCounts, toolLastUsed, firstAt, lastAt }
}

/**
 * Normaliza entradas crudas del transcript al contrato del visor: solo
 * user/assistant, texto plano + nombres de tools usadas. Entradas sin texto ni
 * tools (p.ej. tool_results, metadatos del SDK) se omiten.
 */
export function normalizeTranscript(entries: unknown[]): DeckTranscriptEntry[] {
  const out: DeckTranscriptEntry[] = []
  for (const raw of entries) {
    if (typeof raw !== 'object' || raw === null) continue
    const entry = raw as { type?: unknown; timestamp?: unknown; message?: unknown }
    if (entry.type !== 'user' && entry.type !== 'assistant') continue
    const timestamp = typeof entry.timestamp === 'string' ? entry.timestamp : null
    const message = (typeof entry.message === 'object' && entry.message !== null)
      ? entry.message as { content?: unknown }
      : undefined

    let text = ''
    const tools: string[] = []
    if (typeof message?.content === 'string') {
      text = message.content
    } else if (Array.isArray(message?.content)) {
      const parts: string[] = []
      for (const block of message.content) {
        if (typeof block !== 'object' || block === null) continue
        const b = block as { type?: unknown; text?: unknown; name?: unknown }
        if (b.type === 'text' && typeof b.text === 'string') parts.push(b.text)
        else if (b.type === 'tool_use' && typeof b.name === 'string') tools.push(b.name)
      }
      text = parts.join('\n').trim()
    }
    if (!text && tools.length === 0) continue
    out.push({ role: entry.type, text, tools, timestamp })
  }
  return out
}

/**
 * Transcript normalizado de una sesión SDK — 'missing' si el SDK ya no la
 * encuentra O si no es una sesión del agente (en dev, ~/.claude comparte las
 * sesiones de Claude Code del humano: esas jamás se sirven por esta API).
 */
export async function readNormalizedTranscript(sdkSessionId: string): Promise<DeckTranscriptEntry[] | 'missing'> {
  try {
    const listed = await listSessions()
    const session = listed.find((s) => s.sessionId === sdkSessionId)
    if (!session || !isAgentSession(session as { cwd?: string })) return 'missing'
    const entries = await getSessionMessages(sdkSessionId)
    return normalizeTranscript(entries)
  } catch (err) {
    log.warn({ err, sdkSessionId }, 'deck: transcript no encontrado')
    return 'missing'
  }
}

async function readCache(): Promise<ScanCache> {
  try {
    return JSON.parse(await fs.readFile(CACHE_FILE(), 'utf8')) as ScanCache
  } catch {
    return {}
  }
}

async function writeCache(cache: ScanCache): Promise<void> {
  const file = CACHE_FILE()
  const tmp = `${file}.tmp`
  try {
    await fs.mkdir(path.dirname(file), { recursive: true })
    await fs.writeFile(tmp, JSON.stringify(cache), 'utf8')
    await fs.rename(tmp, file)
  } catch (err) {
    // La caché es solo una optimización — un fallo de escritura no rompe el scan.
    log.warn({ err }, 'deck: no se pudo persistir deck-scan-cache.json')
  }
}

export async function invalidateScanCache(): Promise<void> {
  try {
    await fs.rm(CACHE_FILE(), { force: true })
  } catch {
    /* ya no existe */
  }
}

export interface TranscriptScan {
  available: boolean
  sessions: SessionScanStats[]
}

/**
 * ¿Es una sesión DEL AGENTE de esta instalación? listSessions() devuelve TODO
 * ~/.claude/projects — en una máquina de desarrollo eso incluye las sesiones
 * de Claude Code del humano (visto en vivo: Bash x915 contaminando el
 * inventario). El agente siempre corre con cwd = AGENT_HOME (engine.ts), así
 * que se filtra por ese campo. Sin `cwd` ⇒ fuera (scoping honesto).
 */
function isAgentSession(s: { cwd?: string }): boolean {
  if (typeof s.cwd !== 'string' || s.cwd.length === 0) return false
  const a = path.resolve(s.cwd)
  const b = path.resolve(AGENT_HOME)
  if (a === b) return true
  // Windows: rutas case-insensitive (C:\ vs c:\ visto en transcripts reales).
  return process.platform === 'win32' && a.toLowerCase() === b.toLowerCase()
}

/**
 * Escanea los transcripts SDK del agente. Incremental: sesiones cuya
 * (lastModified, fileSize) no cambió se sirven desde la caché; `force` ignora
 * la caché por completo (botón Re-scan).
 */
export async function scanTranscripts(force = false): Promise<TranscriptScan> {
  let listed
  try {
    listed = (await listSessions()).filter((s) => isAgentSession(s as { cwd?: string }))
  } catch (err) {
    log.warn({ err }, 'deck: listSessions() falló — transcripts no disponibles')
    return { available: false, sessions: [] }
  }

  const cache = force ? {} : await readCache()
  const next: ScanCache = {}
  const sessions: SessionScanStats[] = []

  for (const s of listed) {
    const sessionId = s.sessionId
    const lastModified = Number(s.lastModified ?? 0)
    const fileSize = Number((s as { fileSize?: number }).fileSize ?? 0)
    const cached = cache[sessionId]
    if (cached && cached.lastModified === lastModified && cached.fileSize === fileSize) {
      next[sessionId] = cached
      sessions.push(cached.stats)
      continue
    }
    try {
      const entries = await getSessionMessages(sessionId)
      const extracted = extractSessionStats(sessionId, entries)
      const stats: SessionScanStats = {
        ...extracted,
        firstPrompt: s.firstPrompt ?? '',
        summary: s.summary ?? s.firstPrompt ?? '',
        lastModified,
      }
      next[sessionId] = { lastModified, fileSize, stats }
      sessions.push(stats)
    } catch (err) {
      log.warn({ err, sessionId }, 'deck: no se pudo leer un transcript — se omite')
    }
  }

  await writeCache(next)
  return { available: true, sessions }
}
