import path from 'node:path'
import { query, type Options, type CanUseTool, type PermissionResult } from '@anthropic-ai/claude-agent-sdk'
import { config } from '../config.js'
import { log } from '../log.js'
import { sessionStore } from '../sessions/store.js'
import { getOverrides } from './commands.js'
import { buildSystemPrompt } from './system-prompt.js'
import { questions } from './questions.js'
import { validateUrl, validateInput, MAX_DOWNLOAD_SIZE } from '../security.js'
import { createBusinessOsServer } from './tools/index.js'
import { actionDefinitionsForTurn } from './action-mount.js'
import { TurnTranslator, type AppSseEvent, type UsageMeta, type UserQuestion } from './translate.js'
import { resolveLocale, messages } from '../i18n.js'
import { registry, type AgentProfile } from './registry.js'
import { withDelegatedActionContext, withDelegationHop } from './delegation-context.js'
import type { ActionActor } from './custom-actions.js'
import { remoteServersForAgent, remoteToolIndex, requiresApproval, type RemoteToolMeta } from './remote-mcp.js'
import { describeDirectEffectInput } from './dapta-voice-agent-summary.js'
import { startMcpRun, finishMcpRun, type McpRunContext, type McFetcher } from './mcp-run-log.js'
import type { Locale } from '../i18n.js'

export const AGENT_HOME = path.join(config.DATA_DIR, 'agent-home')

export interface TurnParams {
  chatKey: string
  message: string
  /** Sesión SDK explícita a reanudar (chats `sdk:` de la app). */
  sdkSessionId?: string
  effort?: string
  context?: string
  imageUrl?: string
  /** Locale de quien envía el turno (ver ../i18n.ts). Sin valor ⇒ config.DEFAULT_LOCALE (cron/system). */
  locale?: string
  /** Agente del registro (ver ./registry.ts) a invocar. Ausente/desconocido ⇒ el agente por defecto. */
  agentId?: string
  /** true = ignorar el mapeo y arrancar sesión nueva. */
  newSession?: boolean
  onEvent: (e: AppSseEvent) => void
  abort?: AbortController
  /** true = turno efímero, no persistir sesión ni mapeo (cron, /synthesize). */
  ephemeral?: boolean
  /** Explicit trusted execution context. Without it, no Connected Actions are mounted. */
  actionContext?: { source: 'agent' | 'cron'; actor: ActionActor }
}

export interface TurnResult {
  text: string
  sessionId: string | null
  usage: UsageMeta | null
  errored: boolean
}

/**
 * canUseTool: auto-permite todas las herramientas EXCEPTO AskUserQuestion, que
 * se intercepta — emite ask_user_question, aparca la promesa en el registro y
 * la resuelve vía /chat/answer (o timeout). Las respuestas del usuario se
 * inyectan como updatedInput para que el turno continúe.
 *
 * NOTA: AskUserQuestion solo es alcanzable cuando el agente tiene toolset
 * (WP3+). La infraestructura queda lista aquí; verificar el round-trip en la
 * UI real (QuestionCard) es un criterio de aceptación de PRP-02.
 *
 * mcp-app-connections PRP 05 (decisión 12), generalizado por
 * dapta-mcp-integration PRP 04, añade un segundo gate manual, no uno nativo
 * del SDK: una llamada a un tool remoto commit/direct_effect (clasificado
 * así por la app, nunca reclasificado aquí — mismo motivo que
 * remote-mcp.ts documenta) reusa el MISMO mecanismo de QuestionCard que
 * AskUserQuestion, en vez de un tercer camino de confirmación — pero con
 * `purpose` distinto (`tool_approval` vs `agent_question`) para que ningún
 * cambio futuro de UI pueda debilitar uno mientras edita el otro sin que un
 * test lo note. Un turno cron (sin humano al otro lado) se niega
 * directamente, con una razón legible — nunca se le pregunta a nadie, y
 * nunca se ejecuta en silencio.
 *
 * dapta-mcp-integration PRP 05 añade el rate limit + run log ANTES de dejar
 * pasar cualquier tool remoto — no solo las que piden aprobación. Orden
 * importa: para commit/direct_effect, el rate limit se chequea DESPUÉS de
 * que el humano aprueba (una aprobación rechazada nunca consume cupo,
 * porque el provider nunca fue llamado); para safe_read/sensitive_read/
 * preview, que no tienen gate humano, se chequea inmediatamente. Un tool
 * remoto ausente de `remote.toolIndex` se auto-permite sin pasar por
 * ninguno de los dos gates — ya pasó el allowlist del SDK y la
 * clasificación de policy en el momento en que la app lo activó (y no es
 * remoto en absoluto si ni siquiera está en `remote.toolIndex`).
 */
export function makeCanUseTool(
  emit: (e: AppSseEvent) => void,
  remote: { toolIndex: Map<string, RemoteToolMeta>; isCronTurn: boolean; locale: Locale; runContext: McpRunContext; mcFetcher?: McFetcher },
): CanUseTool {
  return async (toolName, input) => {
    if (toolName === 'AskUserQuestion') {
      const rawQuestions = Array.isArray((input as { questions?: unknown }).questions)
        ? ((input as { questions: unknown[] }).questions)
        : []
      const uiQuestions: UserQuestion[] = rawQuestions.map((q) => {
        const obj = q as Record<string, any>
        return {
          question: String(obj.question ?? ''),
          header: obj.header ? String(obj.header) : undefined,
          options: Array.isArray(obj.options)
            ? obj.options.map((o: any) => ({ label: String(o?.label ?? o), description: o?.description }))
            : [],
          multiSelect: Boolean(obj.multiSelect),
        }
      })

      const { requestId, wait } = questions.create()
      emit({ type: 'ask_user_question', requestId, questions: uiQuestions, purpose: 'agent_question' })
      const answers = await wait
      if (!answers) {
        emit({ type: 'question_resolved', requestId, outcome: 'timeout' })
        return { behavior: 'allow', updatedInput: input }
      }
      emit({ type: 'question_resolved', requestId, outcome: 'answered' })
      // Inyecta las respuestas (mapa questionText → "label1, label2") de vuelta
      // al input de la herramienta.
      return { behavior: 'allow', updatedInput: { ...input, __answers: answers } }
    }

    const tool = remote.toolIndex.get(toolName)
    if (!tool) {
      return { behavior: 'allow', updatedInput: input }
    }
    const m = messages(remote.locale)

    async function gateAndLog(): Promise<PermissionResult> {
      const started = await startMcpRun(tool!, remote.runContext, remote.mcFetcher)
      if (!started.allowed) {
        return { behavior: 'deny', message: m.remoteRateLimited(tool!.displayName, Math.max(1, Math.ceil((started.retryAfterMs ?? 0) / 60_000))) }
      }
      // Fire-and-forget: never blocks the actual tool call on the run log's
      // own network round-trip. Always 'unknown' today — see
      // mcp-run-log.ts's own header for why a real ok/error signal isn't
      // available yet.
      finishMcpRun(started.invocationId, { status: 'unknown', ok: null }, remote.mcFetcher)
      return { behavior: 'allow', updatedInput: input }
    }

    if (!requiresApproval(tool.policy)) {
      return gateAndLog()
    }

    if (remote.isCronTurn) {
      // No hay humano al otro lado de un turno cron — negar y decir por qué,
      // para que el agente reporte la verdad ("no puedo enviar correo desde
      // un job programado") en vez de narrar un éxito que no ocurrió. Cubre
      // tanto commit como direct_effect — ninguno tiene un humano a quien
      // preguntarle en un turno cron. Nunca llega a gateAndLog(): un intento
      // negado antes de preguntarle a nadie no consume cupo del provider.
      return { behavior: 'deny', message: m.remoteMutatingDeniedCron(tool.displayName) }
    }

    // Commit: Dapta ya corrió el preview (sin pedir permiso, sin efecto
    // secundario) y le mostró el diff al humano en el chat — esta pregunta
    // es el gate de aprobación adicional de Business OS, no un sustituto
    // del flujo de la propia Dapta. Direct_effect (ej. create_voice_agent):
    // no hay preview del provider, así que la tarjeta incluye el resumen de
    // campos normalizado — nunca el input crudo completo.
    const question = tool.policy === 'direct_effect'
      ? m.remoteDirectEffectConfirmQuestion(tool.displayName, tool.toolName, describeDirectEffectInput(tool.toolName, input, remote.locale))
      : m.remoteMutatingConfirmQuestion(tool.displayName, tool.toolName)

    const { requestId, wait } = questions.create()
    emit({
      type: 'ask_user_question',
      requestId,
      questions: [{ question, options: [{ label: m.confirmYes }, { label: m.confirmNo }], multiSelect: false }],
      purpose: 'tool_approval',
    })
    const answers = await wait
    emit({ type: 'question_resolved', requestId, outcome: answers ? 'answered' : 'timeout' })
    // Sin respuesta (timeout) o "No" ⇒ negar. Nunca se auto-permite una
    // acción commit/direct_effect sin una confirmación explícita — declinar
    // significa que NADA ocurrió, no un reintento silencioso. Para
    // direct_effect en particular (ej. create_voice_agent, facturable y no
    // idempotente) esto es lo único que evita crear un recurso real sin
    // aprobación humana. Tampoco llega a gateAndLog(): una aprobación
    // rechazada nunca consume cupo del provider, porque nunca se le llamó.
    const approved = answers?.[question] === m.confirmYes
    if (!approved) {
      return { behavior: 'deny', message: m.remoteMutatingDeclined(tool.displayName) }
    }
    return gateAndLog()
  }
}

function composePrompt(p: TurnParams): string {
  // Punto único por el que pasa TODO turno (web, telegram, cron): acota la
  // longitud y escanea inyección (no bloqueante).
  const message = validateInput(p.message, `turn:${p.chatKey}`)
  // La app quita exactamente el prefijo "[Context: ...]\n\n" al renderizar
  // historial (useChatHistory.ts:232) — mantener este formato.
  if (p.context) return `[Context: ${p.context}]\n\n${message}`
  return message
}

async function fetchImageBlock(imageUrl: string): Promise<Record<string, unknown> | null> {
  // Anti-SSRF: la URL viene del body de la petición — validar ANTES de fetch.
  // El daemon vive en la red interna de compose y podría alcanzar la app.
  const blocked = validateUrl(imageUrl)
  if (blocked) {
    log.warn({ imageUrl: imageUrl.slice(0, 100), blocked }, 'imagen adjunta bloqueada por política de URL')
    return null
  }
  try {
    const res = await fetch(imageUrl, { signal: AbortSignal.timeout(30_000) })
    if (!res.ok) return null
    const len = Number(res.headers.get('content-length') ?? 0)
    if (len > MAX_DOWNLOAD_SIZE) {
      log.warn({ len }, 'imagen adjunta excede el tamaño máximo')
      return null
    }
    const buf = Buffer.from(await res.arrayBuffer())
    if (buf.length > MAX_DOWNLOAD_SIZE) return null
    const mime = res.headers.get('content-type')?.split(';')[0] ?? 'image/png'
    return { type: 'image', source: { type: 'base64', media_type: mime, data: buf.toString('base64') } }
  } catch (err) {
    log.warn({ err, imageUrl }, 'no se pudo descargar la imagen adjunta')
    return null
  }
}

async function buildPrompt(p: TurnParams): Promise<string | AsyncIterable<any>> {
  const text = composePrompt(p)
  if (!p.imageUrl) return text
  const image = await fetchImageBlock(p.imageUrl)
  if (!image) return text
  const content = [image, { type: 'text', text }]
  async function* stream() {
    yield { type: 'user', message: { role: 'user', content }, parent_tool_use_id: null, session_id: '' }
  }
  return stream()
}

/**
 * Ejecuta un turno del agente y traduce el stream del SDK a eventos de la
 * app. Envuelto en withDelegationHop: así delegate_to_agent (tools/delegate.ts)
 * puede ver la cadena de agentes de la delegación en curso (cycle/depth guard)
 * sin que cada capa tenga que pasarla explícitamente — ver ./delegation-context.ts.
 */
export async function runTurn(p: TurnParams): Promise<TurnResult> {
  const agent = registry.resolve(p.agentId)
  return withDelegatedActionContext(p.actionContext, () => withDelegationHop(agent.id, () => runTurnForAgent(p, agent)))
}

async function runTurnForAgent(p: TurnParams, agent: AgentProfile): Promise<TurnResult> {
  const abort = p.abort ?? new AbortController()
  const timeout = setTimeout(
    () => abort.abort(new Error(`turno excedió AGENT_TIMEOUT_MS (${config.AGENT_TIMEOUT_MS}ms)`)),
    config.AGENT_TIMEOUT_MS,
  )
  const overrides = getOverrides(agent)
  const effort = (p.effort && p.effort !== 'default' ? p.effort : overrides.effort) as Options['effort']
  const locale = resolveLocale(p.locale)

  // Una conversación queda atada a UN agente durante su vida (PRP multi-agent
  // 02): si el chatKey ya tenía una sesión SDK bajo OTRO agente, no la
  // reanudamos (evita que la persona/toolset de un agente se filtre a otro) —
  // arrancamos sesión nueva, igual que newSession/ephemeral.
  const stored = p.sdkSessionId || p.newSession || p.ephemeral ? undefined : await sessionStore.get(p.chatKey)
  const agentMismatch = !!stored && stored.agentId !== agent.id
  if (agentMismatch) {
    log.info({ chatKey: p.chatKey, from: stored!.agentId, to: agent.id }, 'agente distinto para este chatKey — sesión SDK nueva (sin bleed de persona)')
  }
  const resume = p.sdkSessionId ?? (agentMismatch ? undefined : stored?.sdkSessionId)
  const translator = new TurnTranslator(p.onEvent, { model: overrides.model })

  // Conexiones MCP activas del registro, cualquier provider
  // (dapta-mcp-integration PRP 01, antes mcp-app-connections PRP 05) —
  // leídas frescas en CADA turno, igual que el business-os server de abajo,
  // porque los grants y el catálogo de conexiones cambian bajo un proceso
  // de larga duración. Son objetos planos serializables (no un McpServer con
  // estado como business-os), pero el motivo de reconstruirlos por turno es
  // el mismo: reflejar un `POST /agents/reload` reciente sin esperar a que
  // se reconstruya nada más.
  const mcpConnections = registry.getMcpConnections()
  const remoteServers = remoteServersForAgent(agent, mcpConnections)
  const toolIndex = remoteToolIndex(agent, mcpConnections)
  // Same actor the business-os server's Custom Actions already require
  // (actionDefinitionsForTurn above) — reused rather than re-derived so the
  // run log's actor legality matches theirs exactly. Absent actionContext
  // ⇒ null actor ⇒ startMcpRun() skips the rate-limit/log entirely for this
  // turn rather than writing a row that can't satisfy the DB's actor check.
  const mcpRunContext = {
    agentId: agent.id,
    chatSessionId: p.chatKey,
    source: (p.actionContext?.source ?? 'agent') as 'agent' | 'cron',
    actor: p.actionContext?.actor ?? null,
  }

  const options: Options = {
    resume,
    model: overrides.model,
    effort,
    systemPrompt: buildSystemPrompt(agent, locale, registry.list()),
    includePartialMessages: true,
    // Servidor MCP business-os (opera el tablero, calendario, finanzas, push,
    // delegate_to_agent) + herramientas de lectura/investigación integradas,
    // + 0..n servidores MCP remotos (Gmail, Notion, ... y en el futuro Dapta)
    // de las conexiones que este agente tiene explícitamente concedidas.
    // Construido fresco en CADA turno (PRP 29) — no un objeto compartido,
    // para que turnos concurrentes (p.ej. dos crons con el mismo minuto de
    // disparo) no compitan por el mismo McpServer con estado.
    mcpServers: {
      'business-os': createBusinessOsServer(p.actionContext ? {
        agentId: agent.id,
        source: p.actionContext.source,
        actor: p.actionContext.actor,
        actionDefinitions: actionDefinitionsForTurn(p.actionContext, agent.effectiveCustomActionIds, registry.getCustomActions()),
      } : undefined),
      ...remoteServers,
    },
    // Tools de ESTE agente (registry.ts: agent.tools ∪ skills, ∩ el techo
    // daemon-wide, + delegate_to_agent si canDelegateTo lo habilita, + las
    // tools remotas de sus conexiones MCP concedidas). Sin `tools`
    // declarado en agents.json ⇒ el set completo de siempre — las
    // conexiones remotas NUNCA se infieren de eso (decisión 6), solo de un
    // grant explícito.
    allowedTools: agent.effectiveAllowedTools,
    // Herramientas destructivas solo si se habilita explícitamente — el
    // scoping por agente SOLO puede restar, nunca las vuelve a sumar.
    disallowedTools: config.ALLOW_CODING_TOOLS ? [] : ['Bash', 'Edit', 'Write'],
    // 'default' + canUseTool: las herramientas corren sin prompt (auto-allow)
    // salvo AskUserQuestion (interceptada para el QuestionCard) y una acción
    // remota commit/direct_effect (interceptada igual — decisión 12).
    permissionMode: 'default',
    canUseTool: makeCanUseTool(p.onEvent, { toolIndex, isCronTurn: p.actionContext?.source === 'cron', locale, runContext: mcpRunContext }),
    settingSources: [],
    persistSession: !p.ephemeral,
    cwd: AGENT_HOME,
    abortController: abort,
  }

  const started = Date.now()
  log.info({ chatKey: p.chatKey, agentId: agent.id, resume, model: overrides.model, effort }, 'turn start')
  try {
    const q = query({ prompt: await buildPrompt(p), options })
    for await (const msg of q) {
      translator.handle(msg as Record<string, any>)
    }
  } catch (err) {
    if (abort.signal.aborted) {
      p.onEvent({ type: 'interrupt' })
      p.onEvent({ type: 'error', message: messages(locale).interrupted })
      translator.errored = true
      translator.finalText = messages(locale).interrupted
    } else {
      const message = err instanceof Error ? err.message : String(err)
      log.error({ err, chatKey: p.chatKey }, 'turn failed')
      p.onEvent({ type: 'error', message })
      translator.errored = true
      // A turn that throws before the SDK ever emits its first 'result'
      // message (connection failure, auth error, etc.) leaves finalText at
      // its '' initial value — handleResult() is the only other place that
      // sets it. Callers that pass a no-op onEvent (every cron run, see
      // scheduler/run-job.ts) then have no way to see the real message at
      // all: result.text ends up '', and `result.text || 'error'` silently
      // replaces it with the literal string 'error'. Setting it here means
      // the caller gets the real message through the return value too, not
      // only through onEvent.
      translator.finalText = message
    }
  } finally {
    clearTimeout(timeout)
  }

  if (translator.sessionId && !p.ephemeral) {
    await sessionStore.set(p.chatKey, translator.sessionId, agent.id)
  }
  log.info(
    { chatKey: p.chatKey, sessionId: translator.sessionId, ms: Date.now() - started, errored: translator.errored },
    'turn end',
  )
  return {
    text: translator.finalText,
    sessionId: translator.sessionId,
    usage: translator.usage,
    errored: translator.errored,
  }
}
