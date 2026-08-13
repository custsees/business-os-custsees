import { redactRecognizedConnectionSecrets } from '@/lib/custom-actions/secrets'

/**
 * Provider webhook URLs are Connections, not chat content. This browser-safe
 * guard keeps recognized values out of optimistic messages and offline queues;
 * the app proxy applies the same redaction as defense in depth.
 */
export function redactChatConnectionSecret(value: string): string {
  return redactRecognizedConnectionSecrets(value)
}
