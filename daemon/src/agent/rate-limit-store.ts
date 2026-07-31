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

export function recordRateLimitEvent(info: RateLimitInfo): RateLimitEventRecord {
  last = { info, receivedAt: new Date().toISOString() }
  return last
}

export function peekLastRateLimitEvent(): RateLimitEventRecord | null {
  return last
}

/** Solo para tests. */
export function __resetRateLimitStoreForTests(): void {
  last = null
}
