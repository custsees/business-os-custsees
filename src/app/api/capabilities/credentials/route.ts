import { NextResponse } from 'next/server'
import { requireDeckUser } from '@/lib/deck-auth'
import { isEncryptionKeyReady } from '@/lib/custom-actions/crypto'
import { isComposioConfigured } from '@/lib/composio/client'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * Capabilities' Credentials tab (PRP 25): READ ONLY status of every env var
 * that turns a feature on — never a value, never a prefix. `set` is the
 * only thing this route ever says about a credential.
 *
 * The app can check its own env directly; the daemon's env is a different
 * process (possibly a different machine, DEPLOY.md), so those entries go
 * through `GET /credentials/status` there. If the daemon doesn't answer,
 * `daemonReachable: false` — the UI must say "couldn't ask", never paint
 * those rows as missing. A daemon that's merely offline is not the same
 * fact as "nobody configured Telegram."
 */

interface CredentialStatus {
  key: string
  group: string
  required: boolean
  /** null only for daemon-sourced entries when the daemon didn't respond. */
  set: boolean | null
}

const CLAUDECLAW_URL = process.env.CLAUDECLAW_URL ?? 'http://localhost:3099'
const CLAUDECLAW_TOKEN = process.env.OPENCLAW_GATEWAY_TOKEN ?? ''

async function fetchDaemonStatus(): Promise<Record<string, boolean> | null> {
  if (!CLAUDECLAW_TOKEN) return null
  try {
    const res = await fetch(`${CLAUDECLAW_URL}/credentials/status`, {
      headers: { Authorization: `Bearer ${CLAUDECLAW_TOKEN}` },
      signal: AbortSignal.timeout(8_000),
    })
    if (!res.ok) return null
    return (await res.json()) as Record<string, boolean>
  } catch {
    return null
  }
}

const isSet = (name: string) => !!process.env[name]?.trim()

export async function GET() {
  const { error } = await requireDeckUser()
  if (error) return error

  const daemonStatus = await fetchDaemonStatus()
  const daemonReachable = daemonStatus !== null
  const fromDaemon = (key: string): boolean | null => (daemonStatus ? (daemonStatus[key] ?? false) : null)

  const credentials: CredentialStatus[] = [
    // Núcleo
    { key: 'NEXT_PUBLIC_SUPABASE_URL', group: 'core', required: true, set: isSet('NEXT_PUBLIC_SUPABASE_URL') },
    { key: 'NEXT_PUBLIC_SUPABASE_ANON_KEY', group: 'core', required: true, set: isSet('NEXT_PUBLIC_SUPABASE_ANON_KEY') },
    { key: 'SUPABASE_SERVICE_ROLE_KEY', group: 'core', required: true, set: isSet('SUPABASE_SERVICE_ROLE_KEY') },
    { key: 'OWNER_EMAIL', group: 'core', required: true, set: isSet('OWNER_EMAIL') },
    // Agente
    { key: 'CLAUDECLAW_URL', group: 'agent', required: true, set: isSet('CLAUDECLAW_URL') },
    { key: 'OPENCLAW_GATEWAY_TOKEN', group: 'agent', required: true, set: isSet('OPENCLAW_GATEWAY_TOKEN') },
    // App-owned, presence/validity only. Its value, length, prefix, and any
    // derived material are never returned to a browser.
    { key: 'CUSTOM_ACTIONS_ENCRYPTION_KEY', group: 'connections', required: false, set: isEncryptionKeyReady(process.env.CUSTOM_ACTIONS_ENCRYPTION_KEY) },
    // Composio bridge for Capabilities -> MCP (mcp-app-connections epic).
    // Absent ⇒ that tab's honest empty state, not an error — same posture
    // as CUSTOM_ACTIONS_ENCRYPTION_KEY above.
    { key: 'COMPOSIO_API_KEY', group: 'connections', required: false, set: isComposioConfigured() },
    { key: 'ANTHROPIC_API_KEY', group: 'agent', required: true, set: fromDaemon('ANTHROPIC_API_KEY') },
    // Notificaciones
    { key: 'NEXT_PUBLIC_VAPID_PUBLIC_KEY', group: 'notifications', required: true, set: isSet('NEXT_PUBLIC_VAPID_PUBLIC_KEY') },
    { key: 'VAPID_PRIVATE_KEY', group: 'notifications', required: true, set: isSet('VAPID_PRIVATE_KEY') },
    { key: 'VAPID_EMAIL', group: 'notifications', required: false, set: isSet('VAPID_EMAIL') },
    // Calendario
    { key: 'GOOGLE_OAUTH_CLIENT_ID', group: 'calendar', required: true, set: isSet('GOOGLE_OAUTH_CLIENT_ID') },
    { key: 'GOOGLE_OAUTH_CLIENT_SECRET', group: 'calendar', required: true, set: isSet('GOOGLE_OAUTH_CLIENT_SECRET') },
    // Telegram (vive solo en el daemon)
    { key: 'TELEGRAM_BOT_TOKEN', group: 'telegram', required: true, set: fromDaemon('TELEGRAM_BOT_TOKEN') },
    { key: 'TELEGRAM_ALLOWED_USER_IDS', group: 'telegram', required: true, set: fromDaemon('TELEGRAM_ALLOWED_USER_IDS') },
    // Voz (chat web — la voz de Telegram usa las mismas llaves del lado del daemon)
    { key: 'GROQ_API_KEY', group: 'voice', required: false, set: isSet('GROQ_API_KEY') },
    { key: 'ELEVENLABS_API_KEY', group: 'voice', required: false, set: isSet('ELEVENLABS_API_KEY') },
    // Cerebro
    { key: 'MEMORY_ROOT', group: 'brain', required: false, set: isSet('MEMORY_ROOT') },
  ]

  return NextResponse.json({ credentials, daemonReachable })
}
