import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/server'
import { getUserRole } from '@/lib/auth-utils'
import { createServiceClient } from '@/lib/supabase/service'
import { forwardToDaemon } from '@/lib/daemon-proxy'
import { encryptConnectionSecret } from '@/lib/custom-actions/crypto'
import { DaptaConnectError, validateDaptaKey } from '@/lib/mcp-connections/providers/dapta/connect'
import { getDaptaSafeConnection, rotateDaptaCredential } from '@/lib/mcp-connections/providers/dapta/repository'
import { checkDaptaAttemptLimit } from '@/lib/mcp-connections/providers/dapta/rate-limit'
import { DAPTA_API_KEY_HEADER, DAPTA_MCP_ENDPOINT } from '@/lib/mcp-connections/providers/dapta/constants'
import type { DaptaProviderMetadata } from '@/lib/mcp-connections/providers/dapta/types'

export const runtime = 'nodejs'

const MAX_KEY_LENGTH = 500
const bodySchema = z.object({ apiKey: z.string().trim().min(1).max(MAX_KEY_LENGTH) })

// PUT /api/mcp/providers/dapta/connection/credential — rotation, test-before-
// swap (PRP 02): the new key is validated through the exact same three
// calls as a fresh connect BEFORE anything is written. If validation fails,
// the existing (still possibly working) credential is left completely
// untouched — there is no partial-rotation state.
export async function PUT(request: NextRequest) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  const role = await getUserRole(user.id)
  if (role !== 'owner' && role !== 'admin') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const limit = checkDaptaAttemptLimit(user.id)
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

    const service = createServiceClient()
    const result = await rotateDaptaCredential(service, { mcpUrlEnvelope, mcpHeadersEnvelope, providerMetadata })
    if (result.notFound) {
      return NextResponse.json({ error: 'not_found' }, { status: 404 })
    }
    await forwardToDaemon('/agents/reload', { method: 'POST' }).catch(() => null)

    const connection = await getDaptaSafeConnection(service)
    return NextResponse.json({ ok: true, connection })
  } catch (err) {
    const code = err instanceof DaptaConnectError ? err.code : 'credential_unavailable'
    const status = code === 'invalid_key' ? 400 : 502
    return NextResponse.json({ error: code }, { status })
  }
}
