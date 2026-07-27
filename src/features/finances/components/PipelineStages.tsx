'use client'

import { useTranslations } from 'next-intl'
import { Check, X, Loader2, Circle, AlertTriangle } from 'lucide-react'
import type { FinanceDocument, FinanceDocumentStage } from '../types/finances'
import { QUEUED_STALL_MS, PROCESSING_STALL_MS } from '../hooks/useFinanceDocuments'

/**
 * Where a statement is in the pipeline (family-finance PRP 06).
 *
 * Driven entirely by PRP 02's DERIVED `stage` — no new schema, no event bus.
 *
 * The rules below exist because a progress indicator that lies is worse than
 * none: it converts "something is wrong" into "be patient".
 *
 *  - Only the CURRENT stage animates. Animating a stage that isn't running is
 *    the specific lie this component must never tell.
 *  - A failure marks the stage that BROKE (PRP 02 carries the last completed
 *    one) and shows the reason beside it. "Failed" with no location is the
 *    state users file bugs about.
 *  - "Working" and "abandoned" must look different. Past the stall thresholds
 *    the animation stops and the row says what it thinks is wrong — the sweep
 *    will reclaim it, but nobody should watch an indefinite spinner and guess.
 *  - The memory-write step is deliberately absent: it happens outside this
 *    table and isn't observable here (PRP 02). We don't render steps we can't
 *    track.
 */

const ORDER: FinanceDocumentStage[] = ['queued', 'rendering', 'extracting', 'importing', 'done']

export type StallState = 'ok' | 'queued_stalled' | 'processing_stalled'

/** Is this row taking suspiciously long for where it claims to be? */
export function stallStateOf(doc: FinanceDocument, now = Date.now()): StallState {
  const age = now - new Date(doc.updated_at).getTime()
  if (doc.status === 'uploaded' && age > QUEUED_STALL_MS) return 'queued_stalled'
  if (doc.status === 'processing' && age > PROCESSING_STALL_MS) return 'processing_stalled'
  return 'ok'
}

export function PipelineStages({ doc }: { doc: FinanceDocument }) {
  const t = useTranslations('finances.documents')
  const failed = doc.stage === 'failed'
  const stall = stallStateOf(doc)
  const currentIndex = failed
    ? ORDER.indexOf(doc.failed_after ?? 'queued')
    : ORDER.indexOf(doc.stage)

  const result = (doc.extracted?.import_result ?? null) as
    | { imported?: number; skipped_duplicates?: number }
    | null

  return (
    <div className="space-y-1.5">
      <ol className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
        {ORDER.map((stage, i) => {
          const isPast = i < currentIndex || (!failed && doc.stage === 'done')
          const isCurrent = !failed && i === currentIndex && doc.stage !== 'done'
          const isBroken = failed && i === currentIndex + 1
          return (
            <li key={stage} className="flex items-center gap-1.5">
              <span
                className={`inline-flex items-center gap-1 text-[10px] uppercase tracking-wide ${
                  isBroken ? 'text-error font-semibold'
                    : isPast ? 'text-success'
                      : isCurrent ? 'text-primary font-semibold'
                        : 'text-muted/60'
                }`}
              >
                {isBroken ? <X size={10} />
                  : isPast ? <Check size={10} />
                    // Animate ONLY while it is genuinely running.
                    : isCurrent && stall === 'ok' ? <Loader2 size={10} className="animate-spin" />
                      : isCurrent ? <AlertTriangle size={10} className="text-warning" />
                        : <Circle size={8} />}
                {t(`stage.${stage}`)}
              </span>
              {i < ORDER.length - 1 && <span className="text-muted/30 text-[10px]">›</span>}
            </li>
          )
        })}
      </ol>

      {/* Counts, only once they exist. A skipped-duplicates figure shown before
          the import ran would be a number the user can't distinguish from a
          real one. */}
      {doc.stage === 'importing' && doc.imported_count > 0 && (
        <p className="text-[11px] text-muted tabular-nums">{t('importingCount', { n: doc.imported_count })}</p>
      )}
      {doc.stage === 'done' && result && (
        <p className="text-[11px] text-muted tabular-nums">
          {/* `imported_count` is how many movements this document HAS in the
              ledger; `import_result.imported` is only what the LAST import call
              inserted. They differ after a re-run, and showing the run figure
              made a document with 3 movements read "1 imported". The count the
              user is actually asking about is the total. */}
          {t('importResult', {
            imported: doc.imported_count,
            skipped: result.skipped_duplicates ?? 0,
          })}
        </p>
      )}

      {failed && doc.error && (
        <p className="text-[11px] text-error leading-snug">{doc.error}</p>
      )}
      {stall === 'queued_stalled' && (
        <p className="text-[11px] text-warning leading-snug">{t('stalledQueued')}</p>
      )}
      {stall === 'processing_stalled' && (
        <p className="text-[11px] text-warning leading-snug">{t('stalledProcessing')}</p>
      )}
    </div>
  )
}
