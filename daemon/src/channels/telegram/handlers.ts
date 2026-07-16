import type { Bot, Context } from 'grammy'
import { config } from '../../config.js'
import { log } from '../../log.js'
import { runTurn } from '../../agent/engine.js'
import { reportStart, reportEnd, reportError } from '../../mc/events.js'
import { transcribe, synthesize } from '../../voice.js'
import { downloadTelegramFile } from '../../media.js'
import { scanInjection } from '../../security.js'
import { wrapExternal } from '../../security-preamble.js'
import { toTelegramChunks } from './format.js'

const allowed = new Set(
  (config.TELEGRAM_ALLOWED_USER_IDS ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
)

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

async function respond(ctx: Context, chatKey: string, text: string, opts: { withVoice: boolean }): Promise<void> {
  const runId = `tg-${Date.now()}`
  await reportStart({ runId, source: 'business-os', prompt: text })
  await ctx.replyWithChatAction('typing').catch(() => {})

  const result = await runTurn({
    chatKey,
    message: text,
    onEvent: () => {},
  })

  if (result.errored) {
    await reportError({ runId, source: 'business-os', prompt: text, error: result.text || 'error' })
    await ctx.reply('Hubo un error procesando tu mensaje.').catch(() => {})
    return
  }
  await reportEnd({ runId, source: 'business-os', prompt: text, response: result.text, usage: result.usage })

  const answer = result.text || '(sin respuesta)'
  for (const chunk of toTelegramChunks(answer)) {
    await ctx.reply(chunk, { parse_mode: 'HTML' }).catch(async () => {
      await ctx.reply(chunk).catch(() => {}) // reintento sin HTML si el parse falla
    })
  }

  if (opts.withVoice || config.TELEGRAM_VOICE_REPLIES) {
    const audio = await synthesize(answer, 'ogg')
    if (audio) await ctx.replyWithVoice(new (await import('grammy')).InputFile(audio, 'reply.ogg')).catch(() => {})
  }
}

export function registerTelegramHandlers(bot: Bot): void {
  bot.on('message:text', async (ctx) => {
    if (!isAllowed(ctx)) return
    const text = ctx.message.text
    scanInjection(text, 'telegram:text')
    const chatKey = `tg:${ctx.chat.id}`
    await respond(ctx, chatKey, text, { withVoice: false })
  })

  bot.on('message:voice', async (ctx) => {
    if (!isAllowed(ctx)) return
    const chatKey = `tg:${ctx.chat.id}`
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
    scanInjection(text, 'telegram:voice')
    await respond(ctx, chatKey, text, { withVoice: true })
  })

  bot.on('message:photo', async (ctx) => {
    if (!isAllowed(ctx)) return
    const chatKey = `tg:${ctx.chat.id}`
    const photo = ctx.message.photo.at(-1) // mayor resolución
    const caption = ctx.message.caption ?? 'Describe esta imagen.'
    scanInjection(caption, 'telegram:caption')
    const url = photo ? await fileUrl(ctx, photo.file_id) : null
    await ctx.replyWithChatAction('typing').catch(() => {})
    const runId = `tg-${Date.now()}`
    await reportStart({ runId, source: 'business-os', prompt: caption })
    const result = await runTurn({ chatKey, message: caption, imageUrl: url ?? undefined, onEvent: () => {} })
    await reportEnd({ runId, source: 'business-os', prompt: caption, response: result.text, usage: result.usage })
    for (const chunk of toTelegramChunks(result.text || '(sin respuesta)')) {
      await ctx.reply(chunk, { parse_mode: 'HTML' }).catch(() => ctx.reply(chunk).catch(() => {}))
    }
  })

  bot.on('message:document', async (ctx) => {
    if (!isAllowed(ctx)) return
    const chatKey = `tg:${ctx.chat.id}`
    const doc = ctx.message.document
    const caption = ctx.message.caption ?? ''
    if (!config.TELEGRAM_BOT_TOKEN) return
    const file = await ctx.api.getFile(doc.file_id).catch(() => null)
    const buf = file?.file_path ? await downloadTelegramFile(config.TELEGRAM_BOT_TOKEN, file.file_path) : null
    // Solo intentamos texto plano; binarios se ignoran con nota.
    let body = ''
    if (buf && /^text\/|json|csv|markdown/.test(doc.mime_type ?? '')) {
      body = wrapExternal(buf.toString('utf8').slice(0, 20000), `telegram:doc:${doc.file_name}`)
    }
    scanInjection(body || caption, 'telegram:document')
    const message = body
      ? `${caption || 'Analiza este documento.'}\n\n${body}`
      : `El usuario envió un archivo "${doc.file_name}" que no puedo leer como texto. ${caption}`
    await respond(ctx, chatKey, message, { withVoice: false })
  })

  log.info({ allowlist: allowed.size }, 'handlers de Telegram registrados')
}
