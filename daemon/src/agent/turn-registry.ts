import { config } from '../config.js'
import { log } from '../log.js'
import type { AppSseEvent, UsageMeta } from './translate.js'
import { reportEnd, reportError } from '../mc/events.js'
import { postChatComplete } from '../mc/complete.js'

const BUFFER_BYTES_MAX = 4 * 1024 * 1024
// Ventana en que un turno recién terminado sigue disponible para /chat/live.
const LINGER_MS = 30_000

type Subscriber = (e: AppSseEvent) => void

export interface TurnMeta {
  chatKey: string
  turnId: string | null
  userMessage: string
  source?: string
  audioUrl?: string | null
  imageUrl?: string | null
  startedAt: number
}

class Turn {
  readonly meta: TurnMeta
  readonly abort = new AbortController()
  private buffer: AppSseEvent[] = []
  private bufferBytes = 0
  private subscribers = new Set<Subscriber>()
  acked = false
  done = false
  private ackResolvers: Array<() => void> = []

  constructor(meta: TurnMeta) {
    this.meta = meta
  }

  push(event: AppSseEvent): void {
    // Buffer acotado: si se pasa, tira los deltas más viejos pero conserva
    // init/resume_meta (fidelidad del arranque).
    this.buffer.push(event)
    this.bufferBytes += estimate(event)
    while (this.bufferBytes > BUFFER_BYTES_MAX && this.buffer.length > 1) {
      const dropped = this.buffer[1]?.type
      if (dropped === 'init' || dropped === 'resume_meta') break
      const removed = this.buffer.splice(1, 1)[0]
      if (removed) this.bufferBytes -= estimate(removed)
    }
    for (const sub of this.subscribers) {
      try { sub(event) } catch { /* un subscriber roto no rompe el turno */ }
    }
  }

  /** Suscribe y reproduce el buffer inmediatamente. Devuelve unsubscribe. */
  subscribe(sub: Subscriber, replay = true): () => void {
    if (replay) for (const e of this.buffer) sub(e)
    this.subscribers.add(sub)
    return () => this.subscribers.delete(sub)
  }

  get replayBuffer(): AppSseEvent[] {
    return this.buffer
  }

  markAcked(): void {
    this.acked = true
    for (const r of this.ackResolvers.splice(0)) r()
  }

  /** Espera el ACK del cliente o el grace, lo que ocurra primero. */
  waitAck(graceMs: number): Promise<void> {
    if (this.acked) return Promise.resolve()
    return new Promise<void>((resolve) => {
      const timer = setTimeout(resolve, graceMs)
      this.ackResolvers.push(() => { clearTimeout(timer); resolve() })
    })
  }
}

class TurnRegistry {
  private live = new Map<string, Turn>()

  start(meta: TurnMeta): Turn {
    // Un turno nuevo reemplaza cualquier turno anterior del mismo chatKey.
    const turn = new Turn(meta)
    this.live.set(meta.chatKey, turn)
    return turn
  }

  getLive(chatKey: string): Turn | undefined {
    return this.live.get(chatKey)
  }

  ack(turnId: string): boolean {
    for (const turn of this.live.values()) {
      if (turn.meta.turnId === turnId) {
        turn.markAcked()
        return true
      }
    }
    return false
  }

  /** Interrumpe SOLO el turno de ese chatKey. */
  interrupt(chatKey: string): boolean {
    const turn = this.live.get(chatKey)
    if (!turn || turn.done) return false
    turn.abort.abort(new Error('interrupted by user'))
    return true
  }

  /**
   * Cierra el turno: reporta al run bus, hace el grace del ACK y postea
   * /api/chat/complete. Fire-and-forget (no bloquea al handler HTTP).
   */
  complete(turn: Turn, result: { text: string; usage: UsageMeta | null; errored: boolean }): void {
    turn.done = true
    const { chatKey, turnId, userMessage, source } = turn.meta
    const runId = turnId ?? `web-${Date.now()}`

    void (async () => {
      try {
        if (result.errored) {
          await reportError({ runId, source: 'business-os', prompt: userMessage, error: result.text || 'error' })
        } else {
          await reportEnd({ runId, source: 'business-os', prompt: userMessage, response: result.text, usage: result.usage })
        }
        // Sin texto asistente no hay nada que persistir (p.ej. solo error).
        if (result.text) {
          await turn.waitAck(config.ACK_GRACE_MS)
          await postChatComplete({
            chatSessionId: chatKey === 'mc-web' ? null : chatKey,
            userMessage,
            assistantMessage: result.text,
            turnId,
            clientAcked: turn.acked,
            usage: result.usage,
            source,
          })
        }
      } catch (err) {
        log.error({ err, chatKey, turnId }, 'turn completion failed')
      } finally {
        // Deja el turno accesible un rato para /chat/live tardío, luego lo suelta.
        setTimeout(() => {
          if (this.live.get(chatKey) === turn) this.live.delete(chatKey)
        }, LINGER_MS).unref()
      }
    })()
  }
}

function estimate(event: AppSseEvent): number {
  return JSON.stringify(event).length
}

export const turnRegistry = new TurnRegistry()
export type { Turn }
