'use client'

import { useState } from 'react'
import { AlertTriangle, Check, Sparkles } from 'lucide-react'
import { useTranslations } from 'next-intl'
import { useToast } from '@/shared/components/toast'
import { useDaptaConnection } from '../hooks/useDaptaConnection'
import { DaptaConnectModal } from './DaptaConnectModal'
import { DaptaConfigModal } from './DaptaConfigModal'

/**
 * Dapta's always-visible card (dapta-mcp-integration PRP 02) — independent
 * of Composio's configured/loading/error state (decision 3). Deliberately
 * not built on AppCard/PublicToolkit: a single-workspace, direct-key
 * connection has no categories, no OAuth redirect, and no per-toolkit
 * catalog entry to browse — it is one card with one Connect/Manage action,
 * not a grid entry.
 */
export function DaptaCard() {
  const t = useTranslations('capabilities.mcp.dapta')
  const toast = useToast()
  const { connection, loading, refresh, disconnect } = useDaptaConnection()
  const [showModal, setShowModal] = useState(false)
  const [showConfigModal, setShowConfigModal] = useState(false)
  const [confirmingDisconnect, setConfirmingDisconnect] = useState(false)
  const [disconnecting, setDisconnecting] = useState(false)

  const isConnected = connection?.state === 'connected'
  const isRevokedOrNone = !connection || connection.state === 'revoked'
  // PRP 05 warning states — most severe first. A hard `expired` state (three
  // consecutive auth failures) always wins; short of that, a connection
  // stays `connected` but can still need attention: exhausted current-hour
  // quota, a drift-flagged tool selection pending review, or a health check
  // that failed once or twice without yet crossing the deactivation
  // threshold.
  const rateLimited = isConnected && connection.usage.count >= connection.usage.limit
  const reviewRequired = isConnected && connection.configurationReviewRequired
  const healthDegraded = isConnected && connection.consecutiveHealthFailures > 0 && connection.lastHealthOk === false

  const handleDisconnect = async () => {
    setDisconnecting(true)
    const ok = await disconnect()
    setDisconnecting(false)
    setConfirmingDisconnect(false)
    if (ok) {
      toast.success(t('disconnectedToast'))
    } else {
      toast.error(t('disconnectFailed'))
    }
  }

  if (loading) {
    return <div className="deck-card deck-skeleton h-[120px]" />
  }

  return (
    <div className="titanium-panel rounded-2xl p-4 space-y-2">
      <div className="flex items-center gap-2">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-card-hover overflow-hidden">
          <Sparkles size={16} className="text-primary" aria-hidden="true" />
        </span>
        <h3 className="text-sm font-semibold text-foreground/85 truncate flex-1 min-w-0">{t('name')}</h3>
        {connection?.state === 'expired' ? (
          <span className="deck-chip deck-chip-warn shrink-0">
            <AlertTriangle size={11} /> {t('stateExpired')}
          </span>
        ) : rateLimited ? (
          <span className="deck-chip deck-chip-warn shrink-0">
            <AlertTriangle size={11} /> {t('stateRateLimited')}
          </span>
        ) : reviewRequired ? (
          <span className="deck-chip deck-chip-warn shrink-0">
            <AlertTriangle size={11} /> {t('stateReviewRequired')}
          </span>
        ) : healthDegraded ? (
          <span className="deck-chip deck-chip-warn shrink-0">
            <AlertTriangle size={11} /> {t('stateHealthDegraded')}
          </span>
        ) : isConnected ? (
          <span className="deck-chip shrink-0" style={{ color: 'var(--success)' }}>
            <Check size={11} /> {t('stateConnected')}
          </span>
        ) : connection?.state === 'revoked' ? null : connection ? (
          <span className="deck-chip deck-chip-warn shrink-0">
            <AlertTriangle size={11} /> {t('stateFailed')}
          </span>
        ) : null}
      </div>
      <p className="text-xs text-muted line-clamp-2">{t('description')}</p>
      {isConnected && (
        <p className="text-[11px] text-muted">
          {t('configuredHint', { count: connection.enabledToolCount })}
          {' · '}
          {t('usageHint', { count: connection.usage.count, limit: connection.usage.limit })}
        </p>
      )}
      {reviewRequired && (
        <p className="text-[11px] text-amber-400/90">{t('reviewRequiredHint')}</p>
      )}

      {isRevokedOrNone && !confirmingDisconnect && (
        <button
          type="button"
          onClick={() => setShowModal(true)}
          className="w-full px-3 py-1.5 rounded-lg text-xs font-medium bg-violet-500/90 hover:bg-violet-500 text-foreground transition-colors"
        >
          {t('connect')}
        </button>
      )}

      {isConnected && !confirmingDisconnect && (
        <div className="space-y-2">
          <button
            type="button"
            onClick={() => setShowConfigModal(true)}
            className="w-full px-3 py-1.5 rounded-lg text-xs font-medium bg-violet-500/90 hover:bg-violet-500 text-foreground transition-colors"
          >
            {t('configureTools')}
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowModal(true)}
              className="flex-1 px-3 py-1.5 rounded-lg text-xs font-medium bg-card-hover text-foreground/80 border border-border hover:border-border-accent transition-colors"
            >
              {t('rotateKey')}
            </button>
            <button
              type="button"
              onClick={() => setConfirmingDisconnect(true)}
              className="flex-1 px-3 py-1.5 rounded-lg text-xs font-medium bg-card-hover text-muted border border-border hover:bg-red-400/[0.08] hover:text-red-400/70 hover:border-red-400/20 transition-colors"
            >
              {t('disconnect')}
            </button>
          </div>
        </div>
      )}

      {confirmingDisconnect && (
        <div role="alertdialog" aria-label={t('confirmDisconnect')} className="flex flex-wrap items-center gap-2 rounded-md border border-red-400/20 bg-red-400/5 p-2 text-[11px] text-foreground/80">
          <p className="min-w-32 flex-1">{t('confirmDisconnect')}</p>
          <button
            type="button"
            onClick={() => setConfirmingDisconnect(false)}
            className="px-2 py-1 rounded text-[11px] text-muted hover:text-foreground/80"
          >
            {t('cancel')}
          </button>
          <button
            type="button"
            onClick={handleDisconnect}
            disabled={disconnecting}
            className="px-2 py-1 rounded text-[11px] font-medium bg-red-400/15 text-red-400/90 hover:bg-red-400/25 disabled:opacity-50"
          >
            {t('disconnect')}
          </button>
        </div>
      )}

      {showModal && (
        <DaptaConnectModal
          mode={isConnected ? 'rotate' : 'connect'}
          onClose={() => setShowModal(false)}
          onSucceeded={() => {
            setShowModal(false)
            refresh()
          }}
        />
      )}

      {showConfigModal && (
        <DaptaConfigModal
          onClose={() => setShowConfigModal(false)}
          onSaved={() => {
            setShowConfigModal(false)
            refresh()
          }}
        />
      )}
    </div>
  )
}
