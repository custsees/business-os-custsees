#!/usr/bin/env node
// i18n regression guard — simple regex scan over src/**/*.tsx for hardcoded
// display text that should be flowing through next-intl's t()/t.rich() instead.
// This is deliberately NOT a full JSX/TS parser: it is a fast, greppable check
// meant to catch NEW hardcoded strings introduced after the i18n migration
// (PRPs/epics/i18n/02-string-externalization.md), not to prove a file is 100%
// clean. Expect some false positives on acronyms/technical tokens — extend
// ALLOWLIST_VALUES or ALLOWLIST_FILES below when a flagged string is
// genuinely not translatable, rather than loosening the core patterns.

import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'

const ROOT = join(import.meta.dirname, '..')
const SRC = join(ROOT, 'src')

const SKIP_DIRS = new Set(['node_modules', '.next', 'dist', 'build', 'standalone'])

// Files that are legitimately exempt from this pass. Two categories:
//  1. Confirmed dead code (not imported anywhere) — CalendarGrid/CalendarHeader,
//     see PRPs/epics/i18n/02-string-externalization.md.
//  2. Surfaces genuinely out of scope for the i18n epic's first sweep (PRP-02
//     covered Chat, Board, Calendar, Finances, Brain, Ops, Settings, Auth only)
//     — Canvas/Draw3, the Command Center voice HUD, Notifications, the global
//     Search dialog, and shared Header/RuntimeStatusPill/KeyboardShortcutsHelp.
//     Remove an entry here once its surface gets its own migration pass.
const ALLOWLIST_FILES = [
  'src/features/calendar/components/CalendarGrid.tsx',
  'src/features/calendar/components/CalendarHeader.tsx',
  'src/app/(main)/draw3/page.tsx',
  'src/features/draw/',
  'src/features/draw3/',
  'src/features/command-center/',
  'src/features/conversations/',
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
const JSX_TEXT_RE = /(?<!=)>([^<>{}\n]+)</g

// Plain string-literal attribute values for the handful of attrs that are
// almost always user-visible copy. Deliberately excludes className, href,
// id, data-*, style, etc.
const ATTR_RE = /\b(?:placeholder|title|aria-label|alt)=["']([^"'{}\n]+)["']/g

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
  })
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
