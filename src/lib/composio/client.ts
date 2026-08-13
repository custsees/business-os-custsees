import 'server-only'
import { Composio } from '@composio/core'

/**
 * Server-only Composio client. Absent key ⇒ absent feature (epic decision:
 * "The vendor dependency" containment rule 1) — callers check
 * `isComposioConfigured()` and degrade to an honest empty state rather than
 * letting a missing key surface as a stack trace.
 */

let cached: Composio | null | undefined

function unavailable(): Error {
  return new Error('composio_unavailable')
}

export function isComposioConfigured(): boolean {
  return Boolean(process.env.COMPOSIO_API_KEY)
}

/** Throws the same opaque error whether the key is missing or invalid — mirrors src/lib/custom-actions/crypto.ts's discipline. */
export function getComposioClient(): Composio {
  if (cached) return cached
  const apiKey = process.env.COMPOSIO_API_KEY
  if (!apiKey) throw unavailable()
  try {
    cached = new Composio({ apiKey })
    return cached
  } catch {
    throw unavailable()
  }
}
