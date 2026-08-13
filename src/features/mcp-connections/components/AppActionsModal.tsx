'use client'

import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import Image from 'next/image'
import { useTranslations } from 'next-intl'
import { AlertTriangle, Check, Loader2, Puzzle } from 'lucide-react'
import type { PublicToolkit, PublicToolkitTool, SafeComposioConnection } from '../types'
import { computeDefaultAllowedTools } from '../lib/defaults'
import { useComposioConnection } from '../hooks/useComposioConnection'

interface FleetAgent {
  id: string
  name: string
  visibleToRoles: string[]
}

const SAVE_ERROR_I18N_KEY: Record<string, string> = {
  connection_not_ready: 'errorConnectionNotReady',
  mutating_ack_required: 'errorMutatingAck',
  no_effective_grant: 'errorNoGrant',
  member_exposure_ack_required: 'errorMemberAck',
  definition_conflict: 'errorDefinitionConflict',
  unknown_tool: 'errorGeneric',
}

/**
 * Screenshot 4 — the post-connect action modal (PRP 04). Opens automatically
 * after a successful connect (AppCatalogGrid's `?appConnected=` handling) or
 * from a connected card's "Manage actions". Read actions default on, write
 * actions default off (decision 5) — that default is computed server-side
 * (GET .../connections/[slug]) and only ever displayed here, never
 * recomputed client-side.
 *
 * Portals into document.body (matches ToastProvider's pattern, see
 * ConnectAppModal's own comment for why): AppCard renders this inside its
 * own `.titanium-panel` wrapper, whose unlayered CSS force-sets `position:
 * relative` on every direct child, which would otherwise defeat these
 * `fixed inset-0` divs.
 */
export function AppActionsModal({ toolkit, onClose, onSaved }: {
  toolkit: PublicToolkit
  onClose: () => void
  onSaved: () => void
}) {
  const t = useTranslations('capabilities.mcp.actionsModal')
  const { saveActions } = useComposioConnection()

  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)
  const [tools, setTools] = useState<PublicToolkitTool[]>([])
  const [connection, setConnection] = useState<SafeComposioConnection | null>(null)
  const [agents, setAgents] = useState<FleetAgent[]>([])
  const [selectedTools, setSelectedTools] = useState<string[]>([])
  const [selectedAgentIds, setSelectedAgentIds] = useState<string[]>([])
  const [mutatingAcknowledged, setMutatingAcknowledged] = useState(false)
  const [memberExposureAcknowledged, setMemberExposureAcknowledged] = useState(false)
  const [search, setSearch] = useState('')
  const [saving, setSaving] = useState(false)
  const [saveErrorKey, setSaveErrorKey] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    void (async () => {
      setLoading(true)
      setLoadError(false)
      try {
        const [toolsRes, connectionRes, agentsRes] = await Promise.all([
          fetch(`/api/composio/toolkits/${encodeURIComponent(toolkit.slug)}/tools`),
          fetch(`/api/composio/connections/${encodeURIComponent(toolkit.slug)}`),
          fetch('/api/settings/agents'),
        ])
        if (!toolsRes.ok || !connectionRes.ok) throw new Error('load_failed')
        const toolsBody = await toolsRes.json() as { tools: PublicToolkitTool[] }
        const connectionBody = await connectionRes.json() as { connection: SafeComposioConnection }
        const agentsBody = agentsRes.ok ? await agentsRes.json().catch(() => null) as { agents?: Array<{ id: string; name: string; isActive: boolean; visibleToRoles: string[] }> } | null : null

        if (cancelled) return
        setTools(toolsBody.tools)
        setConnection(connectionBody.connection)
        setAgents((agentsBody?.agents ?? []).filter((agent) => agent.isActive).map((agent) => ({ id: agent.id, name: agent.name, visibleToRoles: agent.visibleToRoles })))
        setSelectedTools(connectionBody.connection.allowedTools.length > 0 || connectionBody.connection.isActive
          ? connectionBody.connection.allowedTools
          : computeDefaultAllowedTools(toolsBody.tools))
        setSelectedAgentIds(connectionBody.connection.agentIds)
      } catch {
        if (!cancelled) setLoadError(true)
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => { cancelled = true }
  }, [toolkit.slug])

  const filteredTools = useMemo(() => {
    const needle = search.trim().toLowerCase()
    if (!needle) return tools
    return tools.filter((tool) => `${tool.name} ${tool.description}`.toLowerCase().includes(needle))
  }, [tools, search])
  const readTools = useMemo(() => filteredTools.filter((tool) => !tool.isMutating), [filteredTools])
  const writeTools = useMemo(() => filteredTools.filter((tool) => tool.isMutating), [filteredTools])

  const selectedSet = useMemo(() => new Set(selectedTools), [selectedTools])
  const enabledReadCount = useMemo(() => tools.filter((tool) => !tool.isMutating && selectedSet.has(tool.slug)).length, [tools, selectedSet])
  const enabledWriteCount = useMemo(() => tools.filter((tool) => tool.isMutating && selectedSet.has(tool.slug)).length, [tools, selectedSet])
  const anyMutatingSelected = enabledWriteCount > 0

  const selectedAgents = useMemo(() => agents.filter((agent) => selectedAgentIds.includes(agent.id)), [agents, selectedAgentIds])
  const requiresMemberAck = selectedAgents.some((agent) => agent.visibleToRoles.includes('member'))

  const canSave = !loading && !saving && connection !== null && selectedAgentIds.length > 0
    && (!anyMutatingSelected || mutatingAcknowledged)
    && (!requiresMemberAck || memberExposureAcknowledged)

  function toggleTool(slug: string) {
    setSelectedTools((current) => current.includes(slug) ? current.filter((item) => item !== slug) : [...current, slug])
  }
  function toggleAgent(id: string) {
    setSelectedAgentIds((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id])
  }
  function enableAllRead() {
    setSelectedTools((current) => Array.from(new Set([...current, ...readTools.map((tool) => tool.slug)])))
  }
  function disableAll() {
    setSelectedTools([])
  }

  async function handleSave() {
    if (!connection || !canSave) return
    setSaving(true)
    setSaveErrorKey(null)
    const result = await saveActions(toolkit.slug, {
      allowedTools: selectedTools,
      agentIds: selectedAgentIds,
      mutatingAcknowledged,
      memberExposureAcknowledged,
      definitionVersion: connection.definitionVersion,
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
        <div className="pointer-events-auto w-full max-w-lg max-h-[85vh] overflow-y-auto titanium-panel rounded-2xl p-6 space-y-4" role="dialog" aria-modal="true" aria-label={t('title', { name: toolkit.name })}>
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-card-hover overflow-hidden">
              {toolkit.logoUrl ? (
                <Image src={toolkit.logoUrl} alt="" width={22} height={22} className="size-5.5 object-contain" unoptimized />
              ) : (
                <Puzzle size={18} className="text-muted" aria-hidden="true" />
              )}
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-semibold text-foreground/90 truncate">{toolkit.name}</h2>
                <span className="deck-chip shrink-0" style={{ color: 'var(--success)' }}><Check size={11} /> {t('connectedBadge')}</span>
              </div>
              <p className="text-xs text-muted">{t('subtitle')}</p>
            </div>
          </div>

          {loading ? (
            <div className="flex items-center justify-center py-10 text-muted"><Loader2 size={18} className="animate-spin" /></div>
          ) : loadError || !connection ? (
            <p className="text-xs text-red-400/80 text-center py-6">{t('loadError')}</p>
          ) : (
            <>
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder={t('searchActions')}
                aria-label={t('searchActions')}
                className="w-full rounded-md border border-border-subtle bg-card/80 px-2.5 py-1.5 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
              />

              <div className="space-y-3 max-h-64 overflow-y-auto pr-1">
                <ToolGroup label={t('readActionsGroup')} tools={readTools} selectedSet={selectedSet} onToggle={toggleTool} />
                <ToolGroup label={t('writeActionsGroup')} tools={writeTools} selectedSet={selectedSet} onToggle={toggleTool} />
                {filteredTools.length === 0 && <p className="text-xs text-muted text-center py-4">{t('noToolsMatch')}</p>}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border-subtle bg-card/30 px-2.5 py-2">
                <p className="text-[11px] text-muted">{t('summary', { readCount: enabledReadCount, writeCount: enabledWriteCount })}</p>
                <div className="flex items-center gap-2">
                  <button type="button" onClick={enableAllRead} className="text-[11px] text-primary hover:underline">{t('enableAllRead')}</button>
                  <button type="button" onClick={disableAll} className="text-[11px] text-muted hover:underline">{t('disableAll')}</button>
                </div>
              </div>

              {anyMutatingSelected && (
                <label className="flex items-start gap-2 rounded-md border border-amber-400/20 bg-amber-400/5 p-2.5 text-[11px] text-foreground/80">
                  <input type="checkbox" checked={mutatingAcknowledged} onChange={(event) => setMutatingAcknowledged(event.target.checked)} className="mt-0.5" />
                  <span>{t('mutatingAckLabel', { app: toolkit.name })}</span>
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
                      <label key={agent.id} className="flex items-center gap-2 text-[11px] text-foreground/85 cursor-pointer">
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

function ToolGroup({ label, tools, selectedSet, onToggle }: {
  label: string
  tools: PublicToolkitTool[]
  selectedSet: Set<string>
  onToggle: (slug: string) => void
}) {
  if (tools.length === 0) return null
  return (
    <div className="space-y-1">
      <p className="text-[11px] font-medium text-muted uppercase tracking-wide">{label}</p>
      {tools.map((tool) => (
        <label key={tool.slug} className="flex items-start gap-2 text-[11px] text-foreground/85 cursor-pointer py-0.5">
          <input type="checkbox" checked={selectedSet.has(tool.slug)} onChange={() => onToggle(tool.slug)} className="mt-0.5" />
          <span className="min-w-0 flex-1">
            <span className="block truncate">{tool.name}</span>
            {tool.description && <span className="block truncate text-muted">{tool.description}</span>}
          </span>
        </label>
      ))}
    </div>
  )
}
