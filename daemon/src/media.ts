import { log } from './log.js'

const MAX_BYTES = 20 * 1024 * 1024 // límite de getFile de Telegram

/**
 * Descarga un archivo de Telegram por file_path (getFile → download). Devuelve
 * el buffer o null. Guarda el tope de 20MB de la Bot API.
 */
export async function downloadTelegramFile(botToken: string, filePath: string): Promise<Buffer | null> {
  try {
    const url = `https://api.telegram.org/file/bot${botToken}/${filePath}`
    const res = await fetch(url, { signal: AbortSignal.timeout(60_000) })
    if (!res.ok) {
      log.warn({ status: res.status }, 'descarga de archivo Telegram falló')
      return null
    }
    const len = Number(res.headers.get('content-length') ?? 0)
    if (len > MAX_BYTES) {
      log.warn({ len }, 'archivo Telegram excede 20MB — se omite')
      return null
    }
    const buf = Buffer.from(await res.arrayBuffer())
    if (buf.length > MAX_BYTES) return null
    return buf
  } catch (err) {
    log.error({ err }, 'error descargando archivo de Telegram')
    return null
  }
}
