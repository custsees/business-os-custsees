import { route, json, readJson } from '../server.js'
import { SseWriter } from '../sse.js'
import { runTurn } from '../../agent/engine.js'

/**
 * POST /synthesize — turno one-shot SSE, sin persistencia de sesión. Lo usa la
 * sala de síntesis del Artificial Brain (src/app/api/cerebro/synthesize).
 * La app hace passthrough del stream verbatim y cae a un CLI local si falla.
 */
export function registerSynthesizeRoutes(): void {
  route('POST', '/synthesize', async (req, res) => {
    const body = await readJson<{ prompt?: string }>(req)
    const prompt = (body.prompt ?? '').trim()
    if (!prompt) {
      json(res, 400, { error: 'prompt requerido' })
      return
    }
    const sse = new SseWriter(res)
    await runTurn({
      chatKey: `synth-${Date.now()}`,
      message: prompt,
      ephemeral: true,
      onEvent: (e) => sse.frame(e),
    })
    sse.done()
  })
}
