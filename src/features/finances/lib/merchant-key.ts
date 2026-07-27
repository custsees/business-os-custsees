/**
 * merchant-key.ts — the ONE normalizer that turns a statement line's raw
 * description into the merchant behind it (family-finance epic, PRP 03).
 *
 * It has two callers and they must never disagree:
 *
 *   1. The import dedup fingerprint
 *      (`sha256(account|date|amount|merchantKey|ordinal)`).
 *   2. The categorization rules table (`finance_category_rules.merchant_key`).
 *
 * If those two used different normalizers, a merchant could dedup as one thing
 * and categorize as another — the sort of divergence that produces plausible
 * wrong numbers rather than an error. Hence: pure, dependency-free, unit-tested,
 * and imported by both.
 *
 * What it strips, and why each one matters for BOTH jobs:
 *   - case and accents        → "CAFÉ" and "cafe" are one merchant
 *   - dates inside the line   → "OXXO 12/03" recurs monthly with a new date
 *   - masked card fragments   → "****1234" changes when a card is reissued
 *   - store / reference codes → "STARBUCKS #1234" is still Starbucks
 *   - punctuation, whitespace → cosmetic differences between statements
 *
 * What it deliberately does NOT do: stem, translate, fuzzy-match, or strip
 * words it thinks are noise. Every one of those would merge merchants that are
 * actually distinct, and a wrong merge is silent — it shows up months later as
 * a category total that makes no sense.
 */

/** Longest key we will ever produce. Long enough to keep merchants distinct,
 *  short enough that a pathological description can't become the key. */
const MAX_KEY_LENGTH = 80

/** Reference/authorization codes: a token mixing letters and 4+ digits. */
const REFERENCE_TOKEN = /^[a-z]{0,4}\d{4,}[a-z0-9]*$/

function stripAccents(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
}

/**
 * Raw statement description → stable merchant key.
 *
 * Never returns an empty string for non-empty input: if normalization would
 * strip everything (a line that is nothing but a reference number), it falls
 * back to the flattened raw text. An empty key would collapse every such row
 * onto one merchant — the exact failure this function exists to prevent.
 */
export function merchantKey(raw: string | null | undefined): string {
  if (!raw) return ''
  const lowered = stripAccents(String(raw)).toLowerCase()

  const cleaned = lowered
    // Dates in the forms statements actually use: 12/03, 12-03-2026, 2026-03-12.
    .replace(/\b\d{4}[/-]\d{1,2}[/-]\d{1,2}\b/g, ' ')
    .replace(/\b\d{1,2}[/-]\d{1,2}(?:[/-]\d{2,4})?\b/g, ' ')
    // Masked card fragments: ****1234, xxxx1234, ••••1234, x-1234.
    .replace(/[*x•·]{2,}[\s-]*\d{2,6}/g, ' ')
    // Store / reference markers: "#1234", "no. 5567", "ref 889900".
    .replace(/#\s*\w+/g, ' ')
    .replace(/\b(?:no|num|nro|ref|folio|aut|auth)\.?\s*\d+/g, ' ')
    // Authorization codes glued on with an asterisk: "amzn mktp mx*2h34fg".
    .replace(/\*\S+/g, ' ')
    // Everything that isn't a letter, digit or space becomes a separator.
    .replace(/[^a-z0-9]+/g, ' ')

  const kept = cleaned
    .split(' ')
    .filter((token) => {
      if (!token) return false
      // Standalone digit runs of 3+ are store numbers, terminal ids, folios.
      // Two digits survive: "7 eleven", "oxxo 24", "farmacia 24 hrs".
      if (/^\d{3,}$/.test(token)) return false
      if (REFERENCE_TOKEN.test(token)) return false
      return true
    })
    .join(' ')
    .trim()

  const key = kept || lowered.replace(/[^a-z0-9]+/g, ' ').trim()
  return key.slice(0, MAX_KEY_LENGTH)
}

/**
 * A human-readable label for a merchant key, for the rules UI and for agent
 * output. Title-cases the key; callers may override with something better.
 */
export function merchantDisplayName(key: string): string {
  return key
    .split(' ')
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ')
}
