import fs from 'node:fs'
import { config } from './config.js'
import { log } from './log.js'
import { createServer } from './http/server.js'
import { AGENT_HOME } from './agent/engine.js'
import { registry } from './agent/registry.js'
import { registerChatRoutes } from './http/routes/chat.js'
import { registerModelRoutes } from './http/routes/models.js'
import { registerAgentRoutes } from './http/routes/agents.js'
import { registerSessionRoutes } from './http/routes/sessions.js'
import { registerSynthesizeRoutes } from './http/routes/synthesize.js'
import { registerScheduleRoutes } from './http/routes/schedule.js'
import { registerTtsRoutes } from './http/routes/tts.js'
import { scheduler } from './scheduler/scheduler.js'
import { telegramChannel } from './channels/telegram/bot.js'

// Sin esto, cualquier promesa no atrapada (fuera de los try/catch ya
// existentes en engine.ts/handlers.ts) tumba el proceso SIN dejar rastro —
// visto en vivo: el daemon murió repetidas veces justo después de "turn
// start", sin "turn failed" ni ningún otro log, indistinguible de un kill
// externo hasta que se agregó esto. Loguea con el stack completo y AÚN así
// sale (no intenta seguir corriendo en un estado que ya demostró ser
// inesperado) — el objetivo es diagnosticar la próxima vez, no enmascararla.
process.on('uncaughtException', (err) => {
  log.error({ err }, 'uncaughtException — el proceso va a salir')
  process.exit(1)
})
process.on('unhandledRejection', (reason) => {
  log.error({ err: reason }, 'unhandledRejection — el proceso va a salir')
  process.exit(1)
})

fs.mkdirSync(AGENT_HOME, { recursive: true })

// Debe resolverse antes de aceptar tráfico (PRP 13): carga la flota
// (Supabase vía la app → caché local → agents.json legacy → agente único por
// defecto) y arranca su refresh periódico.
await registry.init()

registerChatRoutes()
registerModelRoutes()
registerAgentRoutes()
registerSessionRoutes()
registerSynthesizeRoutes()
registerScheduleRoutes()
registerTtsRoutes()
scheduler.start()
void telegramChannel.start()

const server = createServer()
server.listen(config.PORT, () => {
  log.info(
    { port: config.PORT, model: config.AGENT_MODEL, missionControl: config.MISSION_CONTROL_URL, dataDir: config.DATA_DIR },
    'business-os daemon listening',
  )
  if (!config.ANTHROPIC_API_KEY) {
    log.warn('ANTHROPIC_API_KEY no está definido — el SDK intentará otras credenciales (perfil `ant auth login`); los turnos fallarán si no hay ninguna')
  }
})

function shutdown(signal: string) {
  log.info({ signal }, 'shutting down')
  scheduler.stop()
  void telegramChannel.stop()
  server.close(() => process.exit(0))
  // Salida dura si algo queda colgado (streams SSE abiertos, etc.)
  setTimeout(() => process.exit(0), 5_000).unref()
}
process.on('SIGTERM', () => shutdown('SIGTERM'))
process.on('SIGINT', () => shutdown('SIGINT'))
