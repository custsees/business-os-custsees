import { config } from './config.js'
import { log } from './log.js'

/**
 * STT con Groq Whisper (whisper-large-v3-turbo) — mismo proveedor que usa la
 * app en /api/chat/transcribe. Devuelve el texto o '' si no hay clave/falla.
 */
export async function transcribe(audio: Buffer, filename = 'audio.ogg'): Promise<string> {
  if (!config.GROQ_API_KEY) {
    log.warn('GROQ_API_KEY no definido — no se puede transcribir')
    return ''
  }
  const form = new FormData()
  form.append('file', new Blob([new Uint8Array(audio)]), filename)
  form.append('model', 'whisper-large-v3-turbo')
  form.append('language', 'es')
  try {
    const res = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
      method: 'POST',
      headers: { authorization: `Bearer ${config.GROQ_API_KEY}` },
      body: form,
      signal: AbortSignal.timeout(60_000),
    })
    if (!res.ok) {
      log.warn({ status: res.status }, 'Groq STT falló')
      return ''
    }
    const data = (await res.json()) as { text?: string }
    return data.text?.trim() ?? ''
  } catch (err) {
    log.error({ err }, 'error en transcripción')
    return ''
  }
}

export type TtsFormat = 'mp3' | 'ogg'

/**
 * TTS con ElevenLabs (eleven_flash_v2_5 por defecto). `mp3` para /tts (web),
 * `ogg` (opus) para notas de voz de Telegram. Devuelve el audio o null.
 */
export async function synthesize(text: string, format: TtsFormat = 'mp3'): Promise<Buffer | null> {
  if (!config.ELEVENLABS_API_KEY || !config.ELEVENLABS_VOICE_ID) {
    log.warn('ELEVENLABS_API_KEY/VOICE_ID no definidos — no se puede sintetizar voz')
    return null
  }
  const clean = text.slice(0, 5000)
  const outputFormat = format === 'ogg' ? 'opus_48000_64' : 'mp3_44100_128'
  try {
    const res = await fetch(
      `https://api.elevenlabs.io/v1/text-to-speech/${config.ELEVENLABS_VOICE_ID}?output_format=${outputFormat}`,
      {
        method: 'POST',
        headers: {
          'xi-api-key': config.ELEVENLABS_API_KEY,
          'content-type': 'application/json',
        },
        body: JSON.stringify({ text: clean, model_id: config.ELEVENLABS_TTS_MODEL }),
        signal: AbortSignal.timeout(60_000),
      },
    )
    if (!res.ok) {
      log.warn({ status: res.status }, 'ElevenLabs TTS falló')
      return null
    }
    return Buffer.from(await res.arrayBuffer())
  } catch (err) {
    log.error({ err }, 'error en síntesis de voz')
    return null
  }
}
