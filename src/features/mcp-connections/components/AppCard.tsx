'use client'

import Image from 'next/image'
import { useTranslations } from 'next-intl'
import { AlertTriangle, Check, Loader2, Puzzle } from 'lucide-react'
import type { PublicToolkit } from '../types'

/**
 * One app in the catalog grid (PRP 02). No `+ Connect` button yet — PRP 03
 * adds it once clicking it does something, per this repo's own rule that a
 * card with an action button must do something today.
 */
export function AppCard({ toolkit }: { toolkit: PublicToolkit }) {
  const t = useTranslations('capabilities.mcp')
  const connection = toolkit.connection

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
        <ConnectionBadge connection={connection} />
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
    </div>
  )
}

function ConnectionBadge({ connection }: { connection: PublicToolkit['connection'] }) {
  const t = useTranslations('capabilities.mcp')
  if (!connection) return null

  switch (connection.state) {
    case 'pending':
      return (
        <span className="deck-chip shrink-0">
          <Loader2 size={11} className="animate-spin" /> {t('statePending')}
        </span>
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
