import { route, json, readJson } from '../server.js'
import { synthesize } from '../../voice.js'

/**
 * POST /tts {text} → audio/mpeg. Lo consume la app en /api/chat/tts
 * (botón de audio del chat). Comparte voice.ts con el canal de Telegram.
 */
export function registerTtsRoutes(): void {
  route('POST', '/tts', async (req, res) => {
    const body = await readJson<{ text?: string }>(req)
    const text = (body.text ?? '').trim()
    if (!text) {
      json(res, 400, { error: 'text requerido' })
      return
    }
    const audio = await synthesize(text, 'mp3')
    if (!audio) {
      json(res, 503, { error: 'TTS no disponible (revisa ELEVENLABS_API_KEY / VOICE_ID)' })
      return
    }
    res.writeHead(200, { 'content-type': 'audio/mpeg', 'content-length': String(audio.length) })
    res.end(audio)
  })
}
