'use client'
import { useEffect, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useTranslations } from 'next-intl'
import { X } from 'lucide-react'

interface ModalProps {
  open: boolean
  onClose: () => void
  title: string
  children: ReactNode
  footer?: ReactNode
}

// Shared edit-modal primitive: portal to <body>, backdrop click + Esc close,
// body scroll-lock while open, focus moves to the panel on open. Reused by
// cron job / agent edit-create flows and any future "editar" surface (PRP 15).
export function Modal({ open, onClose, title, children, footer }: ModalProps) {
  const t = useTranslations('common')
  const panelRef = useRef<HTMLDivElement>(null)
  const titleId = useRef(`modal-title-${Math.random().toString(36).slice(2)}`).current

  useEffect(() => {
    if (!open) return

    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    panelRef.current?.focus()

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKeyDown)

    return () => {
      document.body.style.overflow = previousOverflow
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open, onClose])

  if (!open) return null

  return createPortal(
    <div
      className="fixed inset-0 z-[100] bg-black/60 backdrop-blur-sm flex items-start justify-center overflow-y-auto p-4 sm:p-8"
      onClick={onClose}
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg mt-[8vh] rounded-2xl bg-card border border-border shadow-elevation-lg outline-none max-h-[80vh] flex flex-col"
      >
        <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-border-subtle shrink-0">
          <h2 id={titleId} className="text-sm font-medium text-foreground/90">{title}</h2>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-muted hover:text-foreground/85 hover:bg-card-hover transition-colors"
            aria-label={t('close')}
          >
            <X size={16} />
          </button>
        </div>
        <div className="px-4 py-3 space-y-2.5 overflow-y-auto">{children}</div>
        {footer && <div className="px-4 py-3 border-t border-border-subtle shrink-0">{footer}</div>}
      </div>
    </div>,
    document.body,
  )
}
