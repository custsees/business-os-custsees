import { mcFetch } from './client.js'
import { log } from '../log.js'
import { redactSecrets } from '../security.js'
import type { UsageMeta } from '../agent/translate.js'

export interface CompleteInput {
  chatSessionId?: string | null
  userMessage: string
  assistantMessage: string
  turnId?: string | null
  clientAcked: boolean
  usage?: UsageMeta | null
  toolSummaries?: string[]
  suggestions?: string[]
  source?: string
  audioUrl?: string | null
  imageUrl?: string | null
}

/**
 * POST /api/chat/complete al terminar CADA turno web. El route deduplica por
 * turnId (índice único chat_messages_turnid_role_uniq), así que SIEMPRE se
 * postea aunque el cliente ya haya guardado. Loggeamos la respuesta como
 * evidencia E2E (saved / dedupeReason / pushed).
 */
export async function postChatComplete(input: CompleteInput): Promise<void> {
  if (!input.userMessage || !input.assistantMessage) return
  const res = await mcFetch<Record<string, unknown>>('/api/chat/complete', {
    body: {
      chatSessionId: input.chatSessionId ?? null,
      userMessage: input.userMessage,
      // Redacta posibles credenciales antes de que se persistan en Supabase.
      assistantMessage: redactSecrets(input.assistantMessage),
      turnId: input.turnId ?? null,
      clientAcked: input.clientAcked,
      usage: input.usage ?? null,
      toolSummaries: input.toolSummaries ?? null,
      suggestions: input.suggestions ?? null,
      source: input.source,
      audioUrl: input.audioUrl ?? null,
      imageUrl: input.imageUrl ?? null,
    },
    timeoutMs: 15_000,
  })
  log.info(
    { turnId: input.turnId, status: res.status, clientAcked: input.clientAcked, response: res.body },
    'chat/complete posted',
  )
}
