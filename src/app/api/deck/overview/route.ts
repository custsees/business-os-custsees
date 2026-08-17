import { NextResponse } from 'next/server'
import { requireDeckUser } from '@/lib/deck-auth'
import { createServiceClient } from '@/lib/supabase/service'
import { buildActivitySeries, computeStreak, countBySource, dayKeyInTz } from '@/features/deck/lib/stats'
import type { DeckInventory, DeckOverview } from '@/features/deck/types'
import { listSafeActions } from '@/lib/custom-actions/repository'
import { mergeSafeActionsIntoDeck } from '@/features/deck/lib/overview-actions'
import { listSafeMcpConnectionsForDeck } from '@/lib/mcp-connections/deck-projection'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const CLAUDECLAW_URL = process.env.CLAUDECLAW_URL ?? 'http://localhost:3099'
const CLAUDECLAW_TOKEN = process.env.OPENCLAW_GATEWAY_TOKEN ?? ''
// La app no tiene su propia var de zona: se comparte la del daemon (misma
// instalación, mismo "día" para rachas y heatmaps).
const DECK_TZ = process.env.CRON_TZ ?? 'America/Mexico_City'
const ACTIVITY_DAYS = 90

async function fetchInventory(): Promise<DeckInventory | null> {
  if (!CLAUDECLAW_TOKEN) return null
  try {
    const res = await fetch(`${CLAUDECLAW_URL}/deck/inventory`, {
      headers: { Authorization: `Bearer ${CLAUDECLAW_TOKEN}` },
      signal: AbortSignal.timeout(15_000),
    })
    if (!res.ok) return null
    return (await res.json()) as DeckInventory
  } catch {
    return null
  }
}

// Demo mode (demo-mode epic, PRP 03) intentionally has NO branch in this
// route. The epic's central safety property is that demo data is
// constructed in the browser only, never on the server — `buildMockOverview()`
// moved to `useDeckOverview()` (client-side), and this route lost its old
// `?mock=1` branch for good. Do not reintroduce a demo-data branch here: it
// would put demo data one refactor away from a bearer-authenticated response
// an agent could receive, which is exactly what this rule exists to prevent.
export async function GET() {
  const access = await requireDeckUser()
  if (access.error) return access.error

  const supabase = createServiceClient()
  const sinceIso = new Date(Date.now() - ACTIVITY_DAYS * 86_400_000).toISOString()

  const [inventory, convsRes, tasksRes, safeActions] = await Promise.all([
    fetchInventory(),
    supabase
      .from('conversations')
      .select('created_at, source')
      .gte('created_at', sinceIso)
      .order('created_at', { ascending: false })
      .limit(5000),
    supabase
      .from('tasks')
      .select('completed_at')
      .not('completed_at', 'is', null)
      .gte('completed_at', sinceIso)
      .limit(5000),
    listSafeActions(supabase).catch(() => []),
  ])

  // The app owns Action lifecycle/provenance. Keep that read-only projection
  // available even while the daemon is down; daemon-only observations simply
  // become empty instead of hiding a revoked or recoverable Action.
  const inventoryWithActions = mergeSafeActionsIntoDeck(inventory, safeActions)

  // MCP connections/tools (dapta-mcp-integration PRP 06) — same "app owns
  // this projection, and it must survive a daemon outage" posture as Actions
  // above. usedBySkills is computed from whatever skills the daemon actually
  // returned (empty, not thrown, on a daemon outage).
  const mcpConnections = await listSafeMcpConnectionsForDeck(supabase, { skills: inventory?.skills ?? [] }).catch(() => [])
  const inventoryWithMcp = inventoryWithActions
    ? { ...inventoryWithActions, mcpConnections }
    : mcpConnections.length > 0
      ? { scannedAt: new Date().toISOString(), transcriptsAvailable: false, skills: [], agents: [], crons: [], sessions: [], toolUsage: [], customActions: [], mcpConnections }
      : null

  const conversations = (convsRes.data ?? []).map((r) => ({
    createdAt: r.created_at as string,
    source: (r.source as string) ?? 'business-os',
  }))
  const tasksCompleted = (tasksRes.data ?? [])
    .map((r) => r.completed_at as string | null)
    .filter((v): v is string => v !== null)

  const todayKey = dayKeyInTz(new Date().toISOString(), DECK_TZ) ?? new Date().toISOString().slice(0, 10)
  const activity = buildActivitySeries({ conversations, tasksCompleted }, todayKey, ACTIVITY_DAYS, DECK_TZ)

  const payload: DeckOverview = {
    generatedAt: new Date().toISOString(),
    // Unchanged from before PRP 06: "daemon offline" reflects the daemon
    // fetch itself, not whether the app-owned mcpConnections projection
    // found anything — a real Dapta connection with zero daemon reachability
    // still surfaces via inventoryWithMcp above, same as Actions already did.
    daemonOffline: inventoryWithActions === null,
    inventory: inventoryWithMcp,
    activity,
    streak: computeStreak(activity, todayKey),
    sourceUsage: countBySource(conversations),
  }
  return NextResponse.json(payload)
}
