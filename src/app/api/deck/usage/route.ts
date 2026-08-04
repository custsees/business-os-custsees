import { NextRequest, NextResponse } from 'next/server'
import { requireDeckUser } from '@/lib/deck-auth'
import { createServiceClient } from '@/lib/supabase/service'
import type { DeckUsage, DeckUsageLimits, DeckUsageModelBreakdown, DeckUsageSourceBreakdown, DeckUsageJobBreakdown } from '@/features/deck/types'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const CLAUDECLAW_URL = process.env.CLAUDECLAW_URL ?? 'http://localhost:3099'
const CLAUDECLAW_TOKEN = process.env.OPENCLAW_GATEWAY_TOKEN ?? ''
const DEFAULT_DAYS = 7
const MAX_DAYS = 90
// PostgREST trunca a su propio max-rows (típicamente 1000) SIN avisar, sin
// importar el .limit() que se pida — verificado contra la instalación real:
// una ventana de 7 días con el spam de fallos de finance-ingest tenía 1073
// filas, y una sola consulta con .limit(10_000) devolvía solo 1000. Sin
// paginar, el total sería un número preciso pero SILENCIOSAMENTE incompleto
// — exactamente lo que este PRP existe para evitar. PAGE_SIZE alineado con
// ese límite; HARD_CAP es la salida de emergencia si algo se descontrolara.
const PAGE_SIZE = 1000
const HARD_CAP_ROWS = 50_000

interface StoredUsage {
  costUsd?: number
  inputTokens?: number
  outputTokens?: number
  cacheReadTokens?: number
  cacheCreationTokens?: number
  model?: string
}

interface ConversationRow {
  run_id: string
  prompt: string | null
  source: string
  status: string
  usage: StoredUsage | null
}

async function fetchAllConversations(
  supabase: ReturnType<typeof createServiceClient>,
  fromIso: string,
): Promise<{ rows: ConversationRow[]; truncated: boolean }> {
  const rows: ConversationRow[] = []
  let offset = 0
  for (;;) {
    const { data, error } = await supabase
      .from('conversations')
      .select('run_id, prompt, source, status, usage')
      .gte('started_at', fromIso)
      .order('started_at', { ascending: true })
      .range(offset, offset + PAGE_SIZE - 1)
    if (error || !data) break
    rows.push(...(data as ConversationRow[]))
    if (data.length < PAGE_SIZE) break
    offset += PAGE_SIZE
    if (rows.length >= HARD_CAP_ROWS) return { rows, truncated: true }
  }
  return { rows, truncated: false }
}

async function fetchLimits(): Promise<DeckUsageLimits | null> {
  if (!CLAUDECLAW_TOKEN) return null
  try {
    const res = await fetch(`${CLAUDECLAW_URL}/usage/limits`, {
      headers: { Authorization: `Bearer ${CLAUDECLAW_TOKEN}` },
      signal: AbortSignal.timeout(20_000),
    })
    if (!res.ok) return null
    return (await res.json()) as DeckUsageLimits
  } catch {
    return null
  }
}

/**
 * Fuente ÚNICA para totales/desglose: `conversations`. `chat_messages.metadata.usage`
 * existe también (alimenta el UsageBadge de un turno en el chat), pero es una
 * copia derivada del MISMO evento 'end' que ya escribe aquí (turn-registry.ts's
 * reportEnd, corregido en PRP 27 para que también incluya usage en turnos
 * business-os) — sumarlo aparte contaría cada turno de chat web DOS veces.
 * `conversations` es, por diseño de su propio schema, "history of agent/cron
 * runs" — el registro universal cron + business-os (web/Telegram/delegación).
 */
export async function GET(req: NextRequest) {
  const { error } = await requireDeckUser()
  if (error) return error

  const daysParam = Number(req.nextUrl.searchParams.get('days') ?? DEFAULT_DAYS)
  const days = Number.isFinite(daysParam) && daysParam > 0 ? Math.min(daysParam, MAX_DAYS) : DEFAULT_DAYS

  const now = new Date()
  const from = new Date(now.getTime() - days * 86_400_000)

  const supabase = createServiceClient()
  const [limits, { rows, truncated }] = await Promise.all([
    fetchLimits(),
    fetchAllConversations(supabase, from.toISOString()),
  ])

  let costUsdEquivalent = 0
  let totalInputTokens = 0
  let outputTokens = 0
  let runsWithUsage = 0
  let erroredRuns = 0

  const byModel = new Map<string, DeckUsageModelBreakdown>()
  const bySource = new Map<string, DeckUsageSourceBreakdown>()
  const byJob = new Map<string, DeckUsageJobBreakdown>()

  for (const row of rows) {
    if (row.status === 'error') erroredRuns++

    const u = row.usage
    const hasUsage = !!u && Object.keys(u).length > 0
    if (!hasUsage) continue
    runsWithUsage++

    const cost = u!.costUsd ?? 0
    const input = (u!.inputTokens ?? 0) + (u!.cacheReadTokens ?? 0) + (u!.cacheCreationTokens ?? 0)
    const output = u!.outputTokens ?? 0

    costUsdEquivalent += cost
    totalInputTokens += input
    outputTokens += output

    const model = u!.model ?? 'unknown'
    const modelEntry = byModel.get(model) ?? { model, runs: 0, costUsdEquivalent: 0, totalInputTokens: 0, outputTokens: 0 }
    modelEntry.runs++
    modelEntry.costUsdEquivalent += cost
    modelEntry.totalInputTokens += input
    modelEntry.outputTokens += output
    byModel.set(model, modelEntry)

    const sourceEntry = bySource.get(row.source) ?? { source: row.source, runs: 0, costUsdEquivalent: 0 }
    sourceEntry.runs++
    sourceEntry.costUsdEquivalent += cost
    bySource.set(row.source, sourceEntry)

    // El id del cron job vive en `prompt` para filas source='cron' (regla
    // dura de AGENT-SERVER.md: prompt === jobId, es la clave de unión con
    // /api/cron/runs). Para business-os, `prompt` es el mensaje del usuario
    // — no tiene sentido agrupar por eso, así que byJob se queda solo con cron.
    if (row.source === 'cron' && row.prompt) {
      const jobEntry = byJob.get(row.prompt) ?? { jobId: row.prompt, runs: 0, costUsdEquivalent: 0 }
      jobEntry.runs++
      jobEntry.costUsdEquivalent += cost
      byJob.set(row.prompt, jobEntry)
    }
  }

  const payload: DeckUsage = {
    limits,
    window: { from: from.toISOString(), to: now.toISOString(), days },
    totals: { costUsdEquivalent, totalInputTokens, outputTokens, runs: runsWithUsage },
    byModel: [...byModel.values()].sort((a, b) => b.costUsdEquivalent - a.costUsdEquivalent),
    bySource: [...bySource.values()].sort((a, b) => b.costUsdEquivalent - a.costUsdEquivalent),
    byJob: [...byJob.values()].sort((a, b) => b.costUsdEquivalent - a.costUsdEquivalent),
    coverage: { runsWithUsage, runsWithoutUsage: rows.length - runsWithUsage, erroredRuns, truncated },
  }
  return NextResponse.json(payload)
}
