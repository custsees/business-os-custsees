'use client'

import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useTranslations } from 'next-intl'
import { ExternalLink, KeyRound, Loader2, Sparkles } from 'lucide-react'
import { useDaptaConnection } from '../hooks/useDaptaConnection'

const DAPTA_MINT_KEY_DOCS_URL = 'https://docs.dapta.ai/dapta-mcp/setup/mint-your-api-key'

type ModalState = 'idle' | 'connecting' | 'checking' | 'error'

const ERROR_I18N_KEY = {
  invalid_key: 'errorInvalidKey',
  dapta_unavailable: 'errorUnavailable',
  protocol_mismatch: 'errorProtocolMismatch',
  credential_unavailable: 'errorGeneric',
  rate_limited: 'errorRateLimited',
  not_found: 'errorGeneric',
  invalid_request: 'errorGeneric',
} as const satisfies Record<string, string>

/**
 * Dapta's connect/rotate modal (dapta-mcp-integration PRP 02) — stays
 * in-app on both web and desktop (no OAuth redirect exists for this
 * provider, unlike ConnectAppModal's Composio flow). Portals into
 * document.body for the same reason ConnectAppModal/AppActionsModal do: it
 * is rendered from inside DaptaCard's own `.titanium-panel` wrapper, whose
 * unlayered CSS would otherwise defeat these `fixed inset-0` divs — see
 * ConnectAppModal.tsx's header comment for the full explanation.
 *
 * "Connecting… / Checking workspace…" is a staged label over one real
 * request, not two separate calls — the server validates initialize,
 * tools/list, and the workspace read in a single round trip, so this only
 * changes the displayed text partway through the wait rather than tracking
 * real server-side progress.
 */
export function DaptaConnectModal({ mode, onClose, onSucceeded }: {
  mode: 'connect' | 'rotate'
  onClose: () => void
  onSucceeded: () => void
}) {
  const t = useTranslations('capabilities.mcp.dapta.modal')
  const { connect, rotate } = useDaptaConnection()
  const [apiKey, setApiKey] = useState('')
  const [state, setState] = useState<ModalState>('idle')
  const [errorKey, setErrorKey] = useState<string | null>(null)
  const stageTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape' && state !== 'connecting' && state !== 'checking') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose, state])

  useEffect(() => () => { if (stageTimer.current) clearTimeout(stageTimer.current) }, [])

  const handleSubmit = async () => {
    const trimmed = apiKey.trim()
    if (!trimmed) return
    setErrorKey(null)
    setState('connecting')
    stageTimer.current = setTimeout(() => setState('checking'), 900)

    const result = mode === 'rotate' ? await rotate(trimmed) : await connect(trimmed)

    if (stageTimer.current) clearTimeout(stageTimer.current)
    setApiKey('')
    if (result.ok) {
      onSucceeded()
      return
    }
    setState('error')
    setErrorKey(result.error)
  }

  const busy = state === 'connecting' || state === 'checking'

  if (typeof document === 'undefined') return null

  return createPortal(
    <>
      <div className="fixed inset-0 z-50 bg-black/60" onClick={busy ? undefined : onClose} />
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 pointer-events-none">
        <div className="pointer-events-auto w-full max-w-sm titanium-panel rounded-2xl p-6 space-y-4 text-center" role="dialog" aria-modal="true" aria-label={t(mode === 'rotate' ? 'rotateTitle' : 'connectTitle')}>
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-card-hover overflow-hidden">
            <Sparkles size={22} className="text-primary" aria-hidden="true" />
          </span>
          <div className="space-y-1">
            <h2 className="text-sm font-semibold text-foreground/90">{t(mode === 'rotate' ? 'rotateTitle' : 'connectTitle')}</h2>
            <p className="text-xs text-muted">{t(mode === 'rotate' ? 'rotateExplanation' : 'connectExplanation')}</p>
          </div>

          <div className="space-y-1.5 text-left">
            <label htmlFor="dapta-api-key" className="text-[11px] font-medium text-muted uppercase tracking-wide">{t('keyLabel')}</label>
            <div className="relative">
              <KeyRound size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted" aria-hidden="true" />
              <input
                id="dapta-api-key"
                type="password"
                autoComplete="off"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                disabled={busy}
                placeholder={t('keyPlaceholder')}
                className="w-full rounded-md border border-border-subtle bg-card/80 pl-8 pr-2.5 py-1.5 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary disabled:opacity-60"
              />
            </div>
            <a
              href={DAPTA_MINT_KEY_DOCS_URL}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-[11px] text-primary hover:underline"
            >
              {t('mintKeyLink')} <ExternalLink size={10} />
            </a>
            <p className="text-[11px] text-muted">{t('shownOnceHint')}</p>
          </div>

          {state === 'error' && errorKey && (
            <p className="text-xs text-red-400/80">
              {t(ERROR_I18N_KEY[errorKey as keyof typeof ERROR_I18N_KEY] ?? ERROR_I18N_KEY.credential_unavailable)}
            </p>
          )}

          <div className="flex items-center justify-center gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              disabled={busy}
              className="px-4 py-1.5 rounded-lg text-xs font-medium bg-card-hover text-muted border border-border hover:border-border-accent transition-colors disabled:opacity-40"
            >
              {t('cancel')}
            </button>
            <button
              type="button"
              onClick={handleSubmit}
              disabled={busy || apiKey.trim().length === 0}
              className="px-4 py-1.5 rounded-lg text-xs font-medium bg-violet-500/90 hover:bg-violet-500 text-foreground transition-colors disabled:opacity-60 flex items-center gap-1.5"
            >
              {busy && <Loader2 size={12} className="animate-spin" />}
              {state === 'connecting' ? t('connecting') : state === 'checking' ? t('checkingWorkspace') : t('submit')}
            </button>
          </div>
        </div>
      </div>
    </>,
    document.body,
  )
}
