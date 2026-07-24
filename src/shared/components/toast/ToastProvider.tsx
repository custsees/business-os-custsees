'use client'
import { createContext, useCallback, useMemo, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useTranslations } from 'next-intl'
import { CheckCircle2, XCircle, X } from 'lucide-react'

export type ToastVariant = 'success' | 'error'

export interface ToastMessage {
  id: string
  type: ToastVariant
  text: string
}

export interface ToastContextValue {
  show: (toast: { type: ToastVariant; text: string }) => void
  success: (text: string) => void
  error: (text: string) => void
}

export const ToastContext = createContext<ToastContextValue | null>(null)

const AUTO_DISMISS_MS = 3000

function ToastItem({ toast, onDismiss }: { toast: ToastMessage; onDismiss: (id: string) => void }) {
  const t = useTranslations('common')
  const isSuccess = toast.type === 'success'
  return (
    <div
      role="status"
      aria-live="polite"
      className={`flex items-start gap-2 max-w-sm w-full rounded-xl border px-3 py-2.5 shadow-elevation-lg backdrop-blur-xl pointer-events-auto ${
        isSuccess
          ? 'bg-success/10 border-success/20 text-success'
          : 'bg-error/10 border-error/20 text-error'
      }`}
    >
      {isSuccess ? <CheckCircle2 size={16} className="shrink-0 mt-0.5" /> : <XCircle size={16} className="shrink-0 mt-0.5" />}
      <p className="text-[12px] leading-snug flex-1">{toast.text}</p>
      <button
        onClick={() => onDismiss(toast.id)}
        className="shrink-0 opacity-60 hover:opacity-100 transition-opacity"
        aria-label={t('dismiss')}
      >
        <X size={13} />
      </button>
    </div>
  )
}

// Global success/error feedback (PRP 15) — one provider mounted at the root,
// reused by every "editar/guardar" surface instead of each feature inventing
// its own inline banner.
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastMessage[]>([])
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>())

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id))
    const timer = timers.current.get(id)
    if (timer) {
      clearTimeout(timer)
      timers.current.delete(id)
    }
  }, [])

  const show = useCallback(({ type, text }: { type: ToastVariant; text: string }) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2)}`
    setToasts((prev) => [...prev, { id, type, text }])
    const timer = setTimeout(() => dismiss(id), AUTO_DISMISS_MS)
    timers.current.set(id, timer)
  }, [dismiss])

  const value = useMemo<ToastContextValue>(() => ({
    show,
    success: (text: string) => show({ type: 'success', text }),
    error: (text: string) => show({ type: 'error', text }),
  }), [show])

  return (
    <ToastContext.Provider value={value}>
      {children}
      {typeof document !== 'undefined' && createPortal(
        <div className="fixed top-4 right-4 z-[110] flex flex-col gap-2 pointer-events-none">
          {toasts.map((t) => (
            <ToastItem key={t.id} toast={t} onDismiss={dismiss} />
          ))}
        </div>,
        document.body,
      )}
    </ToastContext.Provider>
  )
}
