'use client'

import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import Image from 'next/image'
import { useTranslations } from 'next-intl'
import { Loader2, Puzzle } from 'lucide-react'
import { isDesktopRuntime } from '@/lib/local-first/runtime'
import type { PublicToolkit } from '../types'
import { useComposioConnection } from '../hooks/useComposioConnection'

type ModalState = 'confirm' | 'authorizing' | 'awaiting-desktop-browser' | 'error'

/**
 * The confirm dialog from screenshot 3: logo, name, description, one line
 * of plain-language explanation, Cancel/Authorize. On web, Authorize
 * navigates the tab away entirely — this modal never "completes" there, the
 * return round-trip lands back on the tab fresh. On desktop it stays open,
 * opens the system browser, and polls until the connection lands.
 *
 * Portals into document.body (matches ToastProvider's pattern): AppCard
 * renders this inside its own `.titanium-panel` wrapper, and globals.css's
 * unlayered `.titanium-panel > *` rule force-sets `position: relative` on
 * every direct child — without the portal these `fixed inset-0` divs would
 * render inline in the card instead of as a full-viewport overlay.
 */
export function ConnectAppModal({ toolkit, onClose, onConnected }: {
  toolkit: PublicToolkit
  onClose: () => void
  onConnected: () => void
}) {
  const t = useTranslations('capabilities.mcp.connectModal')
  const { connect, pollStatus } = useComposioConnection()
  const [state, setState] = useState<ModalState>('confirm')

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape' && state !== 'authorizing') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose, state])

  const handleAuthorize = async () => {
    setState('authorizing')
    const result = await connect(toolkit.slug, toolkit.name)
    if (!result.ok) {
      setState('error')
      return
    }
    if (isDesktopRuntime()) {
      setState('awaiting-desktop-browser')
      const outcome = await pollStatus(toolkit.slug)
      if (outcome === 'connected') {
        onConnected()
      } else {
        setState('error')
      }
    }
    // Web: window.location already navigated away in connect(); nothing
    // more to do here — the tab is leaving.
  }

  if (typeof document === 'undefined') return null

  return createPortal(
    <>
      <div className="fixed inset-0 z-50 bg-black/60" onClick={state === 'authorizing' ? undefined : onClose} />
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 pointer-events-none">
        <div className="pointer-events-auto w-full max-w-sm titanium-panel rounded-2xl p-6 space-y-4 text-center" role="dialog" aria-modal="true" aria-label={t('title', { name: toolkit.name })}>
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-card-hover overflow-hidden">
            {toolkit.logoUrl ? (
              <Image src={toolkit.logoUrl} alt="" width={28} height={28} className="size-7 object-contain" unoptimized />
            ) : (
              <Puzzle size={22} className="text-muted" aria-hidden="true" />
            )}
          </span>
          <div className="space-y-1">
            <h2 className="text-sm font-semibold text-foreground/90">{t('title', { name: toolkit.name })}</h2>
            {toolkit.description && <p className="text-xs text-muted">{toolkit.description}</p>}
          </div>

          {state === 'error' ? (
            <p className="text-xs text-red-400/80">{t('error')}</p>
          ) : state === 'awaiting-desktop-browser' ? (
            <p className="text-xs text-muted flex items-center justify-center gap-1.5">
              <Loader2 size={12} className="animate-spin" /> {t('finishInBrowser')}
            </p>
          ) : (
            <p className="text-xs text-muted">{t('explanation')}</p>
          )}

          <div className="flex items-center justify-center gap-2 pt-1">
            {state !== 'awaiting-desktop-browser' && (
              <button
                type="button"
                onClick={onClose}
                disabled={state === 'authorizing'}
                className="px-4 py-1.5 rounded-lg text-xs font-medium bg-card-hover text-muted border border-border hover:border-border-accent transition-colors disabled:opacity-40"
              >
                {t('cancel')}
              </button>
            )}
            {state !== 'awaiting-desktop-browser' && (
              <button
                type="button"
                onClick={handleAuthorize}
                disabled={state === 'authorizing'}
                className="px-4 py-1.5 rounded-lg text-xs font-medium bg-violet-500/90 hover:bg-violet-500 text-foreground transition-colors disabled:opacity-60 flex items-center gap-1.5"
              >
                {state === 'authorizing' && <Loader2 size={12} className="animate-spin" />}
                {state === 'authorizing' ? t('connecting') : state === 'error' ? t('retry') : t('authorize')}
              </button>
            )}
          </div>
        </div>
      </div>
    </>,
    document.body,
  )
}
