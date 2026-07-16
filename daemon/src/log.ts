import { pino } from 'pino'

// Lee LOG_LEVEL directamente del entorno (sin importar config) para que las
// utilidades que solo loggean no arrastren la validación estricta de config.
export const log = pino({
  level: process.env.LOG_LEVEL ?? 'info',
  ...(process.stdout.isTTY
    ? { transport: { target: 'pino-pretty', options: { translateTime: 'HH:MM:ss' } } }
    : {}),
})
