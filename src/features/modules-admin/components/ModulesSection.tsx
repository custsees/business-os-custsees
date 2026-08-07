'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { useTranslations } from 'next-intl'
import { Blocks, Loader2 } from 'lucide-react'
import { Modal } from '@/shared/components/Modal'
import { useToast } from '@/shared/components/toast'
import {
  BASE_CURRENCIES,
  DEFAULT_BASE_CURRENCY,
  MODULE_MODES,
  type ModuleId,
  type ModuleState,
} from '@/lib/modules'
import { useInstallationModules } from '../hooks/useInstallationModules'

/**
 * Settings → Workspace → "Módulos" (family-finance epic, PRP 01).
 *
 * Lives inside the workspace tab rather than as a fifth top-level tab: that
 * tab is already owner-gated and already means "what this installation IS",
 * and a short list of toggles doesn't earn its own tab.
 */
export function ModulesSection() {
  const t = useTranslations('settings.modules')
  const tCommon = useTranslations('common')
  const toast = useToast()
  const router = useRouter()
  const { modules, loading, error, update } = useInstallationModules()
  const [busy, setBusy] = useState<ModuleId | null>(null)
  // Turning a module OFF removes a whole surface, and changing base currency
  // re-denominates every stored aggregate. Neither should be a stray click.
  const [confirming, setConfirming] = useState<
    | { kind: 'disable'; moduleId: ModuleId }
    | { kind: 'currency'; moduleId: ModuleId; value: string }
    | null
  >(null)

  const apply = async (moduleId: ModuleId, patch: Parameters<typeof update>[1]) => {
    setBusy(moduleId)
    try {
      await update(moduleId, patch)
      toast.success(tCommon('toast.saved'))
      // autonomy-family-mode PRP 05: `enabled`/`mode` gate what a server
      // component renders (e.g. /autonomia's catalog). Without this, an
      // already-open tab keeps showing the old module state until a manual
      // reload — router.refresh() re-runs server components with the new
      // installation_modules row, no client-side cache to bust.
      if (patch.enabled !== undefined || patch.mode !== undefined) {
        router.refresh()
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t('saveError'))
    } finally {
      setBusy(null)
      setConfirming(null)
    }
  }

  const handleToggle = (mod: ModuleState) => {
    if (mod.enabled) {
      setConfirming({ kind: 'disable', moduleId: mod.moduleId })
      return
    }
    void apply(mod.moduleId, { enabled: true })
  }

  return (
    <section className="solid-card overflow-hidden">
      <div className="px-5 py-4 border-b border-border-subtle">
        <div className="flex items-center gap-2">
          <Blocks size={16} className="text-muted" />
          <h2 className="text-sm font-semibold text-foreground/85">{t('title')}</h2>
        </div>
        <p className="text-xs text-muted/80 mt-1">{t('subtitle')}</p>
      </div>

      <div className="p-5 space-y-4">
        {loading && <p className="text-xs text-muted/60 py-2">{t('loading')}</p>}

        {error && !loading && (
          <p className="text-xs text-error py-2">{t('loadError', { error })}</p>
        )}

        {!loading && !error && modules.map((mod) => (
          <div key={mod.moduleId} className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm text-foreground/90">{t(`names.${mod.moduleId}`)}</p>
                <p className="text-xs text-muted/70 mt-0.5">{t(`descriptions.${mod.moduleId}`)}</p>
              </div>
              <button
                onClick={() => handleToggle(mod)}
                disabled={busy === mod.moduleId}
                role="switch"
                aria-checked={mod.enabled}
                aria-label={t('toggleAria', { module: t(`names.${mod.moduleId}`) })}
                className={`relative h-6 w-11 shrink-0 rounded-full transition-colors disabled:opacity-50 ${
                  mod.enabled ? 'bg-primary' : 'bg-card-hover'
                }`}
              >
                <span
                  className={`absolute top-0.5 size-5 rounded-full bg-white transition-transform ${
                    mod.enabled ? 'translate-x-[22px]' : 'translate-x-0.5'
                  }`}
                />
              </button>
            </div>

            {/* Mode select: generic across any module registered in
                MODULE_MODES (src/lib/modules.ts), not hardcoded to finances —
                the autonomy-map epic (PRP 01) is the second consumer. */}
            {mod.enabled && MODULE_MODES[mod.moduleId] && (
              <div className="grid gap-3 sm:grid-cols-2 pl-1">
                <label className="block">
                  <span className="text-xs text-muted/80">{t('fieldMode')}</span>
                  <select
                    value={mod.mode ?? MODULE_MODES[mod.moduleId]![0]}
                    disabled={busy === mod.moduleId}
                    onChange={(e) => void apply(mod.moduleId, { mode: e.target.value })}
                    className="mt-1 w-full bg-card border border-border rounded-lg px-2 py-1.5 text-sm text-foreground disabled:opacity-50"
                  >
                    {MODULE_MODES[mod.moduleId]!.map((m) => (
                      <option key={m} value={m}>{t(`modes.${m}`)}</option>
                    ))}
                  </select>
                  <span className="text-[11px] text-muted/60 mt-1 block">{t(`fieldModeHint.${mod.moduleId}`)}</span>
                </label>

                {/* Base currency is a finances-only knob — no other module
                    has computed aggregates that re-denominate. */}
                {mod.moduleId === 'finances' && (
                  <label className="block">
                    <span className="text-xs text-muted/80">{t('fieldBaseCurrency')}</span>
                    {/* El fallback tiene que ser el MISMO que usa el backend: si
                        el selector mostrara una moneda distinta de aquella en la
                        que se está calculando, Settings mentiría sobre la
                        instalación. */}
                    <select
                      value={(mod.settings.base_currency as string) ?? DEFAULT_BASE_CURRENCY}
                      disabled={busy === mod.moduleId}
                      onChange={(e) => setConfirming({ kind: 'currency', moduleId: mod.moduleId, value: e.target.value })}
                      className="mt-1 w-full bg-card border border-border rounded-lg px-2 py-1.5 text-sm text-foreground disabled:opacity-50"
                    >
                      {BASE_CURRENCIES.map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                    <span className="text-[11px] text-muted/60 mt-1 block">{t('fieldBaseCurrencyHint')}</span>
                  </label>
                )}
              </div>
            )}

            {/* autoStart is a guide-only knob (guided-tour epic PRP 04) — a
                separate block, not folded into the mode-select grid above,
                because `guide` has no entry in MODULE_MODES (it has no
                "mode" concept) so that block never renders for it. The
                first boolean-in-settings control this component renders;
                deliberately hardcoded to one moduleId rather than a
                settings-schema system for one checkbox — generalize this
                if a second module needs one. */}
            {mod.enabled && mod.moduleId === 'guide' && (
              <label className="flex items-start gap-2 pl-1">
                <input
                  type="checkbox"
                  checked={mod.settings.autoStart !== false}
                  disabled={busy === mod.moduleId}
                  onChange={(e) => void apply(mod.moduleId, { settings: { autoStart: e.target.checked } })}
                  className="mt-0.5 size-3.5 shrink-0 rounded border-border-default disabled:opacity-50"
                />
                <span className="min-w-0">
                  <span className="block text-xs text-muted/80">{t('fieldAutoStart')}</span>
                  <span className="block text-[11px] text-muted/60">{t('fieldAutoStartHint')}</span>
                </span>
              </label>
            )}
          </div>
        ))}
      </div>

      <Modal
        open={confirming !== null}
        onClose={() => setConfirming(null)}
        title={confirming?.kind === 'currency' ? t('confirmCurrencyTitle') : t('confirmDisableTitle')}
        footer={
          <>
            <button onClick={() => setConfirming(null)} className="btn-ghost text-sm">
              {tCommon('cancel')}
            </button>
            <button
              onClick={() => {
                if (!confirming) return
                if (confirming.kind === 'currency') {
                  void apply(confirming.moduleId, { settings: { base_currency: confirming.value } })
                } else {
                  void apply(confirming.moduleId, { enabled: false })
                }
              }}
              disabled={busy !== null}
              className="btn-primary text-sm inline-flex items-center gap-1.5"
            >
              {busy !== null && <Loader2 size={13} className="animate-spin" />}
              {t('confirm')}
            </button>
          </>
        }
      >
        <p className="text-sm text-foreground/80">
          {confirming?.kind === 'currency'
            ? t('confirmCurrencyBody', { currency: confirming.value })
            : t('confirmDisableBody', {
                module: confirming ? t(`names.${confirming.moduleId}`) : '',
              })}
        </p>
      </Modal>
    </section>
  )
}
