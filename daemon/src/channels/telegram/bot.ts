import { Bot } from 'grammy'
import { config } from '../../config.js'
import { log } from '../../log.js'
import { registerTelegramHandlers, allowed as allowedTelegramUserIds } from './handlers.js'
import { toTelegramChunks } from './format.js'
import type { ChannelAdapter } from '../types.js'

/**
 * Canal Telegram con long-polling (amigable con NAT/VPS sin TLS público).
 * Se activa solo si TELEGRAM_BOT_TOKEN está definido.
 */
class TelegramChannel implements ChannelAdapter {
  readonly name = 'telegram'
  private bot: Bot | null = null

  async start(): Promise<void> {
    if (!config.TELEGRAM_BOT_TOKEN) {
      log.info('TELEGRAM_BOT_TOKEN no definido — canal Telegram deshabilitado')
      return
    }
    const bot = new Bot(config.TELEGRAM_BOT_TOKEN)
    registerTelegramHandlers(bot)
    bot.catch((err) => log.error({ err: err.error }, 'error en el bot de Telegram'))
    this.bot = bot
    // start() no resuelve mientras el bot corre; lo lanzamos sin await.
    void bot.start({ onStart: (info) => log.info({ username: info.username }, 'bot de Telegram en línea') })
  }

  async stop(): Promise<void> {
    // bot.stop() confirma el offset de updates (no pierde updates pendientes).
    if (this.bot) await this.bot.stop()
  }

  /**
   * Envío proactivo a UN chat: DM, grupo o forum topic (message_thread_id).
   * Usado por crons con destino Telegram (ver scheduler/run-job.ts). Parte el
   * texto en chunks ≤4096 y convierte markdown ligero -> HTML. Reintenta cada
   * chunk sin parse_mode si el parse HTML falla (paridad con handlers.ts).
   * Devuelve true SOLO si todos los chunks llegaron -- no-op (false) si el
   * canal nunca arrancó.
   */
  async sendTo(chatId: string, text: string, opts: { threadId?: number } = {}): Promise<boolean> {
    if (!this.bot) {
      log.info({ chatId }, 'sendTo: canal Telegram no iniciado — se omite')
      return false
    }
    const base: Record<string, unknown> = {}
    if (opts.threadId !== undefined) base.message_thread_id = opts.threadId
    const chunks = toTelegramChunks(text)
    let allSent = true
    for (const chunk of chunks) {
      try {
        await this.bot.api.sendMessage(Number(chatId), chunk, { ...base, parse_mode: 'HTML' })
      } catch (err) {
        // Reintento sin HTML: un parse fallido no debe perder el mensaje entero.
        try {
          await this.bot.api.sendMessage(Number(chatId), chunk, base)
        } catch (err2) {
          allSent = false
          log.warn({ err: err2, chatId, threadId: opts.threadId }, 'sendTo: envío de chunk falló')
        }
      }
    }
    if (allSent) log.info({ chatId, threadId: opts.threadId, chunks: chunks.length }, 'sendTo: enviado')
    return allSent
  }

  /**
   * Broadcast a cada chat de TELEGRAM_ALLOWED_USER_IDS (DMs) -- comportamiento
   * legacy de `telegram: true`. No-op silencioso si el canal nunca arrancó o el
   * allowlist está vacío: un cron nunca debe fallar porque Telegram no esté
   * configurado. Una sola ruta de envío (sendTo), así el chunking, el retry sin
   * HTML y el logging honesto de éxito/fallo aplican por igual a DMs y grupos.
   */
  async broadcastToAllowed(text: string): Promise<void> {
    if (!this.bot) {
      log.info('broadcastToAllowed: canal Telegram no iniciado — se omite')
      return
    }
    if (allowedTelegramUserIds.size === 0) {
      log.info('broadcastToAllowed: TELEGRAM_ALLOWED_USER_IDS vacío — se omite')
      return
    }
    for (const chatId of allowedTelegramUserIds) {
      await this.sendTo(chatId, text)
    }
  }
}

export const telegramChannel = new TelegramChannel()
