import { lookup as dnsLookup } from 'node:dns/promises'
import { request as httpsRequest } from 'node:https'
import type { LookupAddress } from 'node:dns'
import { redactExactValues, redactRecognizedConnectionSecrets } from './secrets'
import { classifyIpAddress, isSafePublicUrl } from './network'

export { classifyIpAddress, isSafePublicUrl } from './network'

export const CUSTOM_ACTION_TIMEOUT_MS = 30_000
export const CUSTOM_ACTION_MAX_RESPONSE_BYTES = 64 * 1024
export const CUSTOM_ACTION_MAX_REDIRECTS = 3

export interface SafeFetchResult {
  status: number
  headers: Record<string, string>
  text: string
  redirected: number
}

export type ResolveHost = (hostname: string) => Promise<LookupAddress[]>
export type SafeRequest = (url: URL, addresses: LookupAddress[], body: string | undefined, options: { method: 'GET' | 'POST' | 'PUT' | 'PATCH'; timeoutMs: number; maxBytes: number }) => Promise<Omit<SafeFetchResult, 'redirected'>>


export function redactExternalText(value: string, endpointValues: readonly string[] = []): string {
  return redactRecognizedConnectionSecrets(redactExactValues(value, endpointValues))
}

export async function resolveSafePublicHost(hostname: string, resolve: ResolveHost = (name) => dnsLookup(name, { all: true, verbatim: true })): Promise<LookupAddress[]> {
  const answers = await resolve(hostname)
  if (answers.length === 0 || answers.some((answer) => classifyIpAddress(answer.address) !== 'public')) {
    throw new Error('unsafe_destination')
  }
  return answers
}

const requestOnce: SafeRequest = (url, addresses, body, options) => {
  const { method, timeoutMs, maxBytes } = options
  return new Promise((resolve, reject) => {
    let settled = false
    const finish = (fn: () => void) => {
      if (!settled) {
        settled = true
        fn()
      }
    }
    const request = httpsRequest(url, {
      method,
      headers: body === undefined ? undefined : { 'content-type': 'application/json', 'content-length': Buffer.byteLength(body) },
      lookup: (_hostname, _options, callback) => callback(null, addresses[0].address, addresses[0].family),
    }, (response) => {
      const chunks: Buffer[] = []
      let size = 0
      response.on('data', (chunk: Buffer | string) => {
        const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
        size += buffer.length
        if (size > maxBytes) {
          request.destroy(new Error('response_too_large'))
          return
        }
        chunks.push(buffer)
      })
      response.on('end', () => finish(() => resolve({
        status: response.statusCode ?? 0,
        headers: Object.fromEntries(Object.entries(response.headers).flatMap(([key, value]) => value === undefined ? [] : [[key, Array.isArray(value) ? value.join(', ') : String(value)]])),
        text: Buffer.concat(chunks).toString('utf8'),
      })))
    })
    request.once('timeout', () => request.destroy(new Error('action_timeout')))
    request.once('error', (error) => finish(() => reject(error)))
    request.setTimeout(timeoutMs)
    if (body !== undefined) request.write(body)
    request.end()
  })
}

/**
 * Executes a bounded HTTPS POST against a fixed public endpoint. Every redirect
 * is parsed and resolved again; the socket lookup is pinned to the reviewed DNS
 * answer instead of allowing a second lookup after validation.
 */
export async function safeOutboundFetch(endpoint: string, body: string | undefined, options: {
  resolveHost?: ResolveHost
  timeoutMs?: number
  maxBytes?: number
  maxRedirects?: number
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH'
  request?: SafeRequest
} = {}): Promise<SafeFetchResult> {
  const resolveHost = options.resolveHost ?? ((hostname: string) => dnsLookup(hostname, { all: true, verbatim: true }))
  const timeoutMs = options.timeoutMs ?? CUSTOM_ACTION_TIMEOUT_MS
  const maxBytes = options.maxBytes ?? CUSTOM_ACTION_MAX_RESPONSE_BYTES
  const maxRedirects = options.maxRedirects ?? CUSTOM_ACTION_MAX_REDIRECTS
  const method = options.method ?? 'POST'
  const request = options.request ?? requestOnce
  const started = Date.now()
  let current = new URL(endpoint)

  for (let redirected = 0; redirected <= maxRedirects; redirected += 1) {
    if (!isSafePublicUrl(current.toString())) throw new Error('unsafe_destination')
    const remaining = timeoutMs - (Date.now() - started)
    if (remaining <= 0) throw new Error('action_timeout')
    const addresses = await resolveSafePublicHost(current.hostname, resolveHost)
    const result = await request(current, addresses, body, { method, timeoutMs: remaining, maxBytes })
    const location = result.headers.location
    if (![301, 302, 303, 307, 308].includes(result.status) || !location) {
      return { ...result, text: redactExternalText(result.text, [endpoint]), redirected }
    }
    if (redirected === maxRedirects) throw new Error('too_many_redirects')
    current = new URL(location, current)
  }
  throw new Error('too_many_redirects')
}
