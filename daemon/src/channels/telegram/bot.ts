import { Bot } from 'grammy'
import { config } from '../../config.js'
import { log } from '../../log.js'
import { registerTelegramHandlers } from './handlers.js'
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
}

export const telegramChannel = new TelegramChannel()
