/**
 * translate.ts — EL archivo de contrato.
 *
 * Traduce el stream del Claude Agent SDK a los eventos SSE que la app parsea.
 * La unión AppSseEvent está copiada literal de la fuente autoritativa:
 * src/features/chat/hooks/useChat.ts:132-163 — NO cambiar shapes sin cambiar
 * también el consumidor. Regla de orden: `usage` SIEMPRE antes de `result`.
 */

import { recordRateLimitEvent } from './rate-limit-store.js'

export interface TodoItem {
  content: string
  status: 'pending' | 'in_progress' | 'completed'
  activeForm?: string
}

export interface UserQuestion {
  question: string
  header?: string
  options: Array<{ label: string; description?: string }>
  multiSelect?: boolean
}

export type AppSseEvent =
  | { type: 'init'; sessionId: string; slashCommands?: string[] }
  | { type: 'text_delta'; text: string }
  | { type: 'thinking_start' }
  | { type: 'thinking_delta'; text: string }
  | { type: 'thinking_stop' }
  | { type: 'tool_start'; toolName: string; toolId: string }
  | { type: 'tool_input_delta'; toolId: string; partial: string }
  | { type: 'tool_done'; toolId: string }
  | { type: 'todos_update'; todos: TodoItem[] }
  | { type: 'status'; status: string }
  | { type: 'compact'; tokensBefore?: number; tokensAfter?: number }
  | { type: 'usage'; costUsd: number; inputTokens: number; outputTokens: number; cacheReadTokens?: number; cacheCreationTokens?: number; durationMs: number; numTurns: number; model?: string; contextUsed?: number; contextTotal?: number }
  | { type: 'rate_limit'; status: 'allowed' | 'allowed_warning' | 'rejected'; rateLimitType?: string; utilization?: number; resetsAt?: number }
  | { type: 'result'; text: string; terminalReason?: string }
  | { type: 'file_attachment'; url: string; filename: string; mimeType: string }
  | { type: 'model_changed'; model: string | null; display?: string; resolved?: string | null }
  | { type: 'model_downgraded'; from: string; to: string; refusal?: boolean; category?: string | null }
  | { type: 'effort_changed'; effort: string | null }
  | { type: 'interrupt' }
  | { type: 'error'; message: string }
  | { type: 'task_started'; taskId: string; description: string; subagentType?: string; taskType?: string; workflowName?: string; toolUseId?: string }
  | { type: 'task_progress'; taskId: string; description: string; totalTokens?: number; toolUses?: number; durationMs?: number; lastToolName?: string; summary?: string }
  | { type: 'task_updated'; taskId: string; status?: string; description?: string; error?: string }
  | { type: 'task_notification'; taskId: string; status: 'completed' | 'failed' | 'stopped'; summary: string; totalTokens?: number; toolUses?: number }
  | { type: 'tool_summary'; summary: string; toolUseIds: string[] }
  | { type: 'suggestion'; suggestion: string }
  | { type: 'fast_changed'; enabled: boolean }
  | { type: 'ultracode_changed'; enabled: boolean }
  // `purpose` (dapta-mcp-integration PRP 04): distinguishes a model-authored
  // AskUserQuestion from Business OS's own remote-tool-approval gate. Same
  // rendered QuestionCard, same /chat/answer round-trip — kept as a distinct
  // typed field (not inferred from question text) so a future UI change to
  // one path can't silently weaken the other without a test catching it.
  | { type: 'ask_user_question'; requestId: string; questions: UserQuestion[]; purpose: 'agent_question' | 'tool_approval' }
  | { type: 'question_resolved'; requestId: string; outcome: 'answered' | 'skipped' | 'timeout' }
  | { type: 'resume_meta'; turnId: string | null; userMessage: string; audioUrl?: string | null; imageUrl?: string | null; startedAt?: number }

export interface UsageMeta {
  costUsd: number
  inputTokens: number
  outputTokens: number
  /** Tokens leídos de cache — donde vive casi todo el input real (PRP 27, ver rawUsage.cache_read_input_tokens del SDK). Nunca graficar inputTokens solo. */
  cacheReadTokens: number
  cacheCreationTokens: number
  durationMs: number
  numTurns: number
  model?: string
}

interface BlockState {
  kind: 'text' | 'thinking' | 'tool_use' | 'other'
  toolId?: string
  toolName?: string
  inputJson: string
}

/**
 * Estado por turno: consume mensajes del SDK (con includePartialMessages: true)
 * y emite eventos AppSseEvent. Una instancia por turno.
 */
export class TurnTranslator {
  sessionId: string | null = null
  finalText = ''
  usage: UsageMeta | null = null
  errored = false

  private accumulated = ''
  private blocks = new Map<number, BlockState>()

  constructor(
    private emit: (e: AppSseEvent) => void,
    private opts: { model?: string } = {},
  ) {}

  // El SDK tipa sus mensajes, pero aquí tratamos el shape de forma defensiva:
  // este archivo es la frontera del contrato y debe tolerar campos nuevos.
  handle(msg: Record<string, any>): void {
    switch (msg.type) {
      case 'system':
        if (msg.session_id) {
          this.sessionId = msg.session_id
          if (msg.subtype === 'init' || !this.sessionIdEmitted) {
            this.sessionIdEmitted = true
            this.emit({
              type: 'init',
              sessionId: msg.session_id,
              slashCommands: Array.isArray(msg.slash_commands)
                ? msg.slash_commands.map((c: any) => (typeof c === 'string' ? c : c?.name)).filter(Boolean)
                : undefined,
            })
          }
        }
        if (msg.subtype === 'compact' || msg.subtype === 'compact_boundary') {
          this.emit({ type: 'compact' })
        }
        break
      case 'stream_event':
        this.handleStreamEvent(msg.event ?? {})
        break
      case 'assistant':
        this.handleAssistant(msg)
        break
      case 'task_progress':
        if (msg.task_id) {
          this.emit({
            type: 'task_progress',
            taskId: String(msg.task_id),
            description: String(msg.summary ?? ''),
            summary: msg.summary ? String(msg.summary) : undefined,
          })
        }
        break
      case 'result':
        this.handleResult(msg)
        break
      case 'rate_limit_event':
        this.handleRateLimitEvent(msg)
        break
      default:
        break
    }
  }

  private sessionIdEmitted = false

  private handleStreamEvent(ev: Record<string, any>): void {
    switch (ev.type) {
      case 'message_start':
        this.blocks.clear()
        break
      case 'content_block_start': {
        const block = ev.content_block ?? {}
        const state: BlockState = {
          kind: block.type === 'text' || block.type === 'thinking' || block.type === 'tool_use' ? block.type : 'other',
          toolId: block.id,
          toolName: block.name,
          inputJson: '',
        }
        this.blocks.set(ev.index, state)
        if (state.kind === 'thinking') this.emit({ type: 'thinking_start' })
        if (state.kind === 'tool_use' && state.toolId) {
          this.emit({ type: 'tool_start', toolName: state.toolName ?? 'tool', toolId: state.toolId })
        }
        break
      }
      case 'content_block_delta': {
        const delta = ev.delta ?? {}
        if (delta.type === 'text_delta' && typeof delta.text === 'string') {
          this.accumulated += delta.text
          this.emit({ type: 'text_delta', text: delta.text })
        } else if (delta.type === 'thinking_delta' && typeof delta.thinking === 'string') {
          this.emit({ type: 'thinking_delta', text: delta.thinking })
        } else if (delta.type === 'input_json_delta' && typeof delta.partial_json === 'string') {
          const state = this.blocks.get(ev.index)
          if (state?.toolId) {
            state.inputJson += delta.partial_json
            this.emit({ type: 'tool_input_delta', toolId: state.toolId, partial: delta.partial_json })
          }
        }
        break
      }
      case 'content_block_stop': {
        const state = this.blocks.get(ev.index)
        if (!state) break
        if (state.kind === 'thinking') this.emit({ type: 'thinking_stop' })
        if (state.kind === 'tool_use' && state.toolId) {
          this.emit({ type: 'tool_done', toolId: state.toolId })
          this.maybeEmitTodos(state.toolName, state.inputJson)
        }
        break
      }
      default:
        break
    }
  }

  private handleAssistant(msg: Record<string, any>): void {
    // Respaldo cuando no llegan eventos parciales (p.ej. turnos no streaming):
    // detectar TodoWrite en el mensaje completo.
    const content = msg.message?.content ?? msg.content
    if (!Array.isArray(content)) return
    for (const block of content) {
      if (block?.type === 'tool_use' && block.name === 'TodoWrite' && block.input) {
        this.emitTodos(block.input)
      }
    }
  }

  private maybeEmitTodos(toolName: string | undefined, inputJson: string): void {
    if (toolName !== 'TodoWrite' || !inputJson) return
    try {
      this.emitTodos(JSON.parse(inputJson))
    } catch {
      // input parcial/ilegible — el respaldo en handleAssistant lo cubre
    }
  }

  private emitTodos(input: Record<string, any>): void {
    const todos = Array.isArray(input?.todos) ? input.todos : null
    if (!todos) return
    this.emit({
      type: 'todos_update',
      todos: todos.map((t: any) => ({
        content: String(t?.content ?? ''),
        status: (t?.status ?? 'pending') as TodoItem['status'],
        activeForm: t?.activeForm ? String(t.activeForm) : undefined,
      })),
    })
  }

  /**
   * `rate_limit_event` es independiente del contrato usage→result: puede
   * llegar en cualquier momento del turno (o en ninguno). Se persiste al
   * store de PROCESO (rate-limit-store.ts) — sobrevive a este turno, porque
   * el cupo es de la cuenta/instalación, no de esta conversación — y además
   * se emite como evento SSE informativo para quien esté viendo el chat en
   * vivo. La app NUNCA debe tratarlo como señal de fin de turno.
   */
  private handleRateLimitEvent(msg: Record<string, any>): void {
    const info = msg.rate_limit_info ?? {}
    const status = info.status === 'allowed_warning' || info.status === 'rejected' ? info.status : 'allowed'
    recordRateLimitEvent({
      status,
      rateLimitType: info.rateLimitType,
      utilization: typeof info.utilization === 'number' ? info.utilization : undefined,
      resetsAt: typeof info.resetsAt === 'number' ? info.resetsAt : undefined,
    })
    this.emit({
      type: 'rate_limit',
      status,
      rateLimitType: info.rateLimitType,
      utilization: typeof info.utilization === 'number' ? info.utilization : undefined,
      resetsAt: typeof info.resetsAt === 'number' ? info.resetsAt : undefined,
    })
  }

  private handleResult(msg: Record<string, any>): void {
    if (msg.session_id) this.sessionId = msg.session_id
    const rawUsage = msg.usage ?? {}
    this.usage = {
      costUsd: Number(msg.total_cost_usd ?? 0),
      inputTokens: Number(rawUsage.input_tokens ?? 0),
      outputTokens: Number(rawUsage.output_tokens ?? 0),
      cacheReadTokens: Number(rawUsage.cache_read_input_tokens ?? 0),
      cacheCreationTokens: Number(rawUsage.cache_creation_input_tokens ?? 0),
      durationMs: Number(msg.duration_ms ?? 0),
      numTurns: Number(msg.num_turns ?? 0),
      model: this.opts.model,
    }
    // Regla del contrato: usage ANTES de result.
    this.emit({ type: 'usage', ...this.usage })

    let text = ''
    if (typeof msg.result === 'string') text = msg.result
    else if (Array.isArray(msg.result?.content)) {
      text = msg.result.content
        .filter((b: any) => b?.type === 'text')
        .map((b: any) => b.text)
        .join('')
    }
    if (!text) text = this.accumulated
    this.finalText = text

    const subtype = String(msg.subtype ?? 'success')
    if (subtype.startsWith('error')) {
      this.errored = true
      this.emit({ type: 'error', message: String(msg.error ?? msg.result ?? subtype) })
    } else {
      this.emit({ type: 'result', text })
    }
  }
}
