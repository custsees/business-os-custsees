// Último rate_limit_info conocido del SDK (PRP 27) — un solo store de PROCESO,
// no por turno: el cupo es de la cuenta/instalación completa, no de una
// conversación, así que su verdad sobrevive al turno que lo reportó.
//
// Deliberadamente en memoria, no persistido: es un dato de "ahora mismo" cuyo
// dueño real es el servidor de Anthropic. Un daemon recién arrancado
// simplemente no sabe todavía — eso es honesto, no un bug.

export interface RateLimitInfo {
  status: 'allowed' | 'allowed_warning' | 'rejected'
  rateLimitType?: string
  utilization?: number
  resetsAt?: number
}

export interface RateLimitEventRecord {
  info: RateLimitInfo
  receivedAt: string
}

let last: RateLimitEventRecord | null = null
const subscribers = new Set<(record: RateLimitEventRecord) => void>()

export function recordRateLimitEvent(info: RateLimitInfo): RateLimitEventRecord {
  last = { info, receivedAt: new Date().toISOString() }
  for (const cb of subscribers) cb(last)
  return last
}

export function peekLastRateLimitEvent(): RateLimitEventRecord | null {
  return last
}

/**
 * Reacción inmediata (usage-watch.ts) a cada rate_limit_event, sin esperar su
 * chequeo periódico — se llama SINCRÓNICAMENTE dentro de recordRateLimitEvent,
 * así que un suscriptor lento no debe hacer trabajo pesado aquí directamente
 * (usage-watch.ts dispara el envío a Telegram con `void`, fire-and-forget).
 */
export function onRateLimitEvent(cb: (record: RateLimitEventRecord) => void): () => void {
  subscribers.add(cb)
  return () => subscribers.delete(cb)
}

/** Solo para tests. */
export function __resetRateLimitStoreForTests(): void {
  last = null
  subscribers.clear()
}
