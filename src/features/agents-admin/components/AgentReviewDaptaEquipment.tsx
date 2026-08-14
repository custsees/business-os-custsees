'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useTranslations } from 'next-intl'
import { AlertTriangle, CheckCircle2, Loader2, Sparkles } from 'lucide-react'
import type { AgentDetail, MutationOutcome } from '../hooks/useAgentFleet'
import { useDaptaConfiguration } from '@/features/mcp-connections/hooks/useDaptaConfiguration'
import type { SafeMcpConnection } from '@/features/mcp-connections/types'
import { daptaConfiguredPackIds } from '@/lib/mcp-connections/providers/dapta/packs'
import { getDaptaEquipmentForBlueprint } from '@/features/autonomy/data/equipment/dapta'
import { useToast } from '@/shared/components/toast'

interface AgentReviewDaptaEquipmentProps {
  agent: AgentDetail
  blueprintId: string
  onEquip: (agentId: string, definitionVersion: number, memberExposureAcknowledged: boolean) => Promise<MutationOutcome>
}

/**
 * dapta-mcp-integration PRP 06 — the hire/review screen's Dapta equipment
 * card. Renders nothing for a blueprint with no Dapta mapping. Deliberately
 * a separate component, not inlined into AgentReviewScreen.tsx, matching
 * that screen's own established precedent of keeping additions as new code
 * rather than growing an already-large working form (agent-blueprint-
 * hiring-flow PRP 02's own decision 3).
 *
 * Uses the configuration modal's own read model (GET .../dapta/tools, via
 * useDaptaConfiguration) rather than the lighter card-level
 * useDaptaConnection: only that response carries definitionVersion and the
 * real allowedTools list this screen needs to compute pack coverage and to
 * actually call equip.
 */
export function AgentReviewDaptaEquipment({ agent, blueprintId, onEquip }: AgentReviewDaptaEquipmentProps) {
  const t = useTranslations('settings.agents.review.equipment')
  const tPack = useTranslations('capabilities.mcp.dapta.packs')
  const toast = useToast()
  const { load } = useDaptaConfiguration()

  const requirement = getDaptaEquipmentForBlueprint(blueprintId)

  const [loading, setLoading] = useState(true)
  const [connection, setConnection] = useState<SafeMcpConnection | null>(null)
  const [notConnected, setNotConnected] = useState(false)
  const [memberAck, setMemberAck] = useState(false)
  const [equipping, setEquipping] = useState(false)

  useEffect(() => {
    if (!requirement) { setLoading(false); return }
    let mounted = true
    void (async () => {
      const result = await load()
      if (!mounted) return
      if (!result.ok) {
        setNotConnected(true)
      } else {
        setConnection(result.data.connection)
      }
      setLoading(false)
    })()
    return () => { mounted = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requirement?.blueprintId])

  if (!requirement) return null

  if (loading) {
    return (
      <section className="solid-card p-4 flex items-center gap-2 text-xs text-muted">
        <Loader2 className="size-3.5 animate-spin" /> {t('loading')}
      </section>
    )
  }

  const packIds = connection ? daptaConfiguredPackIds(connection.allowedTools) : []
  const missingPacks = requirement.requiredPackIds.filter((id) => !packIds.includes(id))
  const isReady = !notConnected && connection?.isActive === true && missingPacks.length === 0
  const alreadyEquipped = agent.mcpConnectionIds?.includes('dapta') ?? false
  const requiresMemberAck = agent.visibleToRoles.includes('member')

  const handleEquip = async () => {
    if (!connection) return
    setEquipping(true)
    const result = await onEquip(agent.id, connection.definitionVersion, memberAck)
    setEquipping(false)
    if (!result.ok) {
      toast.error(result.error)
      return
    }
    toast.success(t('toastEquipped'))
  }

  return (
    <section className="solid-card p-4 space-y-2.5">
      <div className="flex items-center gap-2">
        <Sparkles className="size-4 text-primary" />
        <h3 className="text-xs font-semibold uppercase tracking-wider text-muted/80">{t('title')}</h3>
      </div>

      {notConnected || !connection?.isActive ? (
        <>
          <p className="text-xs text-muted leading-relaxed">
            {t('requiredPacks', { packs: requirement.requiredPackIds.map((id) => tPack(`${id}.name` as 'guidance.name')).join(', ') })}
          </p>
          <Link
            href={
              notConnected
                ? '/capabilities?tab=mcp&provider=dapta'
                : `/capabilities?tab=mcp&provider=dapta&configure=dapta&agent=${encodeURIComponent(agent.id)}${missingPacks.map((id) => `&pack=${encodeURIComponent(id)}`).join('')}`
            }
            className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:text-primary-hover"
          >
            {notConnected ? t('connectCta') : t('configureCta')}
          </Link>
        </>
      ) : alreadyEquipped ? (
        <p className="flex items-center gap-1.5 text-xs text-emerald-500">
          <CheckCircle2 className="size-3.5" /> {t('alreadyEquipped')}
        </p>
      ) : (
        <>
          <p className="text-xs text-muted leading-relaxed">{t('readyHint')}</p>
          {requiresMemberAck && (
            <label className="flex items-start gap-2 text-[11px] text-foreground/80">
              <input type="checkbox" checked={memberAck} onChange={(e) => setMemberAck(e.target.checked)} className="mt-0.5" />
              <span>{t('memberExposureAcknowledgement')}</span>
            </label>
          )}
          <button
            type="button"
            onClick={handleEquip}
            disabled={equipping || (requiresMemberAck && !memberAck)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-primary text-primary-foreground hover:bg-primary/90 transition-colors disabled:opacity-50"
          >
            {equipping ? <Loader2 size={12} className="animate-spin" /> : <Sparkles size={12} />}
            {t('equipAction')}
          </button>
        </>
      )}

      {connection?.configurationReviewRequired && (
        <p className="flex items-center gap-1.5 text-[11px] text-amber-400/90">
          <AlertTriangle size={12} className="shrink-0" /> {t('reviewRequiredHint')}
        </p>
      )}
    </section>
  )
}
