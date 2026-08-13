// No `server-only` marker — see client.ts's header for why.
import type { Transport } from '@modelcontextprotocol/sdk/shared/transport.js'
import { openDaptaClient, readProtocolVersion, type DaptaClientHandle } from './client'
import { DAPTA_EXPECTED_SERVER_NAME } from './constants'

/**
 * Normalized failure codes only — never an upstream error body reaches a
 * caller of this module (PRP 02 security requirement).
 */
export type DaptaConnectErrorCode = 'invalid_key' | 'dapta_unavailable' | 'protocol_mismatch'

export class DaptaConnectError extends Error {
  constructor(public readonly code: DaptaConnectErrorCode) {
    super(code)
  }
}

export interface DaptaValidationResult {
  serverVersion: string | null
  protocolVersion: string | null
}

const CALL_TIMEOUT_MS = 10_000

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('dapta_timeout')), ms)
    promise.then(
      (value) => { clearTimeout(timer); resolve(value) },
      (err) => { clearTimeout(timer); reject(err) },
    )
  })
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

/**
 * `initialize` + `tools/list` alone are NOT sufficient validation — Dapta's
 * live server currently answers both even for a missing/invalid key (epic
 * ground truth). A missing/invalid key returns HTTP 200 and MCP
 * `isError: false`, with the real failure embedded as JSON text content
 * (`{"error": "..."}`) — so this inspects the semantic tool result, not just
 * transport/protocol success.
 */
function callToolReportsError(result: unknown): boolean {
  if (!isRecord(result)) return false
  if (result.isError) return true
  const content = Array.isArray(result.content) ? result.content : []
  const firstText = content.find(
    (block): block is { type: 'text'; text: string } =>
      isRecord(block) && block.type === 'text' && typeof block.text === 'string',
  )
  if (!firstText) return false
  try {
    const parsed: unknown = JSON.parse(firstText.text)
    return isRecord(parsed) && 'error' in parsed && Boolean(parsed.error)
  } catch {
    // Not JSON — a genuine success payload is not guaranteed to parse as
    // JSON, so a parse failure here is not itself evidence of an error.
    return false
  }
}

async function connectOrThrow(apiKey: string, transportFactory?: (apiKey: string) => Transport): Promise<DaptaClientHandle> {
  try {
    return await withTimeout(openDaptaClient(apiKey, transportFactory), CALL_TIMEOUT_MS)
  } catch {
    throw new DaptaConnectError('dapta_unavailable')
  }
}

async function runValidationProbe(handle: DaptaClientHandle): Promise<DaptaValidationResult> {
  const version = handle.client.getServerVersion()
  if (!version || version.name !== DAPTA_EXPECTED_SERVER_NAME) {
    throw new DaptaConnectError('protocol_mismatch')
  }

  try {
    await withTimeout(handle.client.listTools(), CALL_TIMEOUT_MS)
  } catch {
    throw new DaptaConnectError('dapta_unavailable')
  }

  let probe: Awaited<ReturnType<typeof handle.client.callTool>>
  try {
    probe = await withTimeout(
      handle.client.callTool({ name: 'list_agents', arguments: { search_term: '', limit: 1 } }),
      CALL_TIMEOUT_MS,
    )
  } catch {
    throw new DaptaConnectError('dapta_unavailable')
  }

  // The probe's body is never retained beyond this check — success/failure
  // is the only fact this function needs (PRP 02 security requirement).
  if (callToolReportsError(probe)) {
    throw new DaptaConnectError('invalid_key')
  }

  return { serverVersion: version.version ?? null, protocolVersion: readProtocolVersion(handle.transport) }
}

/**
 * Runs the full validation sequence (initialize -> tools/list -> a cheap
 * workspace-scoped read) and always closes the transport, success or
 * failure. `transportFactory` is test-only — see client.ts's header.
 */
export async function validateDaptaKey(apiKey: string, transportFactory?: (apiKey: string) => Transport): Promise<DaptaValidationResult> {
  const handle = await connectOrThrow(apiKey, transportFactory)
  try {
    return await runValidationProbe(handle)
  } finally {
    await handle.close().catch(() => {})
  }
}
