'use client'

import { useCallback, useRef, useState } from 'react'
import { useTranslations, useLocale } from 'next-intl'
import {
  FileText, Upload, Search, Trash2, ExternalLink, FileCode2, RefreshCw, Loader2,
} from 'lucide-react'
import { Modal } from '@/shared/components/Modal'
import { useToast } from '@/shared/components/toast'
import { useFinanceDocuments, type UploadOutcome } from '../../hooks/useFinanceDocuments'
import { PipelineStages, stallStateOf } from '../PipelineStages'
import { EmptyHint, fmt, fmtDate } from './shared'
import type { Locale } from '@/i18n/config'
import type { FinanceDocument } from '../../types/finances'

/**
 * Statements: drop PDFs in, watch them become movements (family-finance PRP 06).
 *
 * The page is a mirror — nothing here parses a PDF. Uploading writes a row and
 * pings the daemon; everything after that is the agent's, and this view just
 * reports honestly on what it finds.
 */
export function DocumentosView({ isOwner }: { isOwner: boolean }) {
  const t = useTranslations('finances.documents')
  const locale = useLocale() as Locale
  const toast = useToast()
  const docs = useFinanceDocuments()
  const inputRef = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)
  const [textDoc, setTextDoc] = useState<FinanceDocument | null>(null)
  const [confirmDelete, setConfirmDelete] = useState<FinanceDocument | null>(null)
  const [batch, setBatch] = useState<UploadOutcome[] | null>(null)
  const [retrying, setRetrying] = useState(false)

  const handleFiles = useCallback(async (fileList: FileList | File[]) => {
    const files = Array.from(fileList).filter((f) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name))
    const rejected = Array.from(fileList).length - files.length
    if (rejected > 0) toast.error(t('onlyPdf', { n: rejected }))
    if (!files.length) return
    const results = await docs.upload(files)
    setBatch(results)
    const ok = results.filter((r) => r.ok).length
    const dupes = results.filter((r) => r.duplicate).length
    // A duplicate is not a failure — the statement is already here. Saying
    // "error" for it would send the user hunting for a problem that isn't one.
    if (ok > 0) toast.success(t('uploadedN', { n: ok }))
    if (dupes > 0) toast.show({ type: 'success', text: t('duplicateN', { n: dupes }) })
    for (const r of results.filter((x) => !x.ok && !x.duplicate)) {
      toast.error(`${r.fileName}: ${r.error ?? ''}`)
    }
  }, [docs, t, toast])

  const onDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setDragging(false)
    void handleFiles(e.dataTransfer.files)
  }, [handleFiles])

  const openPdf = useCallback(async (doc: FinanceDocument) => {
    const url = await docs.openPdf(doc.id)
    if (!url) return toast.error(t('pdfFailed'))
    // Opened, never logged or rendered: a signed URL is a bearer capability.
    window.open(url, '_blank', 'noopener,noreferrer')
  }, [docs, t, toast])

  const openText = useCallback(async (doc: FinanceDocument) => {
    const full = await docs.readText(doc.id)
    if (!full) return toast.error(t('textFailed'))
    setTextDoc(full)
  }, [docs, t, toast])

  const doRetry = useCallback(async () => {
    setRetrying(true)
    const ok = await docs.retry()
    setRetrying(false)
    if (ok) toast.success(t('retryQueued'))
    else toast.error(t('retryFailed'))
  }, [docs, t, toast])

  const doDelete = useCallback(async () => {
    if (!confirmDelete) return
    const res = await docs.remove(confirmDelete.id)
    setConfirmDelete(null)
    if (res.ok) toast.success(t('deleted', { file: confirmDelete.file_name, n: res.deleted }))
    else toast.error(res.error ?? t('deleteFailed'))
  }, [confirmDelete, docs, t, toast])

  const anyPending = docs.documents.some((d) => d.status === 'uploaded' || d.status === 'processing')

  return (
    <div className="space-y-4">
      {/* Dropzone. On touch it's simply a big tap target — no drag affordance
          promised where drag doesn't exist. */}
      <div
        onDragOver={(e) => { e.preventDefault(); setDragging(true) }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        onClick={() => inputRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') inputRef.current?.click() }}
        className={`rounded-2xl border-2 border-dashed p-6 text-center cursor-pointer transition-colors ${
          dragging ? 'border-primary bg-primary/5' : 'border-border-subtle hover:border-primary/50'
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept="application/pdf,.pdf"
          multiple
          className="hidden"
          onChange={(e) => { void handleFiles(e.target.files ?? []); e.target.value = '' }}
        />
        {docs.uploading
          ? <Loader2 size={22} className="mx-auto text-primary animate-spin" />
          : <Upload size={22} className="mx-auto text-muted" />}
        <p className="text-sm font-medium mt-2">{docs.uploading ? t('uploading') : t('dropTitle')}</p>
        <p className="text-[11px] text-muted mt-1 max-w-md mx-auto leading-snug">{t('dropBody')}</p>
      </div>

      {/* Batch summary: what actually changed, failures named rather than
          folded into a success line. */}
      {batch && batch.length > 1 && (
        <div className="rounded-xl border border-border-subtle p-3 text-xs space-y-1">
          <p className="font-medium">{t('batchTitle', { n: batch.length })}</p>
          <p className="text-muted">
            {t('batchCounts', {
              ok: batch.filter((b) => b.ok).length,
              dupes: batch.filter((b) => b.duplicate).length,
              failed: batch.filter((b) => !b.ok && !b.duplicate).length,
            })}
          </p>
          {batch.filter((b) => !b.ok && !b.duplicate).map((b) => (
            <p key={b.fileName} className="text-error">· {b.fileName}: {b.error}</p>
          ))}
          <button onClick={() => setBatch(null)} className="text-[11px] text-muted underline">{t('dismiss')}</button>
        </div>
      )}

      <div className="flex items-center gap-2 flex-wrap">
        <div className="relative flex-1 min-w-[200px]">
          <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted" />
          <input
            value={docs.query}
            onChange={(e) => docs.setQuery(e.target.value)}
            placeholder={t('searchPlaceholder')}
            className="w-full rounded-lg bg-card border border-border-subtle pl-8 pr-3 py-1.5 text-xs"
          />
        </div>
        {anyPending && (
          <button
            onClick={doRetry}
            disabled={retrying}
            className="nav-item text-xs border border-border-subtle px-3 py-1.5 rounded-lg shrink-0"
            title={t('retryHint')}
          >
            <RefreshCw size={13} className={retrying ? 'animate-spin' : ''} /> {t('retry')}
          </button>
        )}
      </div>

      {docs.loading && <div className="h-24 rounded-2xl bg-card animate-pulse" />}
      {!docs.loading && docs.documents.length === 0 && (
        <EmptyHint
          title={docs.query ? t('noMatches') : t('emptyTitle')}
          body={docs.query ? t('noMatchesBody') : t('emptyBody')}
        />
      )}

      <div className="space-y-2">
        {docs.documents.map((doc) => (
          <DocumentRow
            key={doc.id}
            doc={doc}
            locale={locale}
            isOwner={isOwner}
            onOpenPdf={() => void openPdf(doc)}
            onOpenText={() => void openText(doc)}
            onDelete={() => setConfirmDelete(doc)}
          />
        ))}
      </div>

      {/* The rendition, labelled as such — the PDF stays one click away. */}
      <Modal open={!!textDoc} onClose={() => setTextDoc(null)} title={textDoc?.file_name ?? ''}>
        <div className="space-y-2">
          <p className="text-[11px] text-warning leading-snug">{t('renditionWarning')}</p>
          <pre className="max-h-[60vh] overflow-auto rounded-lg bg-card p-3 text-[11px] leading-relaxed whitespace-pre-wrap font-mono">
            {textDoc?.markdown ?? t('noText')}
          </pre>
          <button
            onClick={() => textDoc && void openPdf(textDoc)}
            className="nav-item text-xs border border-border-subtle px-3 py-1.5 rounded-lg"
          >
            <ExternalLink size={13} /> {t('openPdf')}
          </button>
        </div>
      </Modal>

      {/* Deleting a statement destroys ledger rows. The count is stated by
          number, because "and its movements" is not something a person can
          weigh. */}
      <Modal
        open={!!confirmDelete}
        onClose={() => setConfirmDelete(null)}
        title={t('deleteTitle')}
        footer={
          <div className="flex gap-2 justify-end">
            <button onClick={() => setConfirmDelete(null)} className="nav-item text-xs border border-border-subtle px-3 py-1.5 rounded-lg">
              {t('cancel')}
            </button>
            <button onClick={() => void doDelete()} className="nav-item text-xs border border-error/40 text-error px-3 py-1.5 rounded-lg">
              <Trash2 size={13} /> {t('deleteConfirm')}
            </button>
          </div>
        }
      >
        <p className="text-sm leading-snug">
          {t('deleteBody', {
            file: confirmDelete?.file_name ?? '',
            n: confirmDelete?.imported_count ?? 0,
          })}
        </p>
      </Modal>
    </div>
  )
}

function DocumentRow({ doc, locale, isOwner, onOpenPdf, onOpenText, onDelete }: {
  doc: FinanceDocument
  locale: Locale
  isOwner: boolean
  onOpenPdf: () => void
  onOpenText: () => void
  onDelete: () => void
}) {
  const t = useTranslations('finances.documents')
  const stall = stallStateOf(doc)
  return (
    <div className="titanium-panel rounded-2xl p-3 space-y-2">
      <div className="flex items-start gap-2.5">
        <FileText size={15} className={`shrink-0 mt-0.5 ${doc.status === 'error' ? 'text-error' : 'text-muted'}`} />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium truncate">{doc.file_name}</p>
          <p className="text-[11px] text-muted">
            {doc.account_name ?? t('noAccount')}
            {doc.period_start && doc.period_end && ` · ${fmtDate(doc.period_start, locale)}–${fmtDate(doc.period_end, locale)}`}
            {doc.closing_balance != null && doc.currency && ` · ${fmt(doc.closing_balance, locale, doc.currency)} ${doc.currency}`}
            {doc.account_last4 && ` · ••••${doc.account_last4}`}
          </p>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {doc.has_markdown && (
            <button onClick={onOpenText} className="nav-item text-[11px] px-2 py-1 rounded-lg" title={t('viewText')}>
              <FileCode2 size={13} />
            </button>
          )}
          <button onClick={onOpenPdf} className="nav-item text-[11px] px-2 py-1 rounded-lg" title={t('openPdf')}>
            <ExternalLink size={13} />
          </button>
          {/* Owner only: deleting a statement retracts recorded history. */}
          {isOwner && (
            <button onClick={onDelete} className="nav-item text-[11px] px-2 py-1 rounded-lg text-error" title={t('delete')}>
              <Trash2 size={13} />
            </button>
          )}
        </div>
      </div>
      <PipelineStages doc={doc} />
      {stall !== 'ok' && (
        <p className="text-[10px] text-muted">{t('stalledHint')}</p>
      )}
    </div>
  )
}
