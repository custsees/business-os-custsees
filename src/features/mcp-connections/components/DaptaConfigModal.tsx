'use client'

import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { useTranslations } from 'next-intl'
import { AlertTriangle, ChevronDown, Loader2, Sparkles } from 'lucide-react'
import type { DaptaDiscoveredToolView, DaptaPackView, SafeMcpConnection, ToolPolicy } from '../types'
import { useDaptaConfiguration } from '../hooks/useDaptaConfiguration'
import { mergeInitialDaptaAgentSelection, mergeInitialDaptaToolSelection } from '../lib/deep-link-preselection'

interface FleetAgent {
  id: string
  name: string
  visibleToRoles: string[]
}

const SAVE_ERROR_I18N_KEY: Record<string, string> = {
  connection_not_ready: 'errorConnectionNotReady',
  connection_not_found: 'errorConnectionNotReady',
  definition_conflict: 'errorDefinitionConflict',
  unknown_tool: 'errorGeneric',
  restricted_tool: 'errorGeneric',
  write_ack_required: 'errorWriteAck',
  direct_effect_ack_required: 'errorDirectEffectAck',
  sensitive_read_ack_required: 'errorSensitiveReadAck',
  no_effective_grant: 'errorNoGrant',
  member_exposure_ack_required: 'errorMemberAck',
}

const POLICY_BADGE: Record<ToolPolicy, { key: string; tone: 'read' | 'sensitive' | 'preview' | 'approval' | 'unavailable' }> = {
  safe_read: { key: 'policyRead', tone: 'read' },
  sensitive_read: { key: 'policySensitive', tone: 'sensitive' },
  preview: { key: 'policyPreview', tone: 'preview' },
  commit: { key: 'policyApprovalRequired', tone: 'approval' },
  direct_effect: { key: 'policyApprovalRequired', tone: 'approval' },
  restricted: { key: 'policyUnavailable', tone: 'unavailable' },
}

const BADGE_TONE_CLASS: Record<string, string> = {
  read: 'text-muted border-border-subtle',
  sensitive: 'text-amber-400/90 border-amber-400/25',
  preview: 'text-sky-400/90 border-sky-400/25',
  approval: 'text-red-400/85 border-red-400/25',
  unavailable: 'text-muted/60 border-border-subtle',
}

function PolicyBadge({ policy, label }: { policy: ToolPolicy; label: string }) {
  const meta = POLICY_BADGE[policy]
  return (
    <span className={`inline-flex shrink-0 items-center rounded-full border px-1.5 py-0.5 text-[10px] font-medium ${BADGE_TONE_CLASS[meta.tone]}`}>
      {label}
    </span>
  )
}

/**
 * The Dapta capability-pack + tool-policy configuration modal
 * (dapta-mcp-integration PRP 03). Deliberately a separate component from
 * AppActionsModal rather than a literal merge into one "provider-aware"
 * modal: Dapta's UX (14 curated packs, 6-state policy badges, a 77-tool
 * Advanced disclosure) is structurally different enough from Composio's
 * flat read/write tool list that folding both into one component would risk
 * regressing Composio's own working, zero-test-coverage UI for no shared
 * benefit — this epic's own acceptance criteria explicitly forbid any
 * Composio regression. What IS reused: the agent-grant picker layout, the
 * optimistic-version save-error mapping pattern, and the acknowledgement-
 * gate structure AppActionsModal established.
 *
 * Portals into document.body — same `.titanium-panel` unlayered-CSS reason
 * as AppActionsModal/DaptaConnectModal.
 */
interface DaptaConfigModalProps {
  onClose: () => void
  onSaved: () => void
  /** From Capabilities' `?pack=<id>` deep-link params (dapta-mcp-integration PRP 06) — unioned into the initial tool selection as a suggestion only, never auto-saved. Unknown ids are silently ignored (no pack in `packs` matches them). */
  initialPackIds?: readonly string[]
  /** From `?agent=<id>` — unioned into the initial agent selection the same way. */
  initialAgentId?: string | null
}

export function DaptaConfigModal({ onClose, onSaved, initialPackIds, initialAgentId }: DaptaConfigModalProps) {
  const t = useTranslations('capabilities.mcp.dapta.configModal')
  const tPack = useTranslations('capabilities.mcp.dapta.packs')
  const { load, save } = useDaptaConfiguration()

  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)
  const [connection, setConnection] = useState<SafeMcpConnection | null>(null)
  const [tools, setTools] = useState<DaptaDiscoveredToolView[]>([])
  const [packs, setPacks] = useState<DaptaPackView[]>([])
  const [agents, setAgents] = useState<FleetAgent[]>([])
  const [selectedTools, setSelectedTools] = useState<string[]>([])
  const [selectedAgentIds, setSelectedAgentIds] = useState<string[]>([])
  const [writeAcknowledged, setWriteAcknowledged] = useState(false)
  const [directEffectAcknowledged, setDirectEffectAcknowledged] = useState(false)
  const [sensitiveReadAcknowledged, setSensitiveReadAcknowledged] = useState(false)
  const [memberExposureAcknowledged, setMemberExposureAcknowledged] = useState(false)
  const [advancedOpen, setAdvancedOpen] = useState(false)
  const [search, setSearch] = useState('')
  const [saving, setSaving] = useState(false)
  const [saveErrorKey, setSaveErrorKey] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    void (async () => {
      setLoading(true)
      setLoadError(false)
      const [loadResult, agentsRes] = await Promise.all([
        load(),
        fetch('/api/settings/agents').catch(() => null),
      ])
      if (cancelled) return
      if (!loadResult.ok) {
        setLoadError(true)
        setLoading(false)
        return
      }
      const agentsBody = agentsRes?.ok ? await agentsRes.json().catch(() => null) as { agents?: Array<{ id: string; name: string; isActive: boolean; visibleToRoles: string[] }> } | null : null

      setConnection(loadResult.data.connection)
      setTools(loadResult.data.tools)
      setPacks(loadResult.data.packs)
      setAgents((agentsBody?.agents ?? []).filter((agent) => agent.isActive).map((agent) => ({ id: agent.id, name: agent.name, visibleToRoles: agent.visibleToRoles })))

      const baseTools = loadResult.data.connection.allowedTools.length > 0 || loadResult.data.connection.isActive
        ? loadResult.data.connection.allowedTools
        : loadResult.data.defaultAllowedTools
      // Deep-link pack/agent suggestions (PRP 06): unioned into the
      // load-time selection, same "opening the modal never persists or
      // grants anything" rule as the base selection itself — nothing is
      // saved until the owner/admin explicitly clicks Save. Pure merge
      // logic lives in deep-link-preselection.ts, independently tested.
      setSelectedTools(mergeInitialDaptaToolSelection(baseTools, loadResult.data.packs, initialPackIds ?? []))
      setSelectedAgentIds(mergeInitialDaptaAgentSelection(loadResult.data.connection.agentIds, agentsBody?.agents ?? [], initialAgentId))
      setLoading(false)
    })()
    return () => { cancelled = true }
  }, [load])

  const toolsByName = useMemo(() => new Map(tools.map((tool) => [tool.name, tool])), [tools])
  const selectedSet = useMemo(() => new Set(selectedTools), [selectedTools])

  const filteredAdvancedTools = useMemo(() => {
    const needle = search.trim().toLowerCase()
    if (!needle) return tools
    return tools.filter((tool) => `${tool.name} ${tool.title}`.toLowerCase().includes(needle))
  }, [tools, search])

  function isPackOn(pack: DaptaPackView): boolean {
    return pack.tools.length > 0 && pack.tools.every((name) => selectedSet.has(name))
  }
  function togglePack(pack: DaptaPackView) {
    const on = isPackOn(pack)
    setSelectedTools((current) => {
      const next = new Set(current)
      for (const name of pack.tools) { if (on) next.delete(name); else next.add(name) }
      return Array.from(next)
    })
  }
  function toggleTool(name: string) {
    if (toolsByName.get(name)?.policy === 'restricted') return
    setSelectedTools((current) => current.includes(name) ? current.filter((item) => item !== name) : [...current, name])
  }
  function toggleAgent(id: string) {
    setSelectedAgentIds((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id])
  }

  const summaryCounts = useMemo(() => {
    const counts: Record<ToolPolicy, number> = { safe_read: 0, sensitive_read: 0, preview: 0, commit: 0, direct_effect: 0, restricted: 0 }
    for (const name of selectedTools) {
      const policy = toolsByName.get(name)?.policy
      if (policy) counts[policy] += 1
    }
    return counts
  }, [selectedTools, toolsByName])

  const anyWrite = summaryCounts.preview > 0 || summaryCounts.commit > 0
  const anyDirectEffect = summaryCounts.direct_effect > 0
  const anySensitiveRead = summaryCounts.sensitive_read > 0
  const approvalRequiredCount = summaryCounts.commit + summaryCounts.direct_effect

  const selectedAgents = useMemo(() => agents.filter((agent) => selectedAgentIds.includes(agent.id)), [agents, selectedAgentIds])
  const requiresMemberAck = selectedAgents.some((agent) => agent.visibleToRoles.includes('member'))

  const canSave = !loading && !saving && connection !== null && selectedAgentIds.length > 0
    && (!anyWrite || writeAcknowledged)
    && (!anyDirectEffect || directEffectAcknowledged)
    && (!anySensitiveRead || sensitiveReadAcknowledged)
    && (!requiresMemberAck || memberExposureAcknowledged)

  async function handleSave() {
    if (!connection || !canSave) return
    setSaving(true)
    setSaveErrorKey(null)
    const result = await save({
      allowedTools: selectedTools,
      agentIds: selectedAgentIds,
      definitionVersion: connection.definitionVersion,
      writeAcknowledged,
      directEffectAcknowledged,
      sensitiveReadAcknowledged,
      memberExposureAcknowledged,
    })
    setSaving(false)
    if (result.ok) {
      onSaved()
      return
    }
    setSaveErrorKey(SAVE_ERROR_I18N_KEY[result.error] ?? 'errorGeneric')
  }

  if (typeof document === 'undefined') return null

  return createPortal(
    <>
      <div className="fixed inset-0 z-50 bg-black/60" onClick={saving ? undefined : onClose} />
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 pointer-events-none">
        <div className="pointer-events-auto w-full max-w-2xl max-h-[88vh] overflow-y-auto titanium-panel rounded-2xl p-6 space-y-4" role="dialog" aria-modal="true" aria-label={t('title')}>
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-card-hover">
              <Sparkles size={18} className="text-primary" aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="text-sm font-semibold text-foreground/90">{t('title')}</h2>
              <p className="text-xs text-muted">{t('subtitle')}</p>
            </div>
          </div>

          {loading ? (
            <div className="flex items-center justify-center py-10 text-muted"><Loader2 size={18} className="animate-spin" /></div>
          ) : loadError || !connection ? (
            <p className="text-xs text-red-400/80 text-center py-6">{t('loadError')}</p>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-md border border-border-subtle bg-card/30 px-2.5 py-2 text-[11px] text-muted">
                <span>{t('usageSummary', { count: connection.usage.count, limit: connection.usage.limit })}</span>
                <span>
                  {connection.lastHealthCheckAt
                    ? t(connection.lastHealthOk === false ? 'lastHealthCheckFailed' : 'lastHealthCheckOk', { when: new Date(connection.lastHealthCheckAt).toLocaleString() })
                    : t('lastHealthCheckNever')}
                </span>
              </div>
              {connection.configurationReviewRequired && (
                <p className="flex items-center gap-1.5 rounded-md border border-amber-400/25 bg-amber-400/5 px-2.5 py-2 text-[11px] text-amber-400/90">
                  <AlertTriangle size={12} className="shrink-0" /> {t('reviewRequiredBanner')}
                </p>
              )}
              <div className="grid gap-2 sm:grid-cols-2">
                {packs.map((pack) => {
                  const on = isPackOn(pack)
                  return (
                    <label
                      key={pack.id}
                      className={`flex cursor-pointer items-start gap-2 rounded-md border p-2.5 text-[11px] transition-colors ${
                        on
                          ? pack.sensitive ? 'border-amber-400/30 bg-amber-400/5' : 'border-primary/30 bg-primary/5'
                          : 'border-border-subtle bg-card/30 hover:border-border-accent'
                      }`}
                    >
                      <input type="checkbox" checked={on} onChange={() => togglePack(pack)} className="mt-0.5" />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-1.5">
                          <span className="font-medium text-foreground/85">{tPack(`${pack.id}.name` as 'guidance.name')}</span>
                          <span className="text-muted">({pack.tools.length})</span>
                          {pack.sensitive && <span className="text-amber-400/80">{t('sensitivePackBadge')}</span>}
                        </span>
                        <span className="block text-muted">{tPack(`${pack.id}.description` as 'guidance.description')}</span>
                      </span>
                    </label>
                  )
                })}
              </div>
              <p className="text-[11px] text-muted">{t('guidanceAutoIncludedNote')}</p>

              <div className="border-t border-border-subtle pt-3">
                <button
                  type="button"
                  onClick={() => setAdvancedOpen((v) => !v)}
                  className="flex w-full items-center justify-between text-xs font-medium text-foreground/80"
                  aria-expanded={advancedOpen}
                >
                  {t('advancedTools')}
                  <ChevronDown size={14} className={`transition-transform ${advancedOpen ? 'rotate-180' : ''}`} aria-hidden="true" />
                </button>
                {advancedOpen && (
                  <div className="mt-2 space-y-2">
                    <input
                      type="search"
                      value={search}
                      onChange={(event) => setSearch(event.target.value)}
                      placeholder={t('searchTools')}
                      aria-label={t('searchTools')}
                      className="w-full rounded-md border border-border-subtle bg-card/80 px-2.5 py-1.5 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                    />
                    <div className="max-h-56 space-y-0.5 overflow-y-auto pr-1">
                      {filteredAdvancedTools.map((tool) => {
                        const meta = POLICY_BADGE[tool.policy]
                        const restricted = tool.policy === 'restricted'
                        return (
                          <label key={tool.name} className={`flex items-start gap-2 rounded py-1 text-[11px] ${restricted ? 'cursor-not-allowed opacity-50' : 'cursor-pointer text-foreground/85'}`}>
                            <input type="checkbox" checked={selectedSet.has(tool.name)} disabled={restricted} onChange={() => toggleTool(tool.name)} className="mt-0.5" />
                            <span className="min-w-0 flex-1">
                              <span className="flex items-center gap-1.5">
                                <span className="truncate font-mono">{tool.name}</span>
                                <PolicyBadge policy={tool.policy} label={t(meta.key as 'policyRead')} />
                              </span>
                              <span className="block truncate text-muted">{restricted ? t('restrictedExplanation') : tool.description}</span>
                            </span>
                          </label>
                        )
                      })}
                      {filteredAdvancedTools.length === 0 && <p className="text-xs text-muted text-center py-4">{t('noToolsMatch')}</p>}
                    </div>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 rounded-md border border-border-subtle bg-card/30 px-2.5 py-2 text-[11px] text-muted">
                <span>{t('summaryRead', { count: summaryCounts.safe_read })}</span>
                <span>·</span>
                <span>{t('summarySensitive', { count: summaryCounts.sensitive_read })}</span>
                <span>·</span>
                <span>{t('summaryPreview', { count: summaryCounts.preview })}</span>
                <span>·</span>
                <span>{t('summaryApproval', { count: approvalRequiredCount })}</span>
              </div>

              {anyWrite && (
                <label className="flex items-start gap-2 rounded-md border border-sky-400/20 bg-sky-400/5 p-2.5 text-[11px] text-foreground/80">
                  <input type="checkbox" checked={writeAcknowledged} onChange={(event) => setWriteAcknowledged(event.target.checked)} className="mt-0.5" />
                  <span>{t('writeAckLabel')}</span>
                </label>
              )}
              {anyDirectEffect && (
                <label className="flex items-start gap-2 rounded-md border border-red-400/20 bg-red-400/5 p-2.5 text-[11px] text-foreground/80">
                  <input type="checkbox" checked={directEffectAcknowledged} onChange={(event) => setDirectEffectAcknowledged(event.target.checked)} className="mt-0.5" />
                  <span>{t('directEffectAckLabel')}</span>
                </label>
              )}
              {anySensitiveRead && (
                <label className="flex items-start gap-2 rounded-md border border-amber-400/20 bg-amber-400/5 p-2.5 text-[11px] text-foreground/80">
                  <input type="checkbox" checked={sensitiveReadAcknowledged} onChange={(event) => setSensitiveReadAcknowledged(event.target.checked)} className="mt-0.5" />
                  <span>{t('sensitiveReadAckLabel')}</span>
                </label>
              )}

              <div className="space-y-1.5 border-t border-border-subtle pt-3">
                <p className="text-xs font-medium text-foreground/85">{t('agentsTitle')}</p>
                <p className="text-[11px] text-muted">{t('agentsHint')}</p>
                {agents.length === 0 ? (
                  <p className="text-[11px] text-muted">{t('noAgentsAvailable')}</p>
                ) : (
                  <div className="max-h-28 overflow-y-auto space-y-1 pr-1">
                    {agents.map((agent) => (
                      <label
                        key={agent.id}
                        className={`flex items-center gap-2 rounded px-1 text-[11px] text-foreground/85 cursor-pointer ${agent.id === initialAgentId ? 'ring-1 ring-gold/50 bg-gold/5' : ''}`}
                      >
                        <input type="checkbox" checked={selectedAgentIds.includes(agent.id)} onChange={() => toggleAgent(agent.id)} />
                        <span className="truncate">{agent.name}</span>
                      </label>
                    ))}
                  </div>
                )}
                {selectedAgentIds.length === 0 && <p className="text-[11px] text-amber-400/80">{t('noEffectiveGrantHint')}</p>}
                {requiresMemberAck && (
                  <label className="flex items-start gap-2 text-[11px] text-foreground/80">
                    <input type="checkbox" checked={memberExposureAcknowledged} onChange={(event) => setMemberExposureAcknowledged(event.target.checked)} className="mt-0.5" />
                    <span>{t('memberExposureAcknowledgement')}</span>
                  </label>
                )}
              </div>

              {saveErrorKey && (
                <p className="flex items-center gap-1.5 text-[11px] text-red-400/80"><AlertTriangle size={12} /> {t(saveErrorKey as 'errorGeneric')}</p>
              )}

              <div className="flex items-center justify-end gap-2 pt-1">
                <button type="button" onClick={onClose} disabled={saving} className="px-4 py-1.5 rounded-lg text-xs font-medium bg-card-hover text-muted border border-border hover:border-border-accent transition-colors disabled:opacity-40">{t('close')}</button>
                <button type="button" onClick={handleSave} disabled={!canSave} className="px-4 py-1.5 rounded-lg text-xs font-medium bg-violet-500/90 hover:bg-violet-500 text-foreground transition-colors disabled:opacity-50 flex items-center gap-1.5">
                  {saving && <Loader2 size={12} className="animate-spin" />}
                  {saving ? t('saving') : t('save')}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </>,
    document.body,
  )
}
