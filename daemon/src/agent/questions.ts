import { randomUUID } from 'node:crypto'
import { log } from '../log.js'

const QUESTION_TIMEOUT_MS = 5 * 60 * 1000

export interface PendingQuestion {
  requestId: string
  resolve: (answers: Record<string, string> | null) => void
}

interface Entry {
  resolve: (answers: Record<string, string> | null) => void
  timer: NodeJS.Timeout
}

/**
 * Registro de AskUserQuestion pendientes. El engine (canUseTool) crea una
 * entrada y espera; /chat/answer la resuelve con las respuestas del usuario
 * (mapa questionText → "label1, label2"), o expira a los 5 min.
 */
class QuestionRegistry {
  private pending = new Map<string, Entry>()

  create(): { requestId: string; wait: Promise<Record<string, string> | null> } {
    const requestId = randomUUID()
    const wait = new Promise<Record<string, string> | null>((resolve) => {
      const timer = setTimeout(() => {
        this.pending.delete(requestId)
        log.info({ requestId }, 'question timeout')
        resolve(null)
      }, QUESTION_TIMEOUT_MS)
      this.pending.set(requestId, { resolve, timer })
    })
    return { requestId, wait }
  }

  /** Devuelve true si había una pregunta pendiente con ese id. */
  resolve(requestId: string, answers: Record<string, string> | null): boolean {
    const entry = this.pending.get(requestId)
    if (!entry) return false
    clearTimeout(entry.timer)
    this.pending.delete(requestId)
    entry.resolve(answers)
    return true
  }
}

export const questions = new QuestionRegistry()
