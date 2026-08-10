#!/usr/bin/env node
// i18n regression guard — simple regex scan over src/**/*.tsx for hardcoded
// display text that should be flowing through next-intl's t()/t.rich() instead.
// This is deliberately NOT a full JSX/TS parser: it is a fast, greppable check
// meant to catch NEW hardcoded strings introduced after the i18n migration
// (PRPs/completed/epics/i18n/02-string-externalization.md), not to prove a file is 100%
// clean. Expect some false positives on acronyms/technical tokens — extend
// ALLOWLIST_VALUES or ALLOWLIST_FILES below when a flagged string is
// genuinely not translatable, rather than loosening the core patterns.

import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'

const ROOT = join(import.meta.dirname, '..')
const SRC = join(ROOT, 'src')

const SKIP_DIRS = new Set(['node_modules', '.next', 'dist', 'build', 'standalone'])

// Files that are legitimately exempt from this pass: surfaces genuinely out of
// scope for the i18n epic's first sweep (PRP-02 covered Chat, Board, Calendar,
// Finances, Brain, Ops, Settings, Auth only) — Canvas/Draw3, the Command
// Center voice HUD, Notifications, the global Search dialog, and shared
// Header/RuntimeStatusPill/KeyboardShortcutsHelp. Remove an entry here once
// its surface gets its own migration pass.
const ALLOWLIST_FILES = [
  'src/app/(main)/draw3/page.tsx',
  'src/features/draw/',
  'src/features/draw3/',
  'src/features/command-center/',
  'src/features/notifications/components/NotificationBell.tsx',
  'src/features/search/components/SearchDialog.tsx',
  'src/shared/components/Header.tsx',
  'src/shared/components/KeyboardShortcutsHelp.tsx',
  'src/shared/components/RuntimeStatusPill.tsx',
]

// Literal values that are never worth wrapping in t() — acronyms, units,
// brand/magic-word tokens, or punctuation-only content that reads the same in
// any locale. Keep this list short; prefer fixing the source over growing it.
const ALLOWLIST_VALUES = new Set([
  'ID', 'URL', 'API', 'OK', 'PDF', 'CSV', 'JSON', 'SDK', 'UI', 'AI',
  'PNG', 'JPEG', 'JPG', 'WebP', 'HTTP', 'HTTPS', 'MXN', 'USD', 'EUR',
  'TZ', 'PWA', 'CLI', 'SQL', 'iOS',
  'business-os-new', 'ULTRACODE', 'ULTRATHINK',
  'price-scout', 'my-custom-skill', 'general', 'Todoist', 'TODOIST_API_TOKEN', 'Telegram',
])

// Fragments of TypeScript syntax that a plain "look for text between > and <"
// scan mistakes for JSX text — arrow-function types, generics, ternaries with
// inline JSX, and JS operators. Reject rather than trying to parse JSX for real.
const CODE_LIKE_RE = /=>|===|!==|>=|<=|&&|\|\||[(){}[\];]|^[)\]:,.=]|[:=]\s*$|\s:\s/
const HTML_ENTITY_RE = /^&[a-zA-Z]+;$/

/** @param {string} dir */
function* walk(dir) {
  for (const entry of readdirSync(dir)) {
    if (SKIP_DIRS.has(entry)) continue
    const full = join(dir, entry)
    const stat = statSync(full)
    if (stat.isDirectory()) {
      yield* walk(full)
    } else if (entry.endsWith('.tsx')) {
      yield full
    }
  }
}

// JSX text node: content directly between `>` and `<` with no braces (so
// `{expr}` and mixed `text {expr}` nodes are skipped — see script header).
// The `(?<!=)` excludes the `>` half of a `=>` arrow, the single biggest
// source of false positives from TS arrow-function type annotations.
// Deliberately single-line only — an earlier attempt to let this span lines
// (matching `\n` inside the character class) turned out worse than the blind
// spot it fixed: `>` closes just as often on a generic (`useRef<Foo>`) or a
// self-closing tag (`/>`) as on a real JSX open tag, and allowing the capture
// to cross line boundaries let those unrelated `>`s bridge to a `<` many
// lines away, swallowing whole statements as fake "JSX text" — and excluding
// self-closing `/>` specifically to dodge that broke the very common
// same-line `<Icon /> Label</h3>` pattern the original regex relied on.
// Multi-line JSX text (PLAN/DEV/LIVE-shaped: a bare word alone on its own
// line) is instead caught by the second, much narrower pass below.
const JSX_TEXT_RE = /(?<!=)>([^<>{}\n]+)</g

// Plain string-literal attribute values for the handful of attrs that are
// almost always user-visible copy. Deliberately excludes className, href,
// id, data-*, style, etc.
const ATTR_RE = /\b(?:placeholder|title|aria-label|alt)=["']([^"'{}\n]+)["']/g

// Locale-branched string literals: `locale === 'es' ? 'Foo' : 'Bar'`. None of
// the passes above can see these — they live inside a JSX *expression*, not a
// text node — which is exactly how BuildJobButton's label evaded this lint
// for a whole epic (autonomy-build-job-handoff F7). Deliberately strict: the
// condition must be a direct comparison OF `locale` against a locale literal,
// so `const locale = useLocale() === 'en' ? 'en' : 'es'` and
// `value === locale ? 'bg-primary…' : '…'` (LanguageSwitcher's className
// ternary) are both correctly ignored — dry-run against the whole tree: 2
// hits, both the real bug, zero false positives.
const LOCALE_TERNARY_RE = /\blocale\s*===?\s*['"](?:es|en)['"]\s*\?\s*['"]([^'"\n]+)['"]\s*:\s*['"]([^'"\n]+)['"]/g

const HAS_LETTERS_RE = /[a-zA-Z]{2,}/

/** @param {string} value */
function isFlaggable(value) {
  const trimmed = value.trim()
  if (!trimmed) return false
  if (!HAS_LETTERS_RE.test(trimmed)) return false
  if (ALLOWLIST_VALUES.has(trimmed)) return false
  if (HTML_ENTITY_RE.test(trimmed)) return false
  if (CODE_LIKE_RE.test(trimmed)) return false
  // Skip pure interpolation leftovers, template artifacts, whitespace runs.
  if (/^[\s·•\-–—:/|.,()[\]{}%$#@!?'"0-9]*$/.test(trimmed)) return false
  return true
}

/**
 * Second pass: a lone line of plain text sandwiched between a line ending in
 * `>` and a (later, possibly non-adjacent across blank lines) line starting
 * with `<` — exactly the shape a per-line scan misses (JSX text that got its
 * own line rather than sharing one with its tags), and narrow enough not to
 * reopen the cross-statement bridging problem above: the candidate line
 * itself must contain no `<`, `>`, `{`, or `}` at all, so it can never be
 * code, only prose that happens to sit alone.
 */
function findLoneTextLines(lines) {
  const hits = []
  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim()
    if (!trimmed || trimmed.startsWith('//') || trimmed.startsWith('*')) continue
    if (/[<>{}]/.test(trimmed)) continue

    let p = i - 1
    while (p >= 0 && lines[p].trim() === '') p--
    if (p < 0 || !lines[p].trim().endsWith('>')) continue

    let n = i + 1
    while (n < lines.length && lines[n].trim() === '') n++
    if (n >= lines.length || !lines[n].trim().startsWith('<')) continue

    hits.push({ line: i + 1, value: trimmed })
  }
  return hits
}

let violations = []

for (const file of walk(SRC)) {
  const rel = relative(ROOT, file).replace(/\\/g, '/')
  if (ALLOWLIST_FILES.some((f) => (f.endsWith('/') ? rel.includes(f) : rel.endsWith(f)))) continue

  const lines = readFileSync(file, 'utf8').split('\n')
  lines.forEach((line, i) => {
    const trimmedLine = line.trim()
    if (trimmedLine.startsWith('//') || trimmedLine.startsWith('*')) return

    for (const re of [JSX_TEXT_RE, ATTR_RE]) {
      re.lastIndex = 0
      let m
      while ((m = re.exec(line))) {
        const value = m[1]
        if (isFlaggable(value)) {
          violations.push({ file: rel, line: i + 1, value: value.trim() })
        }
      }
    }

    LOCALE_TERNARY_RE.lastIndex = 0
    let lt
    while ((lt = LOCALE_TERNARY_RE.exec(line))) {
      for (const value of [lt[1], lt[2]]) {
        if (isFlaggable(value)) {
          violations.push({ file: rel, line: i + 1, value: value.trim() })
        }
      }
    }
  })

  for (const hit of findLoneTextLines(lines)) {
    if (isFlaggable(hit.value)) {
      violations.push({ file: rel, line: hit.line, value: hit.value })
    }
  }
}

if (violations.length === 0) {
  console.log('i18n-lint: no hardcoded strings found.')
  process.exit(0)
}

console.error(`i18n-lint: ${violations.length} possible hardcoded string(s) found:\n`)
for (const v of violations) {
  console.error(`  ${v.file}:${v.line}  "${v.value}"`)
}
console.error('\nIf a flagged string is genuinely not translatable (an acronym, a')
console.error('unit, example/placeholder data), add it to ALLOWLIST_VALUES or')
console.error('ALLOWLIST_FILES in scripts/i18n-lint.mjs. Otherwise wrap it in t().')
process.exit(1)
