import fs from 'node:fs'
import path from 'node:path'
import { z } from 'zod'
import { config } from '../config.js'
import { log } from '../log.js'
import { mcFetch } from '../mc/client.js'

const inputSchema = z.object({
  name: z.string().regex(/^[a-z][a-z0-9_]{0,39}$/),
  label: z.string().min(1).max(120),
  description: z.string().min(1).max(500),
  type: z.enum(['text', 'number', 'boolean']),
  required: z.boolean(),
}).strict()

const publicActionSchema = z.object({
  id: z.string().regex(/^[a-z][a-z0-9_]{0,59}$/),
  name: z.string().min(1).max(120),
  description: z.string().min(1).max(1000),
  provider: z.string().min(1).max(60),
  inputParams: z.array(inputSchema).max(20),
}).strict()

// Defense in depth for the daemon cache. The app is the authoritative write
// boundary, but a malformed upstream response must not turn a provider
// credential embedded in public metadata into a durable local cache entry.
const connectionWebhookPattern = /https:\/\/(?:hooks\.slack\.com\/services\/[^\s/?#]+\/[^\s/?#]+\/[^\s/?#]+|(?:discord(?:app)?\.com)\/api\/webhooks\/[^\s/?#]+\/[^\s/?#]+|hooks\.zapier\.com\/hooks\/catch\/[^\s/?#]+\/[^\s/?#]+\/|hook\.(?:us\d+\.)?make\.com\/[^\s/?#]+)/i

function containsConnectionWebhook(value: unknown): boolean {
  if (typeof value === 'string') return connectionWebhookPattern.test(value)
  if (Array.isArray(value)) return value.some(containsConnectionWebhook)
  if (value && typeof value === 'object') return Object.values(value).some(containsConnectionWebhook)
  return false
}

export type PublicCustomAction = z.infer<typeof publicActionSchema>

/** Strict public boundary: malformed or secret-bearing entries never reach cache/tools. */
export function parsePublicCustomAction(value: unknown): PublicCustomAction | null {
  if (containsConnectionWebhook(value)) return null
  const parsed = publicActionSchema.safeParse(value)
  return parsed.success ? parsed.data : null
}

export async function fetchRemoteCustomActions(): Promise<PublicCustomAction[] | null> {
  const res = await mcFetch<{ actions?: unknown[] }>('/api/openclaw/custom-actions-config', { method: 'GET' })
  if (!res.ok || !Array.isArray(res.body.actions)) return null
  const actions: PublicCustomAction[] = []
  for (const raw of res.body.actions) {
    const parsed = parsePublicCustomAction(raw)
    if (!parsed) {
      log.warn('connected Action remoto omitido por forma insegura')
      continue
    }
    actions.push(parsed)
  }
  return actions
}

export function readCachedCustomActions(): PublicCustomAction[] | null {
  try {
    const raw = JSON.parse(fs.readFileSync(config.CUSTOM_ACTIONS_PUBLIC_CACHE, 'utf8')) as { actions?: unknown[] }
    if (!Array.isArray(raw.actions)) return null
    const parsed = raw.actions.map(parsePublicCustomAction)
    return parsed.every((result): result is PublicCustomAction => result !== null) ? parsed : null
  } catch {
    return null
  }
}

/** Cache is deliberately a safe public catalog: `strict()` parsing prevents any secret/template field from ever being written. */
export function writeCachedCustomActions(actions: PublicCustomAction[]): void {
  try {
    fs.mkdirSync(path.dirname(config.CUSTOM_ACTIONS_PUBLIC_CACHE), { recursive: true })
    const tmp = `${config.CUSTOM_ACTIONS_PUBLIC_CACHE}.tmp`
    fs.writeFileSync(tmp, JSON.stringify({ actions, cachedAt: new Date().toISOString() }), 'utf8')
    fs.renameSync(tmp, config.CUSTOM_ACTIONS_PUBLIC_CACHE)
  } catch (error) {
    log.warn({ error }, 'no se pudo escribir la caché pública de Connected Actions')
  }
}
