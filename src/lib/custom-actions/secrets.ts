const recognizedWebhookPattern = /https:\/\/(?:hooks\.slack\.com\/services\/[^\s/?#]+\/[^\s/?#]+\/[^\s/?#]+|(?:discord(?:app)?\.com)\/api\/webhooks\/[^\s/?#]+\/[^\s/?#]+|hooks\.zapier\.com\/hooks\/catch\/[^\s/?#]+\/[^\s/?#]+\/|hook\.(?:us\d+\.)?make\.com\/[^\s/?#]+)/gi

export function containsRecognizedConnectionSecret(value: string): boolean {
  recognizedWebhookPattern.lastIndex = 0
  return recognizedWebhookPattern.test(value)
}

export function redactRecognizedConnectionSecrets(value: string): string {
  recognizedWebhookPattern.lastIndex = 0
  return value.replace(recognizedWebhookPattern, '[WEBHOOK URL REDACTED]')
}

export function assertNoRecognizedConnectionSecret(value: string | null | undefined): void {
  if (value && containsRecognizedConnectionSecret(value)) throw new Error('recognized_connection_secret')
}

export function redactExactValues(value: string, secrets: readonly string[]): string {
  return secrets.filter(Boolean).reduce((result, secret) => result.split(secret).join('[REDACTED]'), value)
}
