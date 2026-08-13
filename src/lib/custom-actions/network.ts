import { isIP } from 'node:net'

export type AddressSafety = 'public' | 'private' | 'loopback' | 'link_local' | 'metadata' | 'invalid'

function classifyIpv4(value: string): AddressSafety {
  const parts = value.split('.').map(Number)
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) return 'invalid'
  const [first, second] = parts
  if (first === 127) return 'loopback'
  if (first === 169 && second === 254 && parts[2] === 169 && parts[3] === 254) return 'metadata'
  if (first === 169 && second === 254) return 'link_local'
  if (first === 10 || first === 0 || first === 100 && second >= 64 && second <= 127 || first === 172 && second >= 16 && second <= 31 || first === 192 && second === 168) return 'private'
  if (first >= 224 || first === 192 && second === 0 || first === 198 && (second === 18 || second === 19)) return 'private'
  return 'public'
}

export function classifyIpAddress(value: string): AddressSafety {
  const family = isIP(value)
  if (family === 4) return classifyIpv4(value)
  if (family !== 6) return 'invalid'
  const normalized = value.toLowerCase()
  if (normalized === '::1') return 'loopback'
  if (normalized.startsWith('fe80:')) return 'link_local'
  if (normalized.startsWith('fc') || normalized.startsWith('fd')) return 'private'
  const mapped = normalized.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/)
  if (mapped) return classifyIpv4(mapped[1])
  return 'public'
}

export function isSafePublicUrl(value: string): boolean {
  try {
    const url = new URL(value)
    if (url.protocol !== 'https:' || url.username || url.password || !url.hostname) return false
    const family = isIP(url.hostname)
    return family === 0 || classifyIpAddress(url.hostname) === 'public'
  } catch {
    return false
  }
}
