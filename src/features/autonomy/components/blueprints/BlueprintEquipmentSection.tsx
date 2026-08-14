'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { AlertTriangle, CheckCircle2, Cable, Settings2, Sparkles, UserCheck2 } from 'lucide-react'
import type { DeckMcpConnectionInfo } from '@/features/deck/types'
import { useDaptaConnection } from '@/features/mcp-connections/hooks/useDaptaConnection'
import { getDaptaEquipmentForBlueprint } from '../../data/equipment/dapta'
import { evaluateDaptaEquipment, type DaptaEquipmentState } from '../../lib/blueprint-equipment'

const STATE_ICON: Record<DaptaEquipmentState, typeof CheckCircle2> = {
  not_connected: Cable,
  connected_needs_configure: Settings2,
  configured_not_granted: Sparkles,
  equipped: CheckCircle2,
  needs_policy_review: AlertTriangle,
}

const STATE_TONE: Record<DaptaEquipmentState, string> = {
  not_connected: 'text-muted border-border-subtle bg-card/40',
  connected_needs_configure: 'text-sky-400/90 border-sky-400/25 bg-sky-400/5',
  configured_not_granted: 'text-gold border-gold/25 bg-gold/5',
  equipped: 'text-emerald-500 border-emerald-500/25 bg-emerald-500/5',
  needs_policy_review: 'text-amber-400/90 border-amber-400/25 bg-amber-400/5',
}

interface BlueprintEquipmentSectionProps {
  blueprintId: string
  /** Cosmetic only — the equip/configuration APIs are the real gate (owner/admin). Hides the Connect/Configure CTA and internal ids for a member session, matching the PRP's "no key/tool internals for member sessions" rule. */
  canEdit: boolean
  /** id -> display name, sourced from the same /api/settings/agents fetch BlueprintsView already makes for owner/admin coverage — null for a member session (that endpoint 403s), in which case equipped agents render as a count only. */
  agentNames: Map<string, string> | null
  onNavigateAway: () => void
}

/**
 * Dapta equipment state for a mapped Blueprint (dapta-mcp-integration
 * PRP 06, widened at the "equipped" state to tool level by agent-mcp-
 * equipment PRP 06). Renders nothing for an unmapped blueprint — most of
 * the catalog has no Dapta use case, and an empty section would just be
 * noise.
 *
 * The pack-requirement mapping this section reads (getDaptaEquipmentForBlueprint)
 * stays Dapta-only — that data genuinely doesn't exist for any other
 * provider (decision 4's own note), so "provider-neutral" here means the
 * READ path (GET /api/autonomy/mcp-equipment, DeckMcpConnectionInfo) is
 * already generic across every connection, not that this section can
 * invent a Composio blueprint mapping that was never authored.
 *
 * Deliberately never touches BlueprintCoverageBadge or job/hiring status:
 * this is equipment readiness, not evidence a workflow runs autonomously
 * (the epic's own "honesty rules") — a per-agent tool count is still just
 * a fact about a grant, never fulfilment evidence.
 */
export function BlueprintEquipmentSection({ blueprintId, canEdit, agentNames, onNavigateAway }: BlueprintEquipmentSectionProps) {
  const t = useTranslations('autonomy.blueprints.drawer.equipment')
  const tPack = useTranslations('capabilities.mcp.dapta.packs')

  const requirement = getDaptaEquipmentForBlueprint(blueprintId)
  // Always called (rules of hooks) — for a member session this 403s and
  // settles to connection: null, error: true, which the fallback below
  // already treats as "no finer signal available."
  const { connection } = useDaptaConnection()

  const [mcpConnections, setMcpConnections] = useState<DeckMcpConnectionInfo[] | null>(null)
  useEffect(() => {
    if (!requirement) return
    let mounted = true
    fetch('/api/autonomy/mcp-equipment')
      .then((res) => (res.ok ? res.json() as Promise<{ connections: DeckMcpConnectionInfo[] }> : null))
      .then((data) => { if (mounted) setMcpConnections(data?.connections ?? []) })
      .catch(() => { if (mounted) setMcpConnections([]) })
    return () => { mounted = false }
  }, [requirement])

  if (!requirement) return null

  const fromInventory = mcpConnections?.find((c) => c.provider === 'dapta') ?? null
  const snapshot = connection || fromInventory
    ? {
        active: connection ? connection.isActive : Boolean(fromInventory),
        connectedNotConfigured: connection ? connection.state === 'connected' && !connection.isActive : undefined,
        reviewRequired: connection?.configurationReviewRequired,
        packIds: fromInventory?.packIds ?? [],
        directAgentIds: fromInventory?.directAgentIds ?? [],
      }
    : null

  const evaluation = evaluateDaptaEquipment(requirement, snapshot)
  const Icon = STATE_ICON[evaluation.state]
  const equippedNames = evaluation.equippedAgentIds.map((id) => agentNames?.get(id) ?? null)
  const canNameEquipped = agentNames !== null

  return (
    <section className="space-y-3 border-t border-border-subtle pt-4">
      <h3 className="font-serif text-sm font-semibold text-foreground uppercase tracking-wide">{t('title')}</h3>

      <div className={`flex items-start gap-2.5 rounded-lg border p-3 text-xs ${STATE_TONE[evaluation.state]}`}>
        <Icon className="size-4 shrink-0 mt-0.5" />
        <div className="space-y-1.5 min-w-0 flex-1">
          <p className="font-semibold">{t(`state.${evaluation.state}`)}</p>

          {(evaluation.state === 'not_connected' || evaluation.state === 'connected_needs_configure') && (
            <p className="text-[11px] opacity-90">
              {t('requiredPacks', {
                packs: requirement.requiredPackIds.map((id) => tPack(`${id}.name` as 'guidance.name')).join(', '),
              })}
            </p>
          )}

          {evaluation.state === 'configured_not_granted' && (
            <p className="text-[11px] opacity-90">{t('readyToEquipHint')}</p>
          )}

          {evaluation.state === 'equipped' && (
            <p className="text-[11px] opacity-90 flex items-center gap-1.5">
              <UserCheck2 className="size-3 shrink-0" />
              {canNameEquipped
                ? t('equippedByNames', {
                    // agent-mcp-equipment PRP 06 — tool-level, not just
                    // connection-level: each name carries its own effective
                    // tool count (PRP 05's effectiveToolCountByAgentId),
                    // never just "equipped: yes/no". Still never treated as
                    // fulfilment evidence — this label is a fact about a
                    // grant, exactly the same honesty rule this section has
                    // always held for the plain "equipped" state itself.
                    names: equippedNames.map((n, i) => {
                      const id = evaluation.equippedAgentIds[i]
                      const label = n ?? id
                      const count = fromInventory?.effectiveToolCountByAgentId[id]
                      return count === undefined ? label : t('agentWithToolCount', { name: label, count })
                    }).join(', '),
                  })
                : t('equippedByCount', { count: evaluation.equippedAgentIds.length })}
            </p>
          )}

          {evaluation.state === 'needs_policy_review' && (
            <p className="text-[11px] opacity-90">{t('needsPolicyReviewHint')}</p>
          )}

          {canEdit && (evaluation.state === 'not_connected' || evaluation.state === 'connected_needs_configure') && (
            <Link
              href={`/capabilities?tab=mcp&provider=dapta&return=${encodeURIComponent(`blueprint:${blueprintId}`)}`}
              onClick={onNavigateAway}
              className="inline-flex items-center gap-1 mt-1 font-mono text-[10px] font-medium text-gold hover:underline"
            >
              {t('connectOrConfigure')}
            </Link>
          )}
        </div>
      </div>
    </section>
  )
}
