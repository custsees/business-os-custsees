'use client'

import { useEffect, useState } from 'react'
import Image from 'next/image'
import { useTranslations } from 'next-intl'
import { AlertTriangle, Check, Loader2, Puzzle } from 'lucide-react'
import { useToast } from '@/shared/components/toast'
import type { PublicToolkit } from '../types'
import { useComposioConnection } from '../hooks/useComposioConnection'
import { ConnectAppModal } from './ConnectAppModal'
import { AppActionsModal } from './AppActionsModal'

/** States that offer `+ Connect` — never `connected` or `pending` (PRP 03). */
const CONNECTABLE_STATES = new Set(['failed', 'expired', 'revoked'])

/** One app in the catalog grid. `+ Connect` (state null/failed/expired/revoked) or `Disconnect`/`Manage actions` (state connected) — never both, never for `pending`. `autoOpenActions` (PRP 04) opens the actions modal once, right after AppCatalogGrid's `?appConnected=` round-trip lands on this card. */
export function AppCard({ toolkit, onChanged, autoOpenActions, onAutoOpenHandled }: {
  toolkit: PublicToolkit
  onChanged: () => void
  autoOpenActions?: boolean
  onAutoOpenHandled?: () => void
}) {
  const t = useTranslations('capabilities.mcp')
  const { disconnect, pending: disconnecting } = useComposioConnection()
  const toast = useToast()
  const connection = toolkit.connection
  const [showConnectModal, setShowConnectModal] = useState(false)
  const [showActionsModal, setShowActionsModal] = useState(false)
  const [confirmingDisconnect, setConfirmingDisconnect] = useState(false)

  useEffect(() => {
    if (!autoOpenActions) return
    setShowActionsModal(true)
    onAutoOpenHandled?.()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoOpenActions])

  const handleDisconnect = async () => {
    const ok = await disconnect(toolkit.slug)
    setConfirmingDisconnect(false)
    if (ok) {
      toast.success(t('disconnectedToast', { name: toolkit.name }))
      onChanged()
    } else {
      toast.error(t('disconnectFailed'))
    }
  }

  const canConnect = !connection || CONNECTABLE_STATES.has(connection.state)
  const canDisconnect = connection?.state === 'connected'
  const canManageActions = connection?.state === 'connected'

  return (
    <div className="titanium-panel rounded-2xl p-4 space-y-2">
      <div className="flex items-center gap-2">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-card-hover overflow-hidden">
          {toolkit.logoUrl ? (
            <Image src={toolkit.logoUrl} alt="" width={20} height={20} className="size-5 object-contain" unoptimized />
          ) : (
            <Puzzle size={16} className="text-muted" aria-hidden="true" />
          )}
        </span>
        <h3 className="text-sm font-semibold text-foreground/85 truncate flex-1 min-w-0">{toolkit.name}</h3>
        <ConnectionBadge connection={connection} onRetry={onChanged} />
      </div>
      {toolkit.description && <p className="text-xs text-muted line-clamp-2">{toolkit.description}</p>}
      {toolkit.categories.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {toolkit.categories.slice(0, 3).map((c) => (
            <span key={c} className="deck-chip">{c}</span>
          ))}
        </div>
      )}
      {connection?.isActive && (
        <p className="text-[11px] text-muted">{t('enabledActionsCount', { count: connection.enabledActionCount })}</p>
      )}

      {canConnect && (
        <button
          type="button"
          onClick={() => setShowConnectModal(true)}
          className="w-full px-3 py-1.5 rounded-lg text-xs font-medium bg-violet-500/90 hover:bg-violet-500 text-foreground transition-colors"
        >
          {t('connect')}
        </button>
      )}

      {canManageActions && !confirmingDisconnect && (
        <button
          type="button"
          onClick={() => setShowActionsModal(true)}
          className="w-full px-3 py-1.5 rounded-lg text-xs font-medium bg-card-hover text-foreground/80 border border-border hover:border-border-accent transition-colors"
        >
          {t('manageActions')}
        </button>
      )}

      {canDisconnect && !confirmingDisconnect && (
        <button
          type="button"
          onClick={() => setConfirmingDisconnect(true)}
          className="w-full px-3 py-1.5 rounded-lg text-xs font-medium bg-card-hover text-muted border border-border hover:bg-red-400/[0.08] hover:text-red-400/70 hover:border-red-400/20 transition-colors"
        >
          {t('disconnect')}
        </button>
      )}

      {confirmingDisconnect && (
        <div role="alertdialog" aria-label={t('confirmDisconnect', { name: toolkit.name })} className="flex flex-wrap items-center gap-2 rounded-md border border-red-400/20 bg-red-400/5 p-2 text-[11px] text-foreground/80">
          <p className="min-w-32 flex-1">{t('confirmDisconnect', { name: toolkit.name })}</p>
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
            {disconnecting ? <Loader2 size={11} className="animate-spin inline" /> : t('disconnect')}
          </button>
        </div>
      )}

      {showConnectModal && (
        <ConnectAppModal
          toolkit={toolkit}
          onClose={() => setShowConnectModal(false)}
          onConnected={() => {
            setShowConnectModal(false)
            onChanged()
          }}
        />
      )}

      {showActionsModal && (
        <AppActionsModal
          toolkit={toolkit}
          onClose={() => setShowActionsModal(false)}
          onSaved={() => {
            setShowActionsModal(false)
            onChanged()
          }}
        />
      )}
    </div>
  )
}

function ConnectionBadge({ connection, onRetry }: { connection: PublicToolkit['connection']; onRetry: () => void }) {
  const t = useTranslations('capabilities.mcp')
  if (!connection) return null

  switch (connection.state) {
    case 'pending':
      return (
        <button
          type="button"
          onClick={onRetry}
          className="deck-chip shrink-0 hover:border-border-accent transition-colors"
          title={t('retryPendingHint')}
        >
          <Loader2 size={11} className="animate-spin" /> {t('statePending')}
        </button>
      )
    case 'connected':
      return connection.isActive ? (
        <span className="deck-chip shrink-0" style={{ color: 'var(--success)' }}>
          <Check size={11} /> {t('stateConnected')}
        </span>
      ) : null
    case 'failed':
    case 'expired':
    case 'revoked':
      return (
        <span className="deck-chip deck-chip-warn shrink-0">
          <AlertTriangle size={11} /> {t(`state${connection.state[0].toUpperCase()}${connection.state.slice(1)}` as 'stateFailed' | 'stateExpired' | 'stateRevoked')}
        </span>
      )
    default:
      return null
  }
}
