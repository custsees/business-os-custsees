import { describe, expect, it } from 'vitest'
import { decryptConnectionSecret, encryptConnectionSecret, isEncryptionKeyReady } from './crypto'

const key = Buffer.alloc(32, 7).toString('base64')

describe('Connection encryption', () => {
  it('round-trips with independently random IVs', () => {
    const first = encryptConnectionSecret('https://hooks.example.test/a', key)
    const second = encryptConnectionSecret('https://hooks.example.test/a', key)
    expect(first.iv).not.toBe(second.iv)
    expect(decryptConnectionSecret(first, key)).toBe('https://hooks.example.test/a')
  })

  it('fails safely for missing, malformed, and tampered keys or envelopes', () => {
    expect(isEncryptionKeyReady(undefined)).toBe(false)
    expect(isEncryptionKeyReady('invalid')).toBe(false)
    const encrypted = encryptConnectionSecret('value', key)
    expect(() => decryptConnectionSecret({ ...encrypted, tag: 'bad' }, key)).toThrow('credential_unavailable')
    expect(() => encryptConnectionSecret('value', Buffer.alloc(16).toString('base64'))).toThrow('credential_unavailable')
  })
})
