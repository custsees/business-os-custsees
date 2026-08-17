'use client'

import { useState } from 'react'
import { useTranslations } from 'next-intl'
import { Loader2, Sparkles } from 'lucide-react'
import type { AgentDetail, MutationOutcome } from '../hooks/useAgentFleet'
import type { SafeAgentEquipment } from '@/lib/mcp-connections/types'
import { AgentEquipmentPicker } from './AgentEquipmentPicker'
import {
  applyBlueprintRecommendation,
  computeEquipmentSave,
  initialSelectionFromEquipment,
  type AgentEquipmentSelectionMap,
} from '../lib/agent-equipment-selection'
import { useToast } from '@/shared/components/toast'

interface AgentReviewEquipmentProps {
  agent: AgentDetail
  equipment: SafeAgentEquipment
  /** null for a hire draft with no blueprint, or a plain (non-hire) agent — the picker still works, it just has no recommendation to pre-fill. */
  blueprintId: string | null
  onSave: (agentId: string, save: ReturnType<typeof computeEquipmentSave>, memberExposureAcknowledged: boolean) => Promise<MutationOutcome>
}

/**
 * agent-mcp-equipment PRP 03 — the hire/review screen's equipment card,
 * replacing dapta-mcp-integration PRP 06's Dapta-only, connection-level
 * `AgentReviewDaptaEquipment`. Provider-neutral (decision 4) and tool-level
 * (decision 1): every active connection, individually selectable tools, not
 * just Dapta's packs. Decision 5's blueprint pre-fill is applied once at
 * mount, seeded from the loaded equipment — an explicit prior choice
 * (including an intentional "unchecked") always wins over the suggestion.
 */
export function AgentReviewEquipment({ agent, equipment, blueprintId, onSave }: AgentReviewEquipmentProps) {
  const t = useTranslations('settings.agents.equipment')
  const toast = useToast()

  const [selection, setSelection] = useState<AgentEquipmentSelectionMap>(() => {
    const base = initialSelectionFromEquipment(equipment.connections)
    const daptaWorkspaceTools = equipment.connections.find((c) => c.slug === 'dapta')?.workspaceTools
    return applyBlueprintRecommendation(base, blueprintId, daptaWorkspaceTools)
  })
  const [memberAck, setMemberAck] = useState(false)
  const [saving, setSaving] = useState(false)

  const requiresMemberAck = agent.visibleToRoles.includes('member')
  const save = computeEquipmentSave(selection, equipment.connections)
  const hasChanges = save.connections.length > 0 || save.revoke.length > 0

  const handleSave = async () => {
    setSaving(true)
    const result = await onSave(agent.id, save, memberAck)
    setSaving(false)
    if (!result.ok) {
      toast.error(result.error)
      return
    }
    toast.success(t('toastSaved'))
  }

  return (
    <section className="solid-card p-4 space-y-2.5">
      <div className="flex items-center gap-2">
        <Sparkles className="size-4 text-primary" />
        <h3 className="text-xs font-semibold uppercase tracking-wider text-muted/80">{t('title')}</h3>
      </div>
      <p className="text-xs text-muted leading-relaxed">{t('hint')}</p>

      <AgentEquipmentPicker
        connections={equipment.connections}
        selection={selection}
        onChange={setSelection}
        blueprintId={blueprintId}
      />

      {requiresMemberAck && hasChanges && (
        <label className="flex items-start gap-2 text-[11px] text-foreground/80">
          <input type="checkbox" checked={memberAck} onChange={(e) => setMemberAck(e.target.checked)} className="mt-0.5" />
          <span>{t('memberExposureAcknowledgement')}</span>
        </label>
      )}

      <button
        type="button"
        onClick={handleSave}
        disabled={saving || !hasChanges || (requiresMemberAck && !memberAck)}
        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-primary text-primary-foreground hover:bg-primary/90 transition-colors disabled:opacity-50"
      >
        {saving ? <Loader2 size={12} className="animate-spin" /> : <Sparkles size={12} />}
        {t('saveAction')}
      </button>
    </section>
  )
}
