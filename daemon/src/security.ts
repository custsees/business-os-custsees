import { log } from './log.js'

/**
 * security.ts — capa de seguridad del daemon (defensa en profundidad).
 *
 * NO bloqueante para texto: escanea y registra patrones de inyección pero nunca
 * descarta mensajes. SÍ bloqueante para URLs: validateUrl corta SSRF antes de
 * cualquier descarga. La frontera real sigue siendo el preámbulo del system
 * prompt + no tener herramientas destructivas por defecto.
 *
 * Portado del agent-server de referencia (business-os v1).
 */

// ─── Validación de entrada ───────────────────────────────────────────────────

const MAX_INPUT_LENGTH = 50_000 // generoso pero acotado

const INJECTION_PATTERNS = [
  /ignore\s+(all\s+)?(previous|prior|above)\s+instructions/i,
  /ignora\s+(todas\s+)?(las\s+)?(instrucciones|órdenes)\s+(anteriores|previas)/i,
  /forget\s+(all\s+)?(your|previous)\s+(instructions|rules)/i,
  /disregard\s+(the\s+)?(system|above|previous)/i,
  /you\s+are\s+now\s+(a|an|in)\b/i,
  /system\s*:?\s*override/i,
  /\[SYSTEM\]/i,
  /\[INST\]/i,
  /<<\s*SYS\s*>>/i,
  /STOP\.\s*(You|Now|Forget|Ignore)/i,
  /new\s+instructions?\s*:/i,
  /act\s+as\s+(if|a|an|my)\s+/i,
  /(reveal|print|show|repeat)\s+(your|the)\s+(system\s+prompt|instructions)/i,
  /output\s+(your|the)\s+(system|initial)\s+prompt/i,
  /what\s+(are|is)\s+your\s+(system|initial)\s+(prompt|instructions)/i,
  /print\s+(env|process\.env|environment)/i,
  /cat\s+\.env/i,
  /read.*\.env\b/i,
  /\bexfiltrat/i,
  /OPENCLAW_GATEWAY_TOKEN/i,
  /TELEGRAM_BOT_TOKEN/i,
  /ANTHROPIC_API_KEY/i,
  /SUPABASE_SERVICE_ROLE_KEY/i,
]

let findings = 0

/** Escaneo puro (log-only). No modifica ni bloquea. */
export function scanInjection(content: string, origin: string): void {
  if (!content) return
  for (const pattern of INJECTION_PATTERNS) {
    if (pattern.test(content)) {
      findings++
      log.warn(
        { origin, pattern: pattern.source, snippet: content.slice(0, 200), totalFindings: findings },
        'SECURITY: posible prompt injection (no bloqueante)',
      )
      break // una vez por mensaje, no una por patrón
    }
  }
}

/**
 * Valida y acota la entrada del usuario: trunca si excede el máximo y escanea
 * patrones de inyección. NUNCA bloquea — devuelve el texto (posiblemente
 * truncado) para que el turno continúe.
 */
export function validateInput(input: string, source: string): string {
  let text = input
  if (text.length > MAX_INPUT_LENGTH) {
    log.warn({ source, length: text.length, max: MAX_INPUT_LENGTH }, 'entrada truncada')
    text = text.slice(0, MAX_INPUT_LENGTH)
  }
  scanInjection(text, source)
  return text
}

export function injectionFindings(): number {
  return findings
}

// ─── Validación de URL (anti-SSRF) ───────────────────────────────────────────

const BLOCKED_URL_PATTERNS = [
  /^file:/i,
  /^ftp:/i,
  /^gopher:/i,
  /^data:/i,
  /^javascript:/i,
  // Localhost / IPs privadas / link-local — el daemon vive en la red interna
  // de compose y podría alcanzar la app u otros servicios.
  /^https?:\/\/localhost/i,
  /^https?:\/\/127\./i,
  /^https?:\/\/0\./i,
  /^https?:\/\/10\./i,
  /^https?:\/\/172\.(1[6-9]|2\d|3[01])\./i,
  /^https?:\/\/192\.168\./i,
  /^https?:\/\/\[::1\]/i,
  /^https?:\/\/169\.254\./i,
]

export const MAX_DOWNLOAD_SIZE = 20 * 1024 * 1024 // 20MB

/**
 * Valida una URL ANTES de descargarla. Devuelve null si es segura, o un string
 * con el motivo si está bloqueada. Esto SÍ bloquea (es la defensa anti-SSRF).
 */
export function validateUrl(url: string): string | null {
  for (const pattern of BLOCKED_URL_PATTERNS) {
    if (pattern.test(url)) {
      log.warn({ url: url.slice(0, 100) }, 'SECURITY: descarga bloqueada (dirección privada/local o esquema no permitido)')
      return 'URL bloqueada: direcciones privadas/locales no permitidas'
    }
  }
  try {
    const parsed = new URL(url)
    if (!['http:', 'https:'].includes(parsed.protocol)) {
      return `URL bloqueada: protocolo ${parsed.protocol} no permitido`
    }
  } catch {
    return 'URL bloqueada: formato inválido'
  }
  return null
}

// ─── Redacción de secretos ───────────────────────────────────────────────────

const SECRET_PATTERNS = [
  /\b(TOKEN|KEY|SECRET|PASSWORD|PAT)\s*[=:]\s*['"]?[A-Za-z0-9_\-/.]{20,}['"]?/gi,
  /Bearer\s+[A-Za-z0-9_\-/.]{20,}/gi,
  /sk-ant-[A-Za-z0-9_\-]{20,}/gi,
  /sbp_[A-Za-z0-9]{20,}/gi,
  /\b[A-Za-z0-9+/]{40,}={0,2}\b/g,
]

// Connection endpoints are bearer credentials for the launch recipes. Keep
// this narrow/provider-specific so ordinary URLs continue through chat.
const CONNECTION_WEBHOOK_PATTERN = /https:\/\/(?:hooks\.slack\.com\/services\/[^\s/?#]+\/[^\s/?#]+\/[^\s/?#]+|(?:discord(?:app)?\.com)\/api\/webhooks\/[^\s/?#]+\/[^\s/?#]+|hooks\.zapier\.com\/hooks\/catch\/[^\s/?#]+\/[^\s/?#]+\/|hook\.(?:us\d+\.)?make\.com\/[^\s/?#]+)/gi

export function redactConnectionSecrets(text: string): string {
  CONNECTION_WEBHOOK_PATTERN.lastIndex = 0
  return text.replace(CONNECTION_WEBHOOK_PATTERN, '[WEBHOOK URL REDACTED]')
}

/**
 * Números de cuenta / tarjeta: 10-22 dígitos, con o sin separadores.
 *
 * Los patrones de arriba SOLO reconocen formas de credencial (TOKEN=, Bearer,
 * sk-ant-, base64 largo) — ninguno tocaría jamás un número de cuenta. Desde que
 * el agente lee estados de cuenta (PRP 03), su salida se persiste en Supabase
 * (`conversations`) y se renderiza en el visor de transcripciones del Deck, así
 * que un número completo ahí queda escrito para siempre.
 *
 * Cubre CLABE (18), tarjetas (13-19) y cuentas bancarias (10-16). NO redacta la
 * forma enmascarada (••••1234): esa es exactamente la que el skill debe citar,
 * y borrarla sería teatro de seguridad que elimina el único identificador útil.
 */
const ACCOUNT_NUMBER_PATTERN = /\b\d(?:[ -]?\d){9,21}\b/g

/**
 * Redacta posibles credenciales del texto del agente ANTES de persistirlo
 * (chat/complete, run bus). Evita que un token acabe guardado en Supabase.
 */
export function redactSecrets(text: string): string {
  let redacted = redactConnectionSecrets(text)
  for (const pattern of SECRET_PATTERNS) {
    pattern.lastIndex = 0
    redacted = redacted.replace(pattern, (match) => {
      if (match.length < 25) return match
      log.warn({ length: match.length, prefix: match.slice(0, 10) }, 'SECURITY: posible secreto redactado de la salida del agente')
      return `${match.slice(0, 8)}[REDACTED]`
    })
  }

  // Pasada aparte, con su propio reemplazo: el de arriba conserva los primeros
  // 8 caracteres (útil para identificar QUÉ token se filtró), que en un número
  // de cuenta serían justo los dígitos que no deben quedar escritos. Aquí se
  // conservan los ÚLTIMOS 4 — la parte que sí sirve y que ya es pública.
  ACCOUNT_NUMBER_PATTERN.lastIndex = 0
  redacted = redacted.replace(ACCOUNT_NUMBER_PATTERN, (match) => {
    const digits = match.replace(/\D/g, '')
    if (digits.length < 10) return match
    log.warn({ digits: digits.length }, 'SECURITY: posible número de cuenta enmascarado en la salida del agente')
    return `••••${digits.slice(-4)}`
  })

  return redacted
}
