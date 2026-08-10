import { describe, expect, it } from 'vitest'
import { classifyIpAddress, isSafePublicUrl, redactExternalText, resolveSafePublicHost, safeOutboundFetch } from './safe-fetch'

describe('safe outbound foundations', () => {
  it('rejects private, loopback, link-local, and URL-credential targets', () => {
    expect(classifyIpAddress('127.0.0.1')).toBe('loopback')
    expect(classifyIpAddress('10.0.0.1')).toBe('private')
    expect(classifyIpAddress('169.254.169.254')).toBe('metadata')
    expect(classifyIpAddress('::1')).toBe('loopback')
    expect(classifyIpAddress('fe80::1')).toBe('link_local')
    expect(classifyIpAddress('8.8.8.8')).toBe('public')
    expect(isSafePublicUrl('https://user:pass@example.com')).toBe(false)
    expect(isSafePublicUrl('http://example.com')).toBe(false)
    expect(isSafePublicUrl('https://example.com/path')).toBe(true)
  })

  it('redacts endpoint echoes and recognized credentials from untrusted text', () => {
    const endpoint = 'https://hooks.slack.com/services/T000/B000/secret-value'
    const result = redactExternalText(`failed ${endpoint}`, [endpoint])
    expect(result).not.toContain('secret-value')
    expect(result).toContain('[REDACTED]')
  })

  it('rejects mixed or private DNS answers before a request can be opened', async () => {
    await expect(resolveSafePublicHost('example.test', async () => [
      { address: '8.8.8.8', family: 4 },
      { address: '127.0.0.1', family: 4 },
    ])).rejects.toThrow('unsafe_destination')
    await expect(resolveSafePublicHost('example.test', async () => [{ address: '8.8.8.8', family: 4 }])).resolves.toEqual([{ address: '8.8.8.8', family: 4 }])
  })

  it('revalidates every redirect and enforces the total redirect/timeout limits', async () => {
    const requests: string[] = []
    const response = await safeOutboundFetch('https://first.example.test', undefined, {
      resolveHost: async () => [{ address: '8.8.8.8', family: 4 }],
      request: async (url) => {
        requests.push(url.hostname)
        return url.hostname === 'first.example.test'
          ? { status: 302, headers: { location: 'https://second.example.test' }, text: '' }
          : { status: 200, headers: {} as Record<string, string>, text: 'ok' }
      },
    })
    expect(response).toMatchObject({ status: 200, text: 'ok', redirected: 1 })
    expect(requests).toEqual(['first.example.test', 'second.example.test'])
    await expect(safeOutboundFetch('https://first.example.test', undefined, {
      timeoutMs: 0,
      resolveHost: async () => [{ address: '8.8.8.8', family: 4 }],
    })).rejects.toThrow('action_timeout')
    await expect(safeOutboundFetch('https://first.example.test', undefined, {
      resolveHost: async (hostname) => hostname === 'private.example.test' ? [{ address: '127.0.0.1', family: 4 }] : [{ address: '8.8.8.8', family: 4 }],
      request: async () => ({ status: 302, headers: { location: 'https://private.example.test' }, text: '' }),
    })).rejects.toThrow('unsafe_destination')
  })
})
