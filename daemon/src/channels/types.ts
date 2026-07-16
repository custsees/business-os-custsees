/**
 * Interfaz de canal genérica. Telegram la implementa ahora; WhatsApp/SMS pueden
 * enchufarse después detrás del mismo contrato (chatKey → sesión SDK compartida).
 */
export interface InboundMessage {
  /** chatKey estable, p.ej. `tg:<telegramChatId>`. */
  chatKey: string
  text: string
  /** true si vino de una nota de voz (para responder con voz). */
  isVoice?: boolean
  imageUrl?: string
}

export interface ChannelAdapter {
  readonly name: string
  start(): Promise<void>
  stop(): Promise<void>
}
