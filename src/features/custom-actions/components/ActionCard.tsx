'use client'

import { useRef, useState } from 'react'
import { useTranslations } from 'next-intl'
import type { SafeCustomActionDetail } from '../types'
import { actionRecoveryKey } from '../lib/inventory'

export function ActionCard({ action, onDisable, onRevoke, onDelete }: {
  action: SafeCustomActionDetail
  onDisable: (action: SafeCustomActionDetail) => Promise<void>
  onRevoke: (action: SafeCustomActionDetail) => Promise<void>
  onDelete: (action: SafeCustomActionDetail) => Promise<void>
}) {
  const t = useTranslations('capabilities.integrations.connectedActions')
  const [working, setWorking] = useState(false)
  const [failure, setFailure] = useState(false)
  const [confirming, setConfirming] = useState<'revoke' | 'delete' | null>(null)
  const confirmationTrigger = useRef<HTMLButtonElement>(null)
  const status = t(`lifecycle.${action.state}`)
  const lastTest = action.lastTestedAt ? new Date(action.lastTestedAt).toLocaleDateString() : t('never')
  const lastUse = action.lastUsedAt ? new Date(action.lastUsedAt).toLocaleDateString() : t('never')
  const recovery = actionRecoveryKey(action)
  async function run(work: () => Promise<void>) {
    setWorking(true); setFailure(false)
    try { await work() } catch { setFailure(true) } finally { setWorking(false) }
  }
  function cancelConfirmation() {
    setConfirming(null)
    requestAnimationFrame(() => confirmationTrigger.current?.focus())
  }
  async function confirmLifecycleOperation() {
    if (!confirming) return
    const operation = confirming
    setConfirming(null)
    await run(() => operation === 'revoke' ? onRevoke(action) : onDelete(action))
    if (operation === 'revoke') requestAnimationFrame(() => confirmationTrigger.current?.focus())
  }
  return <div className="rounded-lg border border-border-subtle px-3 py-2 text-xs">
    <div className="flex items-center justify-between gap-2">
      <div className="min-w-0"><p className="truncate text-foreground/85">{action.name}</p><p className="mt-0.5 truncate text-[11px] text-muted">{action.provider}{action.endpointHost ? ` · ${action.endpointHost}` : ''}</p></div>
      <span className="deck-chip shrink-0">{status}</span>
    </div>
    <div className="mt-2 flex flex-wrap gap-2">
      {action.isActive && <button type="button" disabled={working} onClick={() => void run(() => onDisable(action))} className="text-muted hover:text-foreground disabled:opacity-40">{t('disable')}</button>}
      {action.endpointConfigured && action.state !== 'revoked' && <button type="button" disabled={working} onClick={(event) => { confirmationTrigger.current = event.currentTarget; setConfirming('revoke') }} className="text-amber-500 hover:text-amber-400 disabled:opacity-40">{t('revoke')}</button>}
      {!action.isActive && !action.activatedAt && <button type="button" disabled={working} onClick={(event) => { confirmationTrigger.current = event.currentTarget; setConfirming('delete') }} className="text-red-400 hover:text-red-300 disabled:opacity-40">{t('delete')}</button>}
      {working && <span className="text-muted">{t('saving')}</span>}
    </div>
    <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] text-muted"><div><dt className="inline">{t('lastTest')}: </dt><dd className="inline">{lastTest}{action.lastTestOk !== null ? ` · ${action.lastTestOk ? t('outcomeOk') : t('outcomeFailed')}` : ''}</dd></div><div><dt className="inline">{t('lastUse')}: </dt><dd className="inline">{lastUse}{action.lastUseOk !== null ? ` · ${action.lastUseOk ? t('outcomeOk') : t('outcomeFailed')}` : ''}</dd></div>{action.generatedSkillId && <div><dt className="inline">{t('generatedSkill')}: </dt><dd className="inline">{action.generatedSkillId}</dd></div>}{action.generatedCronId && <div><dt className="inline">{t('generatedSchedule')}: </dt><dd className="inline">{action.generatedCronId}</dd></div>}</dl>
    {recovery && <p role="status" className="mt-2 text-[11px] text-amber-500">{t(`recovery.${recovery}`)}</p>}
    {failure && <p role="status" className="mt-2 text-red-400">{t('failed')}</p>}
    {confirming && <div role="alertdialog" aria-modal="false" aria-label={confirming === 'revoke' ? t('confirmRevoke', { name: action.name }) : t('confirmDelete', { name: action.name })} className="mt-2 flex flex-wrap items-center gap-2 rounded-md border border-amber-500/30 bg-amber-500/5 p-2 text-[11px] text-foreground/80">
      <p className="min-w-48 flex-1">{confirming === 'revoke' ? t('confirmRevoke', { name: action.name }) : t('confirmDelete', { name: action.name })}</p>
      <button type="button" autoFocus onClick={() => void confirmLifecycleOperation()} className="rounded bg-amber-500/15 px-2 py-1 text-amber-500 hover:bg-amber-500/25">{confirming === 'revoke' ? t('revoke') : t('delete')}</button>
      <button type="button" onClick={cancelConfirmation} className="rounded px-2 py-1 text-muted hover:text-foreground">{t('cancel')}</button>
    </div>}
  </div>
}
