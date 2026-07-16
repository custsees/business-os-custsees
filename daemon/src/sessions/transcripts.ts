import { listSessions, getSessionMessages } from '@anthropic-ai/claude-agent-sdk'
import { sessionStore } from './store.js'

export interface SessionSummary {
  sessionId: string
  summary: string
  lastModified: number
  fileSize: number
  customTitle?: string
  firstPrompt?: string
  linkedChatSessionId: string | null
}

/**
 * Shape que espera la app en GET /sessions (useChatHistory.ts:82-92).
 * El SDK devuelve casi todo; añadimos linkedChatSessionId desde nuestro store.
 */
export async function listSdkSessions(limit: number): Promise<SessionSummary[]> {
  const sessions = await listSessions()
  const sorted = [...sessions].sort((a, b) => (b.lastModified ?? 0) - (a.lastModified ?? 0)).slice(0, limit)
  return Promise.all(
    sorted.map(async (s) => ({
      sessionId: s.sessionId,
      summary: s.summary ?? s.firstPrompt ?? '',
      lastModified: Number(s.lastModified ?? 0),
      fileSize: Number((s as { fileSize?: number }).fileSize ?? 0),
      customTitle: s.customTitle,
      firstPrompt: s.firstPrompt,
      linkedChatSessionId: await sessionStore.linkedChatSessionId(s.sessionId),
    })),
  )
}

/** Entradas crudas del transcript (la app las consume tal cual). */
export async function sessionMessages(sessionId: string): Promise<unknown[]> {
  return getSessionMessages(sessionId)
}
