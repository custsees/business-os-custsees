'use client'

import { useCallback, type ComponentProps } from 'react'
import { NextIntlClientProvider } from 'next-intl'

type AppIntlProviderProps = ComponentProps<typeof NextIntlClientProvider>

/**
 * A client-side route can briefly combine a new feature chunk with the root
 * layout's older message payload after an update. Recover once instead of
 * rendering internal i18n keys to the operator.
 */
function recoverFromMessageSkew(missingMessage: string) {
  if (typeof window === 'undefined') return

  // A development HMR update can introduce several message keys over the
  // lifetime of one browser session. Remembering one recovery for the entire
  // session leaves later updates exposed as raw keys. Scope the guard to the
  // reported missing message: each skew gets one safe refresh, while a truly
  // absent key still cannot cause a reload loop.
  const recoveryKey = `i18n-message-skew-reloaded:${encodeURIComponent(missingMessage)}`
  try {
    if (sessionStorage.getItem(recoveryKey) === '1') return
    sessionStorage.setItem(recoveryKey, '1')
  } catch {
    // Private browsing can block storage. A single best-effort reload is
    // still preferable to exposing untranslated internal keys.
  }

  navigator.serviceWorker?.controller?.postMessage({ type: 'CLEAR_PAGES_CACHE' })
  window.setTimeout(() => window.location.reload(), 100)
}

export function AppIntlProvider({ children, ...props }: AppIntlProviderProps) {
  const onError = useCallback((error: { code?: string; message?: string }) => {
    if (error.code === 'MISSING_MESSAGE') recoverFromMessageSkew(error.message ?? 'unknown')
    console.error(error)
  }, [])

  return (
    <NextIntlClientProvider {...props} onError={onError}>
      {children}
    </NextIntlClientProvider>
  )
}
