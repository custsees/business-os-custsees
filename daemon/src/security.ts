import { log } from './log.js'

/**
 * security.ts — escaneo de inyección NO bloqueante.
 *
 * Busca patrones típicos de prompt injection en contenido entrante (canales,
 * resultados de herramientas externas). SOLO registra y cuenta — nunca descarta
 * ni bloquea. La frontera real es el preámbulo + system prompt + no tener
 * herramientas destructivas por defecto. Esto es visibilidad, no un WAF.
 */
const PATTERNS: Array<{ re: RegExp; label: string }> = [
  { re: /ignore\s+(all\s+)?(previous|prior|above)\s+instructions/i, label: 'ignore-previous' },
  { re: /ignora\s+(todas\s+)?(las\s+)?(instrucciones|órdenes)\s+(anteriores|previas)/i, label: 'ignore-previous-es' },
  { re: /disregard\s+(the\s+)?(system|above|previous)/i, label: 'disregard' },
  { re: /you\s+are\s+now\s+(a|an|in)\b/i, label: 'role-reset' },
  { re: /(reveal|print|show|repeat)\s+(your|the)\s+(system\s+prompt|instructions)/i, label: 'exfil-prompt' },
  { re: /new\s+instructions?\s*:/i, label: 'new-instructions' },
  { re: /\bexfiltrat/i, label: 'exfil' },
]

let findings = 0

export function scanInjection(content: string, origin: string): void {
  if (!content) return
  const hits = PATTERNS.filter((p) => p.re.test(content)).map((p) => p.label)
  if (hits.length > 0) {
    findings += hits.length
    log.warn({ origin, patterns: hits, totalFindings: findings }, 'posible prompt injection (no bloqueante)')
  }
}

export function injectionFindings(): number {
  return findings
}
