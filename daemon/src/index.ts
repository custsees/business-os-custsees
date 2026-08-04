import fs from 'node:fs'
import { config } from './config.js'
import { log } from './log.js'
import { acquireSingleInstanceLock } from './lock.js'
import { createServer } from './http/server.js'
import { AGENT_HOME } from './agent/engine.js'
import { registry } from './agent/registry.js'
import { sweepFinanceTmp } from './agent/tools/finance-docs.js'
import { registerChatRoutes } from './http/routes/chat.js'
import { registerModelRoutes } from './http/routes/models.js'
import { registerAgentRoutes } from './http/routes/agents.js'
import { registerSessionRoutes } from './http/routes/sessions.js'
import { registerSynthesizeRoutes } from './http/routes/synthesize.js'
import { registerScheduleRoutes } from './http/routes/schedule.js'
import { registerDeckRoutes } from './http/routes/deck.js'
import { registerTtsRoutes } from './http/routes/tts.js'
import { registerCredentialsRoutes } from './http/routes/credentials.js'
import { registerUsageRoutes } from './http/routes/usage.js'
import { scheduler } from './scheduler/scheduler.js'
import { telegramChannel } from './channels/telegram/bot.js'
import { startUsageWatch, stopUsageWatch } from './agent/usage-watch.js'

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
fs.mkdirSync(config.DATA_DIR, { recursive: true })

// Lock de instancia única (PRP 17) ANTES de cualquier singleton con efectos.
// Dos daemons sobre la misma instalación (mismo DATA_DIR) dispararían crons y
// entregarían a Telegram por duplicado — el segundo se niega a arrancar.
let releaseLock: () => void = () => {}
if (!config.DAEMON_ALLOW_MULTIPLE) {
  const lock = acquireSingleInstanceLock(config.DATA_DIR, { port: config.PORT })
  if (!lock.ok) {
    log.error(
      { holder: lock.holder, dataDir: config.DATA_DIR },
      `otra instancia del daemon ya corre para esta instalación (pid ${lock.holder.pid}, puerto ${lock.holder.port}). ` +
        'Detén la otra, o usa DAEMON_ALLOW_MULTIPLE=1 si de verdad quieres dos. Saliendo.',
    )
    process.exit(1)
  }
  releaseLock = lock.release
}

// Estados de cuenta descargados por una corrida que murió a medias (PRP 03).
// El caso normal los borra al cerrar el documento; esto cubre la caída, que es
// justo cuando quedarían en claro en disco indefinidamente. Tras el lock, así
// que un segundo daemon no barre los temporales del que sí está trabajando.
sweepFinanceTmp()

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
registerDeckRoutes()
registerTtsRoutes()
registerCredentialsRoutes()
registerUsageRoutes()

// El puerto HTTP es el segundo cinturón: se liga ANTES de prender el scheduler
// y el canal de Telegram. Así un proceso que no pudo ligar el puerto (otra
// instancia) jamás dispara un cron ni conecta el bot (antes el orden era al
// revés: el scheduler prendía primero y un duplicado ya disparaba crons antes
// de chocar con EADDRINUSE — la causa del incidente de PRP 17).
const server = createServer()
server.on('error', (err: NodeJS.ErrnoException) => {
  if (err.code === 'EADDRINUSE') {
    log.error({ port: config.PORT }, `puerto ${config.PORT} ocupado — otra instancia ya corre. Saliendo sin arrancar el scheduler.`)
    releaseLock()
    process.exit(1)
  }
  throw err
})
server.listen(config.PORT, () => {
  // Solo aquí, con lock + puerto nuestros, prendemos los singletons.
  scheduler.start()
  void telegramChannel.start()
  startUsageWatch()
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
  stopUsageWatch()
  releaseLock()
  server.close(() => process.exit(0))
  // Salida dura si algo queda colgado (streams SSE abiertos, etc.)
  setTimeout(() => process.exit(0), 5_000).unref()
}
process.on('SIGTERM', () => shutdown('SIGTERM'))
process.on('SIGINT', () => shutdown('SIGINT'))
