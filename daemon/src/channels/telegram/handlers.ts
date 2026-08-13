import type { Bot, Context } from 'grammy'
import { config } from '../../config.js'
import { log } from '../../log.js'
import { runTurn } from '../../agent/engine.js'
import { tryInlineCommand } from '../../agent/commands.js'
import { sessionStore } from '../../sessions/store.js'
import { agentPinStore } from '../../sessions/agent-pin.js'
import { registry } from '../../agent/registry.js'
import { reportStart, reportEnd, reportError } from '../../mc/events.js'
import { transcribe, synthesize } from '../../voice.js'
import { downloadTelegramFile } from '../../media.js'
import { redactConnectionSecrets, scanInjection } from '../../security.js'
import { wrapExternal } from '../../security-preamble.js'
import { resolveLocale } from '../../i18n.js'
import { toTelegramChunks } from './format.js'

// Exportado para el envío proactivo (bot.ts's broadcastToAllowed) -- mismo
// allowlist que gatea mensajes entrantes, reusado como lista de destino.
export const allowed = new Set(
  (config.TELEGRAM_ALLOWED_USER_IDS ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
)

// Preferencia de voz por chat (/voice). Default: TELEGRAM_VOICE_REPLIES.
const voiceOverrides = new Map<string, boolean>()
function voicePref(chatId: string): boolean {
  return voiceOverrides.get(chatId) ?? config.TELEGRAM_VOICE_REPLIES
}

// Telegram no tiene locale por usuario (a diferencia de la app, que resuelve
// getLocale() por request) — cae siempre a config.DEFAULT_LOCALE.
const TELEGRAM_LOCALE = resolveLocale(undefined)

/**
 * Un chat de Telegram puede hablar con distintos agentes vía `/use <id>`
 * (PRP multi-agent 02) — el pin se persiste por el chatId CRUDO (sin el
 * agente), y el chatKey real usado por sesiones/turnos lo compone esta
 * función: `tg:<chatId>:<agentId>`, así cada (chat, agente) tiene su propia
 * sesión SDK aislada, restart-safe.
 */
function currentAgentId(rawChatId: string): string {
  return registry.resolve(agentPinStore.get(`tg:${rawChatId}`)).id
}

function chatKeyFor(rawChatId: string): string {
  return `tg:${rawChatId}:${currentAgentId(rawChatId)}`
}

function isAllowed(ctx: Context): boolean {
  const uid = ctx.from?.id
  if (allowed.size === 0) return false // sin allowlist: no responde a nadie
  return uid !== undefined && allowed.has(String(uid))
}

async function fileUrl(ctx: Context, fileId: string): Promise<string | null> {
  try {
    const file = await ctx.api.getFile(fileId)
    if (!file.file_path) return null
    return `https://api.telegram.org/file/bot${config.TELEGRAM_BOT_TOKEN}/${file.file_path}`
  } catch {
    return null
  }
}

async function respond(ctx: Context, chatKey: string, agentId: string, text: string, opts: { withVoice: boolean }): Promise<void> {
  const safeText = redactConnectionSecrets(text)
  const runId = `tg-${Date.now()}`
  await reportStart({ runId, source: 'business-os', prompt: safeText, agentId })
  await ctx.replyWithChatAction('typing').catch(() => {})

  const result = await runTurn({
    chatKey,
    message: safeText,
    agentId,
    actionContext: { source: 'agent', actor: { kind: 'channel', channel: 'telegram' } },
    onEvent: () => {},
  })

  if (result.errored) {
    await reportError({ runId, source: 'business-os', prompt: safeText, error: result.text || 'error', agentId })
    await ctx.reply('Hubo un error procesando tu mensaje.').catch(() => {})
    return
  }
  await reportEnd({ runId, source: 'business-os', prompt: safeText, response: result.text, usage: result.usage, agentId })

  const answer = result.text || '(sin respuesta)'
  for (const chunk of toTelegramChunks(answer)) {
    await ctx.reply(chunk, { parse_mode: 'HTML' }).catch(async () => {
      await ctx.reply(chunk).catch(() => {}) // reintento sin HTML si el parse falla
    })
  }

  // Responde con voz si la entrada fue voz, o si este chat lo tiene activado.
  if (opts.withVoice || voicePref(String(ctx.chat?.id ?? ''))) {
    const audio = await synthesize(answer, 'ogg')
    if (audio) await ctx.replyWithVoice(new (await import('grammy')).InputFile(audio, 'reply.ogg')).catch(() => {})
  }
}

export function registerTelegramHandlers(bot: Bot): void {
  // /chatid — SIN allowlist a propósito: resuelve el huevo-y-gallina del setup
  // (un usuario nuevo necesita su id para ponerlo en TELEGRAM_ALLOWED_USER_IDS,
  // y si no, el bot lo ignora en silencio). Solo revela su propio id.
  bot.command('chatid', async (ctx) => {
    const uid = ctx.from?.id
    await ctx.reply(
      `Tu user id de Telegram es: <code>${uid}</code>\n\n` +
        'Agrégalo a <code>TELEGRAM_ALLOWED_USER_IDS</code> en el .env del daemon y reinícialo para que te responda.',
      { parse_mode: 'HTML' },
    ).catch(() => {})
  })

  bot.command('start', async (ctx) => {
    if (!isAllowed(ctx)) {
      await ctx.reply('No estás en la lista de acceso. Usa /chatid para ver tu id y pídele al dueño que lo agregue.').catch(() => {})
      return
    }
    await ctx.reply(
      `Hola. Soy ${config.AGENT_NAME}, tu agente de Business OS.\n\n` +
        'Escríbeme normal, mándame notas de voz, fotos o documentos.\n\n' +
        'Comandos: /newchat (empezar de cero), /voice (alternar respuestas habladas), ' +
        '/agents (listar agentes), /use <id> (cambiar de agente), /chatid.',
    ).catch(() => {})
  })

  // /newchat — olvida la sesión SDK del agente ACTUAL de este chat (equivalente al POST /newchat).
  bot.command('newchat', async (ctx) => {
    if (!isAllowed(ctx)) return
    await sessionStore.clear(chatKeyFor(String(ctx.chat.id)))
    await ctx.reply('Listo, empezamos de cero.').catch(() => {})
  })

  // /voice — alterna respuestas habladas para ESTE chat.
  bot.command('voice', async (ctx) => {
    if (!isAllowed(ctx)) return
    const key = String(ctx.chat.id)
    const now = !voicePref(key)
    voiceOverrides.set(key, now)
    await ctx.reply(now ? 'Respuestas habladas: ACTIVADAS.' : 'Respuestas habladas: desactivadas.').catch(() => {})
  })

  bot.on('message:text', async (ctx) => {
    if (!isAllowed(ctx)) return
    const text = redactConnectionSecrets(ctx.message.text)
    scanInjection(text, 'telegram:text')
    const rawChatId = String(ctx.chat.id)
    const pinKey = `tg:${rawChatId}`
    const agent = registry.resolve(currentAgentId(rawChatId))

    // /model, /effort, /agents, /use — mismos comandos inline que la app, sin turno.
    const inline = tryInlineCommand(text, TELEGRAM_LOCALE, pinKey, agent)
    if (inline) {
      const reply = inline.filter((e) => e.type === 'result').map((e) => (e as { text: string }).text).join('\n')
      if (reply) await ctx.reply(reply, { parse_mode: 'Markdown' }).catch(() => ctx.reply(reply).catch(() => {}))
      return
    }

    await respond(ctx, chatKeyFor(rawChatId), agent.id, text, { withVoice: false })
  })

  bot.on('message:voice', async (ctx) => {
    if (!isAllowed(ctx)) return
    const rawChatId = String(ctx.chat.id)
    await ctx.replyWithChatAction('typing').catch(() => {})
    const file = await ctx.api.getFile(ctx.message.voice.file_id).catch(() => null)
    if (!file?.file_path || !config.TELEGRAM_BOT_TOKEN) {
      await ctx.reply('No pude leer la nota de voz.').catch(() => {})
      return
    }
    const audio = await downloadTelegramFile(config.TELEGRAM_BOT_TOKEN, file.file_path)
    if (!audio) { await ctx.reply('No pude descargar la nota de voz.').catch(() => {}); return }
    const text = await transcribe(audio, 'voice.ogg')
    if (!text) { await ctx.reply('No pude transcribir la nota de voz.').catch(() => {}); return }
    const safeText = redactConnectionSecrets(text)
    scanInjection(safeText, 'telegram:voice')
    await respond(ctx, chatKeyFor(rawChatId), currentAgentId(rawChatId), safeText, { withVoice: true })
  })

  bot.on('message:photo', async (ctx) => {
    if (!isAllowed(ctx)) return
    const rawChatId = String(ctx.chat.id)
    const photo = ctx.message.photo.at(-1) // mayor resolución
    const caption = redactConnectionSecrets(ctx.message.caption ?? 'Describe esta imagen.')
    scanInjection(caption, 'telegram:caption')
    const url = photo ? await fileUrl(ctx, photo.file_id) : null
    await ctx.replyWithChatAction('typing').catch(() => {})
    const agentId = currentAgentId(rawChatId)
    const runId = `tg-${Date.now()}`
    await reportStart({ runId, source: 'business-os', prompt: caption, agentId })
    const result = await runTurn({ chatKey: chatKeyFor(rawChatId), message: caption, imageUrl: url ?? undefined, agentId, actionContext: { source: 'agent', actor: { kind: 'channel', channel: 'telegram' } }, onEvent: () => {} })
    await reportEnd({ runId, source: 'business-os', prompt: caption, response: result.text, usage: result.usage, agentId })
    for (const chunk of toTelegramChunks(result.text || '(sin respuesta)')) {
      await ctx.reply(chunk, { parse_mode: 'HTML' }).catch(() => ctx.reply(chunk).catch(() => {}))
    }
  })

  bot.on('message:document', async (ctx) => {
    if (!isAllowed(ctx)) return
    const rawChatId = String(ctx.chat.id)
    const doc = ctx.message.document
    const caption = redactConnectionSecrets(ctx.message.caption ?? '')
    if (!config.TELEGRAM_BOT_TOKEN) return
    const file = await ctx.api.getFile(doc.file_id).catch(() => null)
    const buf = file?.file_path ? await downloadTelegramFile(config.TELEGRAM_BOT_TOKEN, file.file_path) : null
    // Solo intentamos texto plano; binarios se ignoran con nota.
    let body = ''
    if (buf && /^text\/|json|csv|markdown/.test(doc.mime_type ?? '')) {
      body = wrapExternal(redactConnectionSecrets(buf.toString('utf8').slice(0, 20000)), `telegram:doc:${doc.file_name}`)
    }
    scanInjection(body || caption, 'telegram:document')
    const message = body
      ? `${caption || 'Analiza este documento.'}\n\n${body}`
      : `El usuario envió un archivo "${doc.file_name}" que no puedo leer como texto. ${caption}`
    await respond(ctx, chatKeyFor(rawChatId), currentAgentId(rawChatId), message, { withVoice: false })
  })

  log.info({ allowlist: allowed.size }, 'handlers de Telegram registrados')
}
