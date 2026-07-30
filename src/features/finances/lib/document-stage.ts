import type { FinanceDocumentStage, FinanceDocumentStatus } from '../types/finances'

/**
 * Where a document is in the ingestion pipeline (family-finance epic, PRP 02).
 *
 * DERIVED from data the pipeline already writes — no stage column, no event
 * bus. Markdown present means rendering finished; period/closing balance
 * present means extraction finished; and so on.
 *
 * The memory-write step (PRP 04) is deliberately NOT a stage: it happens
 * outside this table and isn't observable here, and rendering a step we can't
 * actually track would be worse than omitting it.
 */
export interface StageInputs {
  status: FinanceDocumentStatus
  hasMarkdown: boolean
  hasPeriod: boolean
  hasImportResult: boolean
}

export function deriveStage(doc: StageInputs): FinanceDocumentStage {
  if (doc.status === 'processed') return 'done'
  if (doc.status === 'error') return 'failed'
  if (doc.status === 'uploaded') return 'queued'
  // status === 'processing': infer how far it got
  if (!doc.hasMarkdown) return 'rendering'
  if (!doc.hasPeriod) return 'extracting'
  return 'importing'
}

/**
 * For a failed document: the last stage that COMPLETED, so the UI can say
 * *where* it broke. "Failed" with no location is the state users file bugs
 * about.
 */
export function deriveFailedAfter(doc: StageInputs): FinanceDocumentStage | undefined {
  if (doc.status !== 'error') return undefined
  if (doc.hasImportResult) return 'importing'
  if (doc.hasPeriod) return 'extracting'
  if (doc.hasMarkdown) return 'rendering'
  return 'queued'
}

/**
 * Legal `status` transitions. The pipeline is agent-orchestrated: the model
 * decides which tool to call when, and the intended order lives only in a
 * skill prompt, which is guidance rather than a constraint.
 *
 * Without this guard, an agent that jumps straight to `processed` reports a
 * green "Done" over zero imported rows. Enforcing the machine server-side
 * turns that from silent data loss into a visible, actionable error.
 */
export interface TransitionCheck {
  from: FinanceDocumentStatus
  to: FinanceDocumentStatus
  /** Set once extraction has produced a period + closing balance. */
  willHavePeriod: boolean
  /** Set once an import was actually attempted (extracted.import_result). */
  willHaveImportResult: boolean
  /** Non-empty error text, required to enter `error`. */
  hasErrorText: boolean
}

export function checkTransition(c: TransitionCheck): { ok: true } | { ok: false; reason: string } {
  if (c.from === c.to) return { ok: true } // field-only update, no transition

  switch (c.to) {
    case 'processing':
      // Claim, retry, or re-run — always allowed from any state.
      return { ok: true }

    case 'processed':
      if (c.from === 'uploaded') {
        return {
          ok: false,
          reason:
            'Cannot go straight from "uploaded" to "processed": the document was never processed. ' +
            'Claim it first (set status "processing"), extract it, then import its movements.',
        }
      }
      if (!c.willHavePeriod) {
        return {
          ok: false,
          reason:
            'Cannot mark "processed" without period_start, period_end, closing_balance and currency. ' +
            'Extract the statement summary first, or set status "error" with a reason if it is unreadable.',
        }
      }
      if (!c.willHaveImportResult) {
        return {
          ok: false,
          reason:
            'Cannot mark "processed" before attempting an import. Call import_movements first — ' +
            'if the statement genuinely has no transactions, import an empty batch to record that.',
        }
      }
      return { ok: true }

    case 'error':
      if (!c.hasErrorText) {
        return { ok: false, reason: 'Setting status "error" requires a non-empty `error` explaining what failed.' }
      }
      return { ok: true }

    case 'uploaded':
      // Only the stale-claim sweep resets to uploaded (PRP 03), and it does so
      // directly rather than through this action.
      return { ok: false, reason: 'Cannot move a document back to "uploaded" through update_document.' }

    default:
      return { ok: false, reason: `Unknown status "${c.to}".` }
  }
}
