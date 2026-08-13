import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { getUserRole } from '@/lib/auth-utils'
import { createServiceClient } from '@/lib/supabase/service'
import { forwardToDaemon } from '@/lib/daemon-proxy'
import { encryptConnectionSecret } from '@/lib/custom-actions/crypto'
import { DaptaConnectError, validateDaptaKey } from '@/lib/mcp-connections/providers/dapta/connect'
import { getDaptaSafeConnection, revokeDaptaConnection, upsertDaptaConnection } from '@/lib/mcp-connections/providers/dapta/repository'
import { checkDaptaAttemptLimit } from '@/lib/mcp-connections/providers/dapta/rate-limit'
import { DAPTA_API_KEY_HEADER, DAPTA_MCP_ENDPOINT } from '@/lib/mcp-connections/providers/dapta/constants'
import type { DaptaProviderMetadata } from '@/lib/mcp-connections/providers/dapta/types'

export const runtime = 'nodejs'

const MAX_KEY_LENGTH = 500
const bodySchema = z.object({ apiKey: z.string().trim().min(1).max(MAX_KEY_LENGTH) })

async function requireOwnerOrAdmin(): Promise<{ ok: true; userId: string } | { ok: false; response: NextResponse }> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { ok: false, response: NextResponse.json({ error: 'Forbidden' }, { status: 403 }) }
  const role = await getUserRole(user.id)
  if (role !== 'owner' && role !== 'admin') {
    return { ok: false, response: NextResponse.json({ error: 'Forbidden' }, { status: 403 }) }
  }
  return { ok: true, userId: user.id }
}

// GET /api/mcp/providers/dapta/connection — the Dapta card's own read model.
// Always answers (never gated on COMPOSIO_API_KEY — decision 3, this
// provider's card is independent of every other provider's configuration).
export async function GET() {
  const auth = await requireOwnerOrAdmin()
  if (!auth.ok) return auth.response

  const supabase = createServiceClient()
  const connection = await getDaptaSafeConnection(supabase)
  return NextResponse.json({ configured: true, connection })
}

// POST /api/mcp/providers/dapta/connection — first connect (or a fresh
// reconnect after a prior failure/revoke). Validates the key against the
// real Dapta workspace before persisting anything (PRP 02): a failed
// validation leaves the database untouched.
export async function POST(request: NextRequest) {
  const auth = await requireOwnerOrAdmin()
  if (!auth.ok) return auth.response

  const limit = checkDaptaAttemptLimit(auth.userId)
  if (!limit.allowed) {
    return NextResponse.json({ error: 'rate_limited', retryAfterMs: limit.retryAfterMs }, { status: 429 })
  }

  const parsed = bodySchema.safeParse(await request.json().catch(() => null))
  if (!parsed.success) {
    return NextResponse.json({ error: 'invalid_request' }, { status: 400 })
  }
  const { apiKey } = parsed.data

  try {
    const validation = await validateDaptaKey(apiKey)

    const key = process.env.CUSTOM_ACTIONS_ENCRYPTION_KEY
    const mcpUrlEnvelope = encryptConnectionSecret(DAPTA_MCP_ENDPOINT, key)
    const mcpHeadersEnvelope = encryptConnectionSecret(JSON.stringify({ [DAPTA_API_KEY_HEADER]: apiKey }), key)
    const providerMetadata: DaptaProviderMetadata = {
      serverVersion: validation.serverVersion,
      protocolVersion: validation.protocolVersion,
      lastValidatedAt: new Date().toISOString(),
    }

    const supabase = createServiceClient()
    await upsertDaptaConnection(supabase, { mcpUrlEnvelope, mcpHeadersEnvelope, providerMetadata })
    await forwardToDaemon('/agents/reload', { method: 'POST' }).catch(() => null)

    const connection = await getDaptaSafeConnection(supabase)
    return NextResponse.json({ ok: true, connection })
  } catch (err) {
    const code = err instanceof DaptaConnectError ? err.code : 'credential_unavailable'
    const status = code === 'invalid_key' ? 400 : 502
    return NextResponse.json({ error: code }, { status })
  }
}

// DELETE /api/mcp/providers/dapta/connection — "Remove from Business OS,"
// not revoke at Dapta (decision 15). Clears the local encrypted credential
// and every agent's grant in one RPC; the Dapta workspace key itself may
// remain active until the owner revokes it in Dapta directly.
export async function DELETE() {
  const auth = await requireOwnerOrAdmin()
  if (!auth.ok) return auth.response

  const supabase = createServiceClient()
  const result = await revokeDaptaConnection(supabase)
  if (result.notFound) {
    return NextResponse.json({ error: 'not_found' }, { status: 404 })
  }
  await forwardToDaemon('/agents/reload', { method: 'POST' }).catch(() => null)
  return NextResponse.json({ ok: true })
}
