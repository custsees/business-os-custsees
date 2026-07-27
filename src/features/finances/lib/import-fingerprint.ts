import { createHash } from 'node:crypto'
import { merchantKey } from './merchant-key'

/**
 * import-fingerprint.ts — the dedup key for statement-imported movements
 * (family-finance epic, PRP 03).
 *
 * Re-processing a statement must not duplicate its transactions, and two
 * statements whose periods overlap must not double-count the charges they
 * share. Both fall out of one stable fingerprint per transaction, stored on
 * `finance_movements.external_ref` behind a unique index.
 *
 * ── Why the ordinal is not optional ──
 * Without it, two genuinely separate identical transactions — the same 85-peso
 * coffee twice in one day at the same shop — produce the same fingerprint, the
 * second is dropped, and the loss is reported as a reassuring
 * "1 duplicate skipped". That is data loss disguised as correctness.
 *
 * The ordinal is the 1-based index of a row *within its group of identical
 * (date, amount, merchant) rows in the same import call*. The second coffee
 * fingerprints distinctly, while re-importing the same statement still dedups
 * perfectly, because the same statement yields the same groups in the same
 * order.
 *
 * It is computed SERVER-SIDE from the submitted batch and never accepted from
 * the caller: an agent that re-parses a PDF and reorders rows would otherwise
 * break idempotency.
 *
 * ── The constraint this places on callers ──
 * Ordinals are scoped to ONE import call, so a document's transactions must be
 * submitted in ONE call. Splitting them across calls would restart the ordinals
 * and make a continuation look like a re-send — the identical rows in the
 * second call would be skipped as duplicates. The API enforces this with a hard
 * row cap and a loud error rather than trusting the caller to know.
 */

export interface FingerprintInput {
  accountId: string
  date: string
  amount: number
  description: string | null | undefined
}

/** The group a row belongs to for ordinal assignment. Same shape as the
 *  fingerprint minus the ordinal — deliberately, so the two can't drift. */
export function fingerprintGroupKey(input: FingerprintInput): string {
  // Amount is normalized to 2 decimals so 85 and 85.00 are one group; a
  // re-parse that formats numbers differently must not create a "new" charge.
  return [input.accountId, input.date, input.amount.toFixed(2), merchantKey(input.description)].join('|')
}

export function movementFingerprint(input: FingerprintInput, ordinal: number): string {
  return createHash('sha256').update(`${fingerprintGroupKey(input)}|${ordinal}`).digest('hex')
}

/**
 * Assigns each row its 1-based ordinal within its identical-row group,
 * preserving input order. Pure, so the ordinal rule is testable on its own —
 * this is the piece whose regression silently loses transactions.
 */
export function assignOrdinals(rows: FingerprintInput[]): number[] {
  const seen = new Map<string, number>()
  return rows.map((row) => {
    const key = fingerprintGroupKey(row)
    const next = (seen.get(key) ?? 0) + 1
    seen.set(key, next)
    return next
  })
}
