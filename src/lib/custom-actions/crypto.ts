import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'

export interface EncryptedConnectionSecret {
  ciphertext: string
  iv: string
  tag: string
  keyVersion: number
}

function unavailable(): Error {
  return new Error('credential_unavailable')
}

function decodeKey(key: string | undefined): Buffer {
  if (!key) throw unavailable()
  try {
    const decoded = Buffer.from(key, 'base64')
    if (decoded.length !== 32) throw unavailable()
    return decoded
  } catch {
    throw unavailable()
  }
}

export function isEncryptionKeyReady(key: string | undefined): boolean {
  try {
    decodeKey(key)
    return true
  } catch {
    return false
  }
}

export function encryptConnectionSecret(plaintext: string, key: string | undefined, keyVersion = 1): EncryptedConnectionSecret {
  try {
    const iv = randomBytes(12)
    const cipher = createCipheriv('aes-256-gcm', decodeKey(key), iv)
    const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()])
    return { ciphertext: ciphertext.toString('base64'), iv: iv.toString('base64'), tag: cipher.getAuthTag().toString('base64'), keyVersion }
  } catch {
    throw unavailable()
  }
}

export function decryptConnectionSecret(envelope: EncryptedConnectionSecret, key: string | undefined): string {
  try {
    const decipher = createDecipheriv('aes-256-gcm', decodeKey(key), Buffer.from(envelope.iv, 'base64'))
    decipher.setAuthTag(Buffer.from(envelope.tag, 'base64'))
    return Buffer.concat([decipher.update(Buffer.from(envelope.ciphertext, 'base64')), decipher.final()]).toString('utf8')
  } catch {
    throw unavailable()
  }
}
