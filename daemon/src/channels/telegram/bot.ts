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
   * Envío proactivo (fuera de un update entrante) a cada chat de
   * TELEGRAM_ALLOWED_USER_IDS -- usado por crons con `telegram: true`
   * (ver scheduler/run-job.ts). No-op silencioso (solo log) si el canal
   * nunca arrancó (sin TELEGRAM_BOT_TOKEN) o el allowlist está vacío --
   * un cron nunca debe fallar porque Telegram no esté configurado.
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
    const chunks = toTelegramChunks(text)
    for (const chatId of allowedTelegramUserIds) {
      for (const chunk of chunks) {
        try {
          await this.bot.api.sendMessage(Number(chatId), chunk, { parse_mode: 'HTML' })
        } catch (err) {
          log.warn({ err, chatId }, 'broadcastToAllowed: envío falló')
          continue
        }
      }
      log.info({ chatId, chunks: chunks.length }, 'broadcastToAllowed: enviado')
    }
  }
}

export const telegramChannel = new TelegramChannel()
