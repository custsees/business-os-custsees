import { route, json, readJson } from '../server.js'
import { SseWriter } from '../sse.js'
import { runTurn } from '../../agent/engine.js'
import { tryInlineCommand } from '../../agent/commands.js'
import { sessionStore } from '../../sessions/store.js'
import { agentPinStore } from '../../sessions/agent-pin.js'
import { turnRegistry } from '../../agent/turn-registry.js'
import { questions } from '../../agent/questions.js'
import { reportStart } from '../../mc/events.js'
import { log } from '../../log.js'
import { resolveLocale } from '../../i18n.js'
import { registry } from '../../agent/registry.js'
import type { ActionActor } from '../../agent/custom-actions.js'

interface ChatStreamBody {
  message?: string
  source?: string
  turnId?: string
  effort?: string
  chatSessionId?: string
  sdkSessionId?: string
  audioUrl?: string
  imageUrl?: string
  context?: string
  /** Locale del usuario que envía el turno (ver ../../i18n.ts) — la app lo resuelve vía getLocale(). */
  locale?: string
  /** Agente elegido para este turno (ver ../../agent/registry.ts). Ausente ⇒ el pin de la conversación, o el default. */
  agentId?: string
  actor?: ActionActor
}

function chatKeyOf(body: ChatStreamBody): string {
  return body.chatSessionId ?? 'mc-web'
}

/**
 * Resuelve el agente de esta conversación: el `agentId` explícito del turno
 * (la app lo manda tras elegirlo en el picker — PRP multi-agent 04) gana; si
 * no viene, cae al pin persistido por `/use` (../../agent/commands.ts); si
 * tampoco hay pin, el default del registro. Nunca lanza.
 */
function resolveAgent(chatKey: string, explicitAgentId: string | undefined) {
  const pinned = agentPinStore.get(chatKey)
  return registry.resolve(explicitAgentId ?? pinned)
}

export function registerChatRoutes(): void {
  route('POST', '/chat/stream', async (req, res) => {
    const body = await readJson<ChatStreamBody>(req)
    const message = (body.message ?? '').trim()
    if (!message && !body.imageUrl) {
      json(res, 400, { error: 'message requerido' })
      return
    }
    const sse = new SseWriter(res)
    const locale = resolveLocale(body.locale)
    const chatKey = chatKeyOf(body)
    const agent = resolveAgent(chatKey, body.agentId)

    // Comandos inline (/model, /effort, /agents, /use): cero llamadas al modelo, sin turno.
    const inline = tryInlineCommand(message, locale, chatKey, agent)
    if (inline) {
      log.info({ message, agentId: agent.id }, 'inline command (no agent invocation)')
      for (const event of inline) sse.frame(event)
      sse.done()
      return
    }

    const turnId = body.turnId ?? `web-${Date.now()}`

    // Turno "server-owned": vive en el registro. El stream SSE es solo un
    // suscriptor — si el navegador se desconecta, el turno sigue.
    const turn = turnRegistry.start({
      chatKey,
      turnId,
      userMessage: message,
      source: body.source,
      audioUrl: body.audioUrl ?? null,
      imageUrl: body.imageUrl ?? null,
      startedAt: Date.now(),
    })
    const unsubscribe = turn.subscribe((e) => sse.frame(e), false)

    void reportStart({ runId: turnId, source: 'business-os', prompt: message, agentId: agent.id })

    const result = await runTurn({
      chatKey,
      message,
      sdkSessionId: body.sdkSessionId,
      effort: body.effort,
      context: body.context,
      imageUrl: body.imageUrl,
      locale,
      agentId: agent.id,
      // Only the app proxy can introduce a user actor. If it is absent (an
      // old app deployment or an internal caller), Actions stay unmounted.
      actionContext: body.actor?.kind === 'user' ? { source: 'agent', actor: body.actor } : undefined,
      onEvent: (e) => turn.push(e),
      abort: turn.abort,
    })

    unsubscribe()
    sse.done()
    // Cierre en background: run bus end/error + grace del ACK + /api/chat/complete.
    turnRegistry.complete(turn, result)
  })

  // Resume de un turno EN VUELO. Si hay turno vivo para el chatKey: SSE con
  // resume_meta + replay del buffer + tail. Si no: JSON {live:false}.
  route('POST', '/chat/live', async (req, res) => {
    const body = await readJson<ChatStreamBody>(req)
    const chatKey = chatKeyOf(body)
    const turn = turnRegistry.getLive(chatKey)
    if (!turn || turn.done) {
      json(res, 200, { live: false })
      return
    }
    const sse = new SseWriter(res)
    sse.frame({
      type: 'resume_meta',
      turnId: turn.meta.turnId,
      userMessage: turn.meta.userMessage,
      audioUrl: turn.meta.audioUrl,
      imageUrl: turn.meta.imageUrl,
      startedAt: turn.meta.startedAt,
    })
    // replay=true reproduce el buffer y luego sigue en vivo.
    const unsubscribe = turn.subscribe((e) => {
      sse.frame(e)
      if (e.type === 'result' || e.type === 'error') {
        unsubscribe()
        sse.done()
      }
    }, true)
    res.on('close', unsubscribe)
  })

  // ACK del cliente: ya persistió el turno. Resuelve el grace temprano.
  route('POST', '/chat/ack', async (req, res) => {
    const body = await readJson<{ turnId?: string }>(req)
    if (!body.turnId) {
      json(res, 400, { error: 'turnId requerido' })
      return
    }
    const found = turnRegistry.ack(body.turnId)
    json(res, 200, { ok: true, found })
  })

  // Respuesta a AskUserQuestion.
  route('POST', '/chat/answer', async (req, res) => {
    const body = await readJson<{ requestId?: string; answers?: Record<string, string> }>(req)
    if (!body.requestId) {
      json(res, 400, { error: 'requestId requerido' })
      return
    }
    const resolved = questions.resolve(body.requestId, body.answers ?? null)
    json(res, resolved ? 200 : 404, { ok: resolved })
  })

  // Interrumpe SOLO el turno de esa sesión.
  route('POST', '/chat/interrupt', async (req, res) => {
    const body = await readJson<{ sessionId?: string }>(req)
    if (!body.sessionId) {
      // Sin id: no hacemos un abort global (evita matar turnos ajenos).
      json(res, 200, { ok: true, interrupted: false, reason: 'sessionId requerido para interrumpir' })
      return
    }
    const interrupted = turnRegistry.interrupt(body.sessionId)
    json(res, 200, { ok: true, interrupted })
  })

  // Turno no-streaming.
  route('POST', '/chat', async (req, res) => {
    const body = await readJson<ChatStreamBody & { action?: string }>(req)
    const message = (body.message ?? '').trim()
    if (!message) {
      json(res, 400, { error: 'message requerido' })
      return
    }
    const locale = resolveLocale(body.locale)
    const chatKey = chatKeyOf(body)
    const agent = resolveAgent(chatKey, body.agentId)
    const inline = tryInlineCommand(message, locale, chatKey, agent)
    if (inline) {
      const text = inline.filter((e) => e.type === 'result').map((e) => (e as { text: string }).text).join('\n')
      json(res, 200, { response: text })
      return
    }
    const result = await runTurn({
      chatKey,
      message,
      sdkSessionId: body.sdkSessionId,
      effort: body.effort,
      context: body.context,
      locale,
      agentId: agent.id,
      onEvent: () => {},
    })
    json(res, result.errored ? 500 : 200, { response: result.text, sessionId: result.sessionId })
  })

  // Nueva sesión: olvida el mapeo para que el próximo turno arranque de cero.
  route('POST', '/newchat', async (req, res) => {
    const body = await readJson<ChatStreamBody>(req)
    const chatKey = chatKeyOf(body)
    await sessionStore.clear(chatKey)
    log.info({ chatKey }, 'newchat: session mapping cleared')
    json(res, 200, { ok: true })
  })
}
