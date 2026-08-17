# PRP 02: Glossary tab — intro + the 10 core ideas

> **Epic:** Guide Glossary (`guide-glossary`)
> **Status:** Not started.
> **Dependencies:** PRP 01 (tab shell)
> **Branch:** `feat/guide-glossary-core-ideas`, from current `main`.
> **Ships:** `/guide?tab=glossary` — a complete, standalone-valuable primer
> (intro + ten sequential cards). The tab bar becomes visible for the first
> time (two real tabs). The searchable term catalog is PRP 03, not this one.

---

## Goal

Give `/guide` its second tab: **Glossary**, opening with the same framing
as the owner-supplied source — a one-line description of what the page is
for, then "The 10 core ideas" as ten short, sequential cards, each building
on the one before it. This is the primer half of the Glossary; the
reference half (searchable term catalog) is PRP 03.

## Ground truth

- PRP 01 leaves `GUIDE_TABS = ['concepts'] as const` in
  `src/features/guide/types/index.ts`, with `GuideShell` already rendering
  its nav conditionally on `GUIDE_TABS.length > 1`. This PRP's only shell
  change is extending that array.
- `src/features/guide/data/concepts.ts` establishes this feature's existing
  convention: **ids and structure in a `.ts` file, all prose in i18n**
  (`guide.concepts.<id>.*`). This PRP follows the identical split for
  `guide.glossary.*` — not the autonomy catalog's separate bilingual-JSON-
  file pattern (`docs/AUTONOMY-MAP.md`), which doesn't apply to this
  feature.
- Source content (owner-supplied, English) for the 10 core ideas: "AI
  answers, the agent DOES," "The brain (LLM)," "The harness," "The plugs
  (MCP)," "The recipes (skills)," "Knowing how to ask (the request),"
  "The agent's memory," "Publishing to the internet," "The agent that
  responds (WhatsApp, email, 24/7)," "Supervising the agent" — each with a
  short body paragraph already written and approved for tone; see the
  epic README's "Flagged for owner sign-off" section for the two prose
  edits needed in ideas 6 and 9 before this ships.

## Detailed changes

### 1. Data — `src/features/guide/data/glossary.ts` (new)

```ts
export type GlossaryCoreIdeaId =
  | 'ai-vs-agent'
  | 'brain'
  | 'harness'
  | 'plugs'
  | 'recipes'
  | 'request'
  | 'memory'
  | 'publishing'
  | 'always-on'
  | 'supervising'

/** Order matters — each idea is written to build on the previous one. */
export const GLOSSARY_CORE_IDEAS: readonly GlossaryCoreIdeaId[] = [
  'ai-vs-agent', 'brain', 'harness', 'plugs', 'recipes',
  'request', 'memory', 'publishing', 'always-on', 'supervising',
]
```

`GlossaryCategory`/`GlossaryTermId`/`GLOSSARY_TERMS` are added in PRP 03,
not here — this file starts scoped to exactly what this PRP needs.

### 2. Extend the tab registry — `src/features/guide/types/index.ts`

```ts
export const GUIDE_TABS = ['concepts', 'glossary'] as const
```

(`DEFAULT_GUIDE_TAB` stays `'concepts'`, per the epic's fixed decision.)
This single-line change is what makes `GuideShell`'s nav bar appear for the
first time — verify that render-conditional from PRP 01 actually fires.

### 3. View — `src/features/guide/components/GlossaryView.tsx` (new)

```tsx
<header>
  <h1>{t('glossary.title')}</h1>          {/* "Glossary" */}
  <p>{t('glossary.subtitle')}</p>          {/* the one-line description */}
</header>

<section>
  <p>{t('glossary.stackIntro')}</p>        {/* the "Stack (your toolbox)" paragraph — reworded per the epic README's flagged item 3 */}
</section>

<section>
  <h2>{t('glossary.coreIdeas.title')}</h2>
  <p>{t('glossary.coreIdeas.subtitle')}</p>
  <div className="grid gap-3 sm:grid-cols-2">
    {GLOSSARY_CORE_IDEAS.map((id, i) => (
      <article key={id}>
        <h3>{i + 1}. {t(`glossary.coreIdeas.items.${id}.title`)}</h3>
        <p>{t(`glossary.coreIdeas.items.${id}.body`)}</p>
      </article>
    ))}
  </div>
</section>
```

Matches the 2-column card grid in the owner's screenshot. No search, no
category filters, no term catalog yet — those append below this section in
PRP 03, in the same component.

### 4. Wire into the shell — `GuideShell.tsx`

```tsx
{tab === 'glossary' && <GlossaryView />}
```

Plus a real, translated label for the new tab button (`t('tabs.glossary')`
— and `t('tabs.concepts')` for the first tab's label, since the nav is
rendering for the first time in this PRP, not PRP 01).

## i18n keys

New, under `guide.*`, both `en.json` and `es.json`:

```
guide.tabs.concepts
guide.tabs.glossary
guide.glossary.title
guide.glossary.subtitle
guide.glossary.stackIntro
guide.glossary.coreIdeas.title
guide.glossary.coreIdeas.subtitle
guide.glossary.coreIdeas.items.<id>.title   × 10 ids
guide.glossary.coreIdeas.items.<id>.body    × 10 ids
```

Content for `always-on` and `request` bodies must apply the epic README's
two flagged edits (WhatsApp → Telegram; "the school's core skill" →
product-neutral phrasing) — confirm with the owner before authoring the
final copy, don't ship the source text verbatim on those two.

## Verification Plan

### Automated
```bash
npm run typecheck
npm run i18n:lint
npm run build
```

### Manual (requires a browser — not run in this environment)
1. `/guide` still lands on Concepts by default; the tab bar is now visible
   with two entries.
2. `/guide?tab=glossary` renders the intro + all 10 core ideas, in order,
   numbered 1–10.
3. Both locales render real translated copy (no missing-key fallback
   text) in both tabs.
4. Keyboard tab-through and screen-reader landmark structure on the new
   tab nav.
5. Mobile width: the 2-column card grid collapses to 1 column legibly.

## Deliberately out of scope for this PRP

- The searchable/filterable term catalog and its ~50 terms — PRP 03.
- The footer "missing a term?" CTA — introduced in PRP 03, alongside the
  content it's actually attached to in the source.
