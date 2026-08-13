'use client'

import { Link2, Plus, Search } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { useTranslations } from 'next-intl'
import { useCustomActions } from '../hooks/useCustomActions'
import { filterActionInventory, type ActionInventoryFilter } from '../lib/inventory'
import { ActionCard } from './ActionCard'

function responseError(result: Record<string, unknown> | null, fallback: string) {
  return typeof result?.error === 'string' ? result.error : fallback
}

/** Inventory-first handoff: Connections stay out of chat and never render a secret value. */
export function ConnectedActionsSection({ onCreate }: { onCreate: () => void }) {
  const t = useTranslations('capabilities.integrations.connectedActions')
  const { actions, credentialReady, daemonReachable, loading, operationStatus, error, disable, revoke, remove } = useCustomActions()
  const createActionRef = useRef<HTMLButtonElement>(null)
  const [query, setQuery] = useState('')
  const [lifecycle, setLifecycle] = useState<ActionInventoryFilter>('all')
  const visibleActions = useMemo(() => {
    return filterActionInventory(actions, query, lifecycle)
  }, [actions, lifecycle, query])
  async function disableAction(action: typeof actions[number]) {
    const result = await disable(action.id)
    if (!result.response.ok) throw new Error(responseError(result.result, 'action_disable_failed'))
  }
  async function revokeAction(action: typeof actions[number]) {
    const result = await revoke(action.id, action.definitionVersion)
    if (!result.response.ok) throw new Error(responseError(result.result, 'action_revoke_failed'))
  }
  async function deleteAction(action: typeof actions[number]) {
    const result = await remove(action.id)
    if (!result.response.ok) throw new Error(responseError(result.result, 'action_delete_failed'))
    requestAnimationFrame(() => createActionRef.current?.focus())
  }
  return (
    <section data-tour="integrations.connected-actions" tabIndex={-1} className="titanium-panel rounded-2xl p-4 space-y-3 outline-none">
      <div className="flex items-start gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-card-hover"><Link2 size={16} className="text-primary" /></span>
        <div className="min-w-0 flex-1"><h3 className="text-sm font-semibold text-foreground/85">{t('title')}</h3><p className="mt-1 text-xs text-muted">{t('description')}</p><p className="mt-1 text-[11px] leading-relaxed text-muted">{t('education')}</p></div>
        <button ref={createActionRef} data-tour="integrations.add-connected-action" type="button" onClick={onCreate} disabled={!credentialReady} className="flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground disabled:opacity-40"><Plus size={13} />{t('new')}</button>
      </div>
      {!credentialReady && <p role="status" className="rounded-lg border border-amber-500/30 bg-amber-500/5 px-3 py-2 text-xs text-amber-500">{t('system.keyMissing')}</p>}
      {!daemonReachable && <p role="status" className="rounded-lg border border-amber-500/30 bg-amber-500/5 px-3 py-2 text-xs text-amber-500">{t('system.daemonOffline')}</p>}
      {operationStatus && <p role="status" className="rounded-lg border border-amber-500/30 bg-amber-500/5 px-3 py-2 text-xs text-amber-500">{t(`system.${operationStatus}`)}</p>}
      {error && <p role="status" className="rounded-lg border border-red-500/30 bg-red-500/5 px-3 py-2 text-xs text-red-400">{t('system.loadFailed')}</p>}
      {actions.length > 0 && <div className="flex gap-2"><label className="flex min-w-0 flex-1 items-center gap-2 rounded-lg border border-border-subtle px-2 py-1.5 text-xs text-muted"><Search size={13} aria-hidden="true" /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t('searchActions')} aria-label={t('searchActions')} className="min-w-0 flex-1 bg-transparent outline-none" /></label><select value={lifecycle} onChange={(event) => setLifecycle(event.target.value as ActionInventoryFilter)} aria-label={t('filterLifecycle')} className="rounded-lg border border-border-subtle bg-background px-2 text-xs text-foreground"><option value="all">{t('allLifecycle')}</option>{['partially_activated', 'offline', 'rate_limited', 'test_failed', 'connection_needed', 'untested', 'ready', 'active', 'disabled', 'revoked', 'stale'].map((state) => <option key={state} value={state}>{t(`lifecycle.${state}`)}</option>)}</select></div>}
      {loading ? <div className="h-7 animate-pulse rounded bg-card-hover" /> : actions.length === 0 ? <p className="text-xs text-muted">{t('empty')}</p> : visibleActions.length === 0 ? <p className="text-xs text-muted">{t('noActionsMatch')}</p> : (
        <div className="space-y-1.5">{visibleActions.map((action) => <ActionCard key={action.id} action={action} onDisable={disableAction} onRevoke={revokeAction} onDelete={deleteAction} />)}</div>
      )}
    </section>
  )
}
