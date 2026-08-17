# PRP 03: Searchable term catalog + full bilingual content

> **Epic:** Guide Glossary (`guide-glossary`)
> **Status:** Not started.
> **Dependencies:** PRP 02 (core ideas view)
> **Branch:** `feat/guide-glossary-term-catalog`, from current `main`.
> **Ships:** the rest of the Glossary tab — a searchable, category-filtered
> catalog of 51 terms (post-exclusion count, see epic README) rendered
> below the 10 core ideas, full `en`/`es` content for everything this epic
> touches, and a coverage test that fails the build if any term or core
> idea is missing a locale.

---

## Goal

Complete the Glossary tab: the quick-lookup reference half, matching the
owner's screenshot — a search box, category filter pills (`All`, `Models
and providers`, `Tools`, `Platforms and infrastructure`, `Method jargon`),
and the filtered term list itself.

## Ground truth

- `src/features/deck/components/library/CatalogToolbar.tsx` is this app's
  established search+filter pattern: a controlled `<input type="search">`
  plus `ChipGroup`s (an "all" pill + per-value pills), URL-driven via a
  `use*Params` hook. `RecallView.tsx` uses the same `deck-chip-btn` idiom.
  Mirror this rather than inventing a new filter UI.
- `FinancesShell`/`CapabilitiesShell` both keep filter/tab state in the URL
  (`?period=`, `?tab=`) rather than component state — for the same
  shareable-link reason, this PRP adds `?q=` (search text) and `?cat=`
  (category id) to `/guide?tab=glossary`, read the same
  `useSearchParams`/`router.replace` way PRP 01 already established for
  `?tab=`.
- `src/features/guide/lib/anchors.test.ts` is this feature's existing
  bilingual-completeness precedent: a plain Node/vitest test (no jsdom)
  that reads `messages/en.json` and `messages/es.json` directly and asserts
  every referenced key resolves in both. This PRP adds an equivalent check
  for glossary content — either a new `src/features/guide/data/
  glossary.test.ts` or an extension of `anchors.test.ts`, whichever reads
  cleaner once written; either way it must fail loudly if a term id has no
  matching i18n entry in either locale.
- `software-dev-department`'s precedent (`AGENTS.md`): content for a large
  bilingual batch (24 jobs × 2 locales there, 51 terms + 10 core ideas × 2
  locales here) gets authored via a throwaway generation script, verified
  against the coverage test above, then discarded — not ~120 individual
  hand-written JSON edits.

## Detailed changes

### 1. Extend the data model — `src/features/guide/data/glossary.ts`

```ts
export type GlossaryCategory = 'models' | 'tools' | 'platforms' | 'jargon'

export type GlossaryTermId =
  // Models and providers (9)
  | 'llm' | 'provider' | 'model' | 'claude' | 'gpt-chatgpt' | 'gemini'
  | 'opus-sonnet' | 'other-models' | 'ai'
  // Tools (10 — Notion, "Work mode", Agent email excluded, see epic README)
  | 'claude-code' | 'codex' | 'terminal' | 'github' | 'mcp' | 'skills'
  | 'harness-tool' | 'web-search' | 'image-generator' | 'bot'
  // Platforms and infrastructure (17 — Vercel, QR, WhatsApp Business,
  // WhatsApp Business API excluded)
  | 'web' | 'database' | 'api' | 'repository' | 'deploy' | 'domain'
  | 'hosting' | 'server' | 'cloud' | 'url' | 'link' | 'browser'
  | 'desktop-app' | 'folder-directory' | 'backup' | 'web-form'
  | 'dashboard-panel'
  // Method jargon (15 — none excluded)
  | 'prompt' | 'context-window' | 'tokens' | 'memory' | 'hallucination'
  | 'iteration' | 'agent' | 'automation-workflow' | 'interview-technique'
  | 'chat' | 'session' | 'streaming' | 'template' | 'free-account'
  | 'subscription'

export interface GlossaryTermDef {
  id: GlossaryTermId
  category: GlossaryCategory
}

/** Order within each category preserves the owner's source order. */
export const GLOSSARY_TERMS: readonly GlossaryTermDef[] = [
  // ... 51 entries, category assigned per the list above
]
```

`harness-tool` (not `harness`) avoids shadowing the PRP 02 core-idea id of
the same underlying concept in this same file's scope — they're different
TS union types so there's no actual compile collision, but a distinct name
keeps the file itself unambiguous to read. Same reasoning applies to
`agent` here vs. `ConceptId`'s `agent` in `concepts.ts` — different files,
different unions, no rename needed there, just don't conflate them when
authoring i18n content (see "Known hazards" in the epic README).

### 2. Catalog UI — `src/features/guide/components/GlossaryTermsCatalog.tsx` (new)

Search input + category chip row (mirroring `CatalogToolbar`'s pattern) +
filtered term grid. All 51 terms are static, local data — filtering is a
plain client-side `.filter()`, no API call, no debounce needed at this
size.

```tsx
const CATEGORIES: readonly GlossaryCategory[] = ['models', 'tools', 'platforms', 'jargon']

// ?q= and ?cat= read/written the same way GuideShell already reads ?tab=
const filtered = GLOSSARY_TERMS.filter((term) =>
  (!activeCategory || term.category === activeCategory) &&
  (!query || t(`glossary.terms.${term.id}.name`).toLowerCase().includes(query.toLowerCase()))
)
```

Render as a grid of term cards (name + body), grouped or flat with a
category badge per card — match the screenshot's flat-list-under-category-
heading layout rather than inventing a new one.

### 3. Wire into `GlossaryView.tsx`

Append `<GlossaryTermsCatalog />` below the core-ideas grid PRP 02 built,
plus the footer CTA line (`t('glossary.footer')`).

**Footer CTA content decision (not yet settled — confirm with owner):**
the source text is "Missing a term? Write to us and we'll add it," which
names a support inbox business-os doesn't have. Proposed default: reframe
as "Missing a term? Ask your agent in Chat" (business-os's own operating
model — the agent, not a ticket queue, is how you ask for anything) rather
than building a new feedback mechanism. Confirm before authoring the final
string; this is a bigger call than the WhatsApp/"the school" word-swaps
flagged in the epic README, since it changes what the CTA actually does,
not just a factual detail.

## i18n keys

New, under `guide.glossary.*`, both `en.json` and `es.json`:

```
guide.glossary.searchPlaceholder
guide.glossary.categories.all
guide.glossary.categories.models
guide.glossary.categories.tools
guide.glossary.categories.platforms
guide.glossary.categories.jargon
guide.glossary.terms.<id>.name   × 51 ids
guide.glossary.terms.<id>.body   × 51 ids
guide.glossary.footer
```

## Verification Plan

### Automated
```bash
npm run typecheck
npm run i18n:lint
npm run test        # new glossary bilingual-coverage test must pass
npm run build
```

### Manual (requires a browser — not run in this environment)
1. Every one of the 51 terms is reachable via the "All" filter; each
   category pill shows exactly the count listed in the data model.
2. Search filters by name substring, case-insensitive, in both locales.
3. `?cat=models&q=cla` round-trips through a page reload (URL state, not
   just component state).
4. No orphaned reference to any of the 7 excluded terms anywhere in the
   shipped copy (the "Stack" intro paragraph's Vercel/Notion mention is
   the one to double check, per the epic README's flagged item 3).
5. Keyboard-operable chips and search input; visible focus states.
6. Mobile width, both themes, both locales, a `member` role session.

## Deliberately out of scope for this PRP

- A cross-tab search spanning both Concepts and Glossary — epic README's
  "Out of scope."
- Any real backend for the footer CTA beyond a static string or an
  in-app pointer.
