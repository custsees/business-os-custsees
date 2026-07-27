import { NextRequest, NextResponse } from 'next/server'
import { createHash } from 'node:crypto'
import { createClient } from '@/lib/supabase/server'
import { createServiceClient } from '@/lib/supabase/service'
import { getUserRole } from '@/lib/auth-utils'
import { getModuleState } from '@/lib/modules'
import { forwardToDaemon } from '@/lib/daemon-proxy'
import { deriveStage, deriveFailedAfter } from '@/features/finances/lib/document-stage'
import type { FinanceDocument } from '@/features/finances/types/finances'

// /api/finanzas/documents — statement PDFs (family-finance epic, PRP 02).
//
//   POST → multipart upload into the PRIVATE finance-documents bucket
//   GET  → list rows (never markdown — see below) with a derived pipeline stage
//
// Auth mirrors /api/finanzas: owner/admin session, or the gateway bearer token
// so the daemon can upload on the owner's behalf.

export const BUCKET = 'finance-documents'
const MAX_BYTES = 15 * 1024 * 1024
const PDF_MAGIC = '%PDF-'

async function isAuthorized(request: Request): Promise<boolean> {
  const expected = process.env.OPENCLAW_GATEWAY_TOKEN
  const header = request.headers.get('authorization')
  if (expected && header?.replace('Bearer ', '') === expected) return true
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return false
  const role = await getUserRole(user.id)
  return role === 'owner' || role === 'admin'
}

async function moduleOff(): Promise<NextResponse | null> {
  const { enabled } = await getModuleState('finances')
  return enabled
    ? null
    : NextResponse.json({ error: 'The finances module is disabled for this installation' }, { status: 404 })
}

// In-process upload throttle. Each upload triggers a document-token-heavy
// model pass downstream, so an unbounded loop is a COST attack, not just a
// load one. Deliberately not the DB-backed login limiter: that one is a
// 7-day lockout for credential stuffing, a different problem entirely.
const UPLOAD_WINDOW_MS = 60_000
const UPLOAD_MAX_PER_WINDOW = 20
const uploadHits: number[] = []

function throttled(): boolean {
  const now = Date.now()
  while (uploadHits.length && now - uploadHits[0] > UPLOAD_WINDOW_MS) uploadHits.shift()
  if (uploadHits.length >= UPLOAD_MAX_PER_WINDOW) return true
  uploadHits.push(now)
  return false
}

// ─── Auto-start ──────────────────────────────────────────────────────────────
// Uploading a PDF should start processing in seconds, not whenever the sweep
// next wakes. No new daemon endpoint is needed: the daemon already exposes
// POST /schedule/:id/run, so the job's own prompt and agent are reused verbatim
// and there is exactly one definition of "process pending documents".
//
// Coalesced with a short trailing debounce so dropping five PDFs produces ONE
// run rather than five. (The daemon also refuses to start a job that's already
// running, so this is belt-and-braces — but doing it here avoids five pointless
// round trips.)
//
// Exported because the ingest CHAIN needs the same nudge: the skill processes
// one document per turn (a turn that loops over five statements exceeds its
// timeout and dies partway), so something has to fire the next one. Without it,
// seven statements drain at one per sweep — 36+ hours.
//
// Best-effort by construction: fired AFTER the row is committed, and
// forwardToDaemon never throws. A daemon that's down means the document waits
// for the sweep — exactly the old behavior — and the upload still succeeds.
const INGEST_JOB_ID = 'finance-ingest'
const TRIGGER_DEBOUNCE_MS = 3000

/**
 * The CHAIN is slower than the upload trigger on purpose, and it retries.
 *
 * The skill processes one document per turn (a turn that loops over five
 * statements exceeds its timeout and dies partway, orphaning rows). So closing
 * a document has to start the next one — but firing 3 seconds later doesn't
 * work: the turn that just closed it is still alive writing its report, the
 * daemon refuses to start a job already running, and the request is dropped
 * SILENTLY (`/schedule/:id/run` answers ok either way, so the caller can't
 * tell). Measured live: document closed at 12:47:20, nudge at 12:47:23,
 * dropped, and five statements sat untouched behind it.
 *
 * Hence: wait a minute, then re-check whether anything is still pending and
 * nudge again. Self-terminating — an empty queue stops the chain.
 *
 * Bounded by ELAPSED TIME, not by a nudge count. A fixed count of 30 (30
 * minutes) was sized for the 7-document batch this was built against, at
 * roughly one document every 4 minutes — and broke the first time a bigger
 * batch landed: 28 statements need ~2 hours, the chain gave up at 30 minutes
 * with 26 still queued, and nothing else was watching until the 6-hourly
 * sweep. The bound is now 6 hours — the sweep's own cadence — so the chain
 * always hands off to something that keeps checking, however large the batch,
 * rather than going quiet mid-batch.
 */
const CHAIN_DELAY_MS = 60_000
const CHAIN_MAX_DURATION_MS = 6 * 60 * 60 * 1000

let pendingTrigger: ReturnType<typeof setTimeout> | null = null
let chainTimer: ReturnType<typeof setTimeout> | null = null
let chainStartedAt: number | null = null

export function triggerIngest(): void {
  if (pendingTrigger) return
  pendingTrigger = setTimeout(() => {
    pendingTrigger = null
    void forwardToDaemon(`/schedule/${INGEST_JOB_ID}/run`, { method: 'POST' }).catch(() => {})
  }, TRIGGER_DEBOUNCE_MS)
  // Never keep the process alive just to nudge the daemon.
  pendingTrigger.unref?.()
}

/**
 * Called when a document reaches a terminal state. Starts the chain, or — if
 * one is already running — leaves its clock alone. Resetting the start time on
 * every terminal document would mean a chain processing steadily never hits
 * its bound at all, which defeats the point of having one: this is a
 * best-effort nudger with a real backstop (the sweep), not the only path to
 * a processed document.
 */
export function chainIngest(): void {
  if (chainStartedAt == null) chainStartedAt = Date.now()
  scheduleChainNudge()
}

function scheduleChainNudge(): void {
  if (chainTimer) return
  chainTimer = setTimeout(async () => {
    chainTimer = null
    if (chainStartedAt != null && Date.now() - chainStartedAt > CHAIN_MAX_DURATION_MS) {
      chainStartedAt = null
      return // handed off to the 6-hourly sweep
    }
    try {
      const service = createServiceClient()
      const { count } = await service
        .from('finance_documents')
        .select('*', { count: 'exact', head: true })
        .eq('status', 'uploaded')
      if ((count ?? 0) === 0) {
        chainStartedAt = null
        return // queue drained: stop chaining
      }
      await forwardToDaemon(`/schedule/${INGEST_JOB_ID}/run`, { method: 'POST' })
    } catch {
      // Best-effort: the 6-hourly sweep is the backstop.
    }
    scheduleChainNudge()
  }, CHAIN_DELAY_MS)
  chainTimer.unref?.()
}

/** Row → API shape: derived stage, imported count, and NO markdown body. */
export function toDocumentPayload(
  row: Record<string, unknown>,
  importedCount: number,
  accountName?: string,
  includeMarkdown = false,
): FinanceDocument {
  const extracted = (row.extracted as Record<string, unknown> | null) ?? null
  const inputs = {
    status: row.status as FinanceDocument['status'],
    hasMarkdown: typeof row.markdown === 'string' && (row.markdown as string).length > 0,
    hasPeriod: !!row.period_start && !!row.period_end && row.closing_balance != null && !!row.currency,
    hasImportResult: !!extracted && 'import_result' in extracted,
  }
  return {
    id: row.id as string,
    account_id: (row.account_id as string | null) ?? null,
    account_name: accountName,
    doc_type: row.doc_type as FinanceDocument['doc_type'],
    storage_path: row.storage_path as string,
    file_name: row.file_name as string,
    file_hash: row.file_hash as string,
    account_last4: (row.account_last4 as string | null) ?? null,
    period_start: (row.period_start as string | null) ?? null,
    period_end: (row.period_end as string | null) ?? null,
    opening_balance: (row.opening_balance as number | null) ?? null,
    closing_balance: (row.closing_balance as number | null) ?? null,
    currency: (row.currency as FinanceDocument['currency']) ?? null,
    extracted,
    status: inputs.status,
    error: (row.error as string | null) ?? null,
    uploaded_by: row.uploaded_by as string,
    created_at: row.created_at as string,
    updated_at: row.updated_at as string,
    markdown_generated_at: (row.markdown_generated_at as string | null) ?? null,
    stage: deriveStage(inputs),
    failed_after: deriveFailedAfter(inputs),
    imported_count: importedCount,
    has_markdown: inputs.hasMarkdown,
    ...(includeMarkdown ? { markdown: (row.markdown as string | null) ?? null } : {}),
  }
}

// ─── GET (list) ──────────────────────────────────────────────────────────────

export async function GET(request: NextRequest) {
  if (!(await isAuthorized(request))) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const off = await moduleOff()
  if (off) return off

  const { searchParams } = new URL(request.url)
  const status = searchParams.get('status')
  const q = searchParams.get('q')?.trim()

  const service = createServiceClient()

  // NEVER select markdown here. A year of statements is megabytes of text, and
  // a list endpoint that quietly returns all of it is the kind of thing that
  // works fine with three documents in dev and melts later.
  const columns =
    'id, account_id, doc_type, storage_path, file_name, file_hash, account_last4, period_start, period_end, ' +
    'opening_balance, closing_balance, currency, extracted, status, error, uploaded_by, created_at, updated_at, ' +
    'markdown_generated_at'

  let query = service.from('finance_documents').select(columns).order('created_at', { ascending: false })
  if (status) query = query.eq('status', status)
  // Full-text search over the stored statement text — this is what makes
  // "which statement had that fee?" answerable without opening a PDF.
  if (q) query = query.textSearch('fts', q, { type: 'plain', config: 'spanish' })

  const { data, error } = await query
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  const rows = (data ?? []) as unknown as Record<string, unknown>[]
  // `markdown` is excluded above, so has_markdown is derived from the
  // timestamp instead of the (absent) body.
  const [{ data: accounts }, { data: counts }] = await Promise.all([
    service.from('finance_accounts').select('id, name'),
    service.from('finance_movements').select('source_document_id').not('source_document_id', 'is', null),
  ])
  const nameById = new Map((accounts ?? []).map((a) => [a.id as string, a.name as string]))
  const countByDoc = new Map<string, number>()
  for (const m of counts ?? []) {
    const id = m.source_document_id as string
    countByDoc.set(id, (countByDoc.get(id) ?? 0) + 1)
  }

  const documents = rows.map((row) => {
    const payload = toDocumentPayload(
      { ...row, markdown: row.markdown_generated_at ? 'x' : null }, // presence only
      countByDoc.get(row.id as string) ?? 0,
      row.account_id ? nameById.get(row.account_id as string) : undefined,
    )
    return payload
  })

  return NextResponse.json({ documents })
}

// ─── POST (upload) ───────────────────────────────────────────────────────────

export async function POST(request: NextRequest) {
  if (!(await isAuthorized(request))) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const off = await moduleOff()
  if (off) return off

  if (throttled()) {
    return NextResponse.json(
      { error: 'Too many uploads in a short window. Wait a minute and try again.' },
      { status: 429 },
    )
  }

  const form = await request.formData().catch(() => null)
  const file = form?.get('file')
  if (!(file instanceof File)) {
    return NextResponse.json({ error: 'No file provided (expected multipart field "file")' }, { status: 400 })
  }
  if (file.size > MAX_BYTES) {
    return NextResponse.json({ error: `File too large (max ${MAX_BYTES / 1024 / 1024} MB)` }, { status: 400 })
  }

  const buffer = Buffer.from(await file.arrayBuffer())
  // Magic bytes, not the declared MIME type: a browser will happily label
  // anything application/pdf, and this file is about to be handed to a model.
  if (buffer.subarray(0, 5).toString('latin1') !== PDF_MAGIC) {
    return NextResponse.json({ error: 'Only PDF statements are accepted (file is not a PDF)' }, { status: 400 })
  }

  const fileHash = createHash('sha256').update(buffer).digest('hex')
  const service = createServiceClient()

  const { data: existing } = await service
    .from('finance_documents')
    .select('id, file_name, status')
    .eq('file_hash', fileHash)
    .maybeSingle()
  if (existing) {
    return NextResponse.json(
      { error: 'This statement was already uploaded', existing_id: existing.id, existing_file_name: existing.file_name },
      { status: 409 },
    )
  }

  const year = new Date().getUTCFullYear()
  const storagePath = `${year}/${crypto.randomUUID()}.pdf`

  const { error: uploadError } = await service.storage
    .from(BUCKET)
    .upload(storagePath, buffer, { contentType: 'application/pdf', upsert: false })
  if (uploadError) {
    return NextResponse.json({ error: `Upload failed: ${uploadError.message}` }, { status: 500 })
  }

  const uploadedBy = (form?.get('uploaded_by') as string | null) ?? 'user'
  const { data: row, error: insertError } = await service
    .from('finance_documents')
    .insert({
      storage_path: storagePath,
      file_name: file.name || 'statement.pdf',
      file_hash: fileHash,
      uploaded_by: ['user', 'agent', 'chat'].includes(uploadedBy) ? uploadedBy : 'user',
      status: 'uploaded',
    })
    .select()
    .single()

  if (insertError) {
    // Don't leave the object orphaned in the bucket if the row failed.
    await service.storage.from(BUCKET).remove([storagePath])
    return NextResponse.json({ error: insertError.message }, { status: 500 })
  }

  triggerIngest()

  return NextResponse.json({ ok: true, document: toDocumentPayload(row, 0) }, { status: 201 })
}
