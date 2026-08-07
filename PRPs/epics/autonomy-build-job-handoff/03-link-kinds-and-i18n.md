# PRP 03 — Widen the browser's link enum; close the i18n blind spot

> **Epic:** [autonomy-build-job-handoff](README.md) · **Fixes:** F8, F7 ·
> **Status:** not started
> **Order:** Part A is fully independent. **Part B must land before PRP 02**,
> because PRP 02's rewritten `BuildJobButton` calls `t('autonomy.build.cta')` —
> next-intl **throws** on a missing key, it does not fall back silently.

Verified against commit `26edf47`.

---

# Part A — F8: `tool`/`api` links return 400 from the browser

`agent-blueprint-taxonomy` PRP 04 widened `linked_kind` to accept `tool` and
`api`. It updated **three** of the four places that validate it:

| Call site | Line | Accepts `tool`/`api`? |
|---|---|---|
| `supabase/migrations/20260805010000_autonomy_linked_kind_widen.sql` | 18 | ✅ |
| `daemon/src/agent/tools/autonomy.ts` | 56 | ✅ |
| `src/app/api/openclaw/action/route.ts` | 132 | ✅ |
| **`src/app/api/autonomy/state/route.ts`** | **109** | ❌ |

So the **agent** path works and the **human** path 400s. `LinkPicker.tsx:183`
emits `manualKind` (`'tool' | 'api'`) from the manual-entry section that same
PRP added:

```tsx
              onClick={() => onSelect(manualKind, manualRef.trim(), manualLabel.trim())}
```

which reaches `useAutonomyState.setLink` → `patch(jobId, { link })` → the narrow
zod enum → `400 {"error":"Invalid body"}` → `BoardView.tsx:98`'s
`toast.error(...)` shows the raw string.

`tsc` never caught this: the app-side type is already wide
(`AutonomyLinkedKind`, `src/features/autonomy/types/index.ts:34`), and only the
route's *local* zod enum and its *local* row interface are narrow, with nothing
structurally connecting them.

## A1 — `src/app/api/autonomy/state/route.ts`

**Import** (add to the imports at lines 1-8):

```ts
import type { AutonomyLinkedKind } from '@/features/autonomy/types'
```

`AutonomyJobState` is already imported from that module on line 8 — extend that
import rather than adding a second line.

**Row interface** (line 54). Before:

```ts
  linked_kind: 'skill' | 'agent' | 'cron' | null
```

After — reference the shared type so the next widening cannot desynchronize
this file again:

```ts
  linked_kind: AutonomyLinkedKind | null
```

**Zod enum** (line 109). Before:

```ts
  link: z.object({
    kind: z.enum(['skill', 'agent', 'cron']),
```

After — identical to the three sites that already have it:

```ts
  link: z.object({
    // 'tool'/'api' added by agent-blueprint-taxonomy PRP 04, which updated the
    // migration, the daemon tool and /api/openclaw/action but missed this
    // route — the browser's own path (autonomy-build-job-handoff F8).
    kind: z.enum(['skill', 'agent', 'cron', 'tool', 'api']),
```

## A2 — No migration

The DB constraint already permits both values. Verified,
`supabase/migrations/20260805010000_autonomy_linked_kind_widen.sql:17-18`:

```sql
  add constraint autonomy_job_state_linked_kind_check
  check (linked_kind is null or linked_kind in ('skill', 'agent', 'cron', 'tool', 'api'));
```

**Do not add a migration.**

## A3 — Message keys already exist

`autonomy.link.kind.tool` and `.api` are already present in both catalogs
(`es.json` has `"tool": "Tool"`, `"api": "Ruta de API"`). Nothing to add for
Part A.

## A4 — Known adjacent issue, deliberately NOT fixed here

`AutonomyLinkedKind` is declared **twice** — `src/features/autonomy/types/index.ts:34`
and `src/features/autonomy/hooks/useAutonomyState.ts:13` — each carrying a
comment acknowledging the duplicate. The taxonomy epic explicitly left
consolidation out of scope. Leave both; mention it in the PR. (Importing the
*types* one into the route, as A1 does, is correct — that is the canonical
declaration.)

---

# Part B — F7: hardcoded strings, and the lint that cannot see them

`src/features/autonomy/components/board/BuildJobButton.tsx:59`:

```tsx
      {locale === 'es' ? 'Construir este job' : 'Build this job'}
```

This violates AGENTS.md's i18n rule. `autonomy-map` PRP 07's own Files section
specified `src/messages/{es,en}.json — autonomy.build.*`; those keys were never
added. Confirm the gap:

```bash
node -e "const es=require('./src/messages/es.json');console.log('build' in es.autonomy)"  # → false
```

**And `npm run i18n:lint` passes anyway.** Its two passes only inspect JSX
*text nodes* (`JSX_TEXT_RE`, `scripts/i18n-lint.mjs:82`), attribute values
(`ATTR_RE`, line 87), and lone prose lines (`findLoneTextLines`, line 113). A
locale ternary inside a JSX *expression* is invisible to all three. Fixing only
the one call site would leave the detector broken for the next one.

## B1 — Add the keys

Insert a `"build"` object into the `autonomy` namespace in **both** catalogs.
`autonomy`'s existing top-level keys are: `title, root, nav, empty, blueprints,
coverage, link, board, map`. Put `build` after `board` to keep it near its
siblings. All five keys are consumed by PRP 02's rewritten component.

`src/messages/es.json`:

```json
    "build": {
      "cta": "Construir este job",
      "building": "Preparando…",
      "confirmLiveRebuild": "Este job ya está activo. Reconstruirlo lo regresa a «en desarrollo».",
      "rebuild": "Reconstruir",
      "cancel": "Cancelar"
    },
```

`src/messages/en.json`:

```json
    "build": {
      "cta": "Build this job",
      "building": "Preparing…",
      "confirmLiveRebuild": "This job is already live. Rebuilding moves it back to “in development”.",
      "rebuild": "Rebuild",
      "cancel": "Cancel"
    },
```

Both files are 2-space indented; `autonomy.*` sits at depth 2, so these lines
are at 4 spaces as shown. Keep key order identical between the two files.

## B2 — Use them

PRP 02's rewritten component already does this
(`useTranslations('autonomy.build')`, `t('cta')`, `t('building')`,
`t('confirmLiveRebuild')`, `t('rebuild')`, `t('cancel')`).

If you are landing **this PRP before PRP 02**, make the minimal edit to the
current file now so the lint rule in B3 has nothing left to flag:

```tsx
// add to imports
import { useLocale, useTranslations } from 'next-intl'
// inside the component
const t = useTranslations('autonomy.build')
// line 59
{t('cta')}
```

Keep the `useLocale()` call — `buildJobBrief(job, locale)` still needs it.

## B3 — Close the blind spot in `scripts/i18n-lint.mjs`

**This regex was dry-run against the whole tree; the numbers below are measured,
not estimated.**

Add next to the other patterns (after `ATTR_RE`, line 87):

```js
// Locale-branched string literals: `locale === 'es' ? 'Foo' : 'Bar'`. None of
// the three passes above can see these — they live inside a JSX *expression*,
// not a text node — which is exactly how BuildJobButton's label evaded this
// lint for a whole epic (autonomy-build-job-handoff F7). Deliberately strict:
// the condition must be a direct comparison OF `locale` against a locale
// literal, so `const locale = useLocale() === 'en' ? 'en' : 'es'` (8 real
// occurrences) and `value === locale ? 'bg-primary…' : '…'`
// (LanguageSwitcher's className ternary) are both correctly ignored.
const LOCALE_TERNARY_RE = /\blocale\s*===?\s*['"](?:es|en)['"]\s*\?\s*['"]([^'"\n]+)['"]\s*:\s*['"]([^'"\n]+)['"]/g
```

It has **two** capture groups, so it cannot join the `for (const re of
[JSX_TEXT_RE, ATTR_RE])` loop at line 144 (that loop only reads `m[1]`). Add a
separate pass immediately after it, inside the same `lines.forEach`:

```js
    LOCALE_TERNARY_RE.lastIndex = 0
    let lt
    while ((lt = LOCALE_TERNARY_RE.exec(line))) {
      for (const value of [lt[1], lt[2]]) {
        if (isFlaggable(value)) {
          violations.push({ file: rel, line: i + 1, value: value.trim() })
        }
      }
    }
```

### Measured impact (already run — do not re-derive)

| Pattern tried | Hits | Verdict |
|---|---|---|
| loose (`\blocale\b[^?\n]*\?`) | 10 | 1 true positive, **9 false positives** — 8 × `useLocale() === 'en' ? 'en' : 'es'` plus LanguageSwitcher's className ternary |
| loose + skip lines containing `className` | 4 | still catches LanguageSwitcher — its `className={` opens on line 32, the ternary is on line 33 |
| **strict (the one above)** | **2** | **both from `BuildJobButton.tsx:59` — zero false positives** |

So **no `ALLOWLIST_VALUES` or `ALLOWLIST_FILES` additions are needed.** After
B2 fixes line 59, the rule reports zero. If your run disagrees, do **not**
widen the allowlist to force CI green — report the discrepancy in the PR.

---

## Files touched

| File | Change |
|---|---|
| `src/app/api/autonomy/state/route.ts` | widen zod enum + row type; import `AutonomyLinkedKind` |
| `src/messages/es.json` | `autonomy.build.*` |
| `src/messages/en.json` | `autonomy.build.*` |
| `src/features/autonomy/components/board/BuildJobButton.tsx` | `t('cta')` instead of the ternary (skip if PRP 02 lands first) |
| `scripts/i18n-lint.mjs` | `LOCALE_TERNARY_RE` + its pass |

**No migration.**

---

## Verification

```bash
npm run i18n:lint    # must report zero
npm run typecheck
npm run test
npm run build
# key parity between catalogs:
node -e "
const es=require('./src/messages/es.json'), en=require('./src/messages/en.json');
const a=Object.keys(es.autonomy.build).sort(), b=Object.keys(en.autonomy.build).sort();
console.log(JSON.stringify(a)===JSON.stringify(b) ? 'build keys match' : 'MISMATCH: '+a+' vs '+b)
"
```

Regression-check the new rule by temporarily reintroducing
`locale === 'es' ? 'Hola' : 'Hello'` anywhere under `src/**/*.tsx` and
confirming `npm run i18n:lint` **fails** on it. Remove it afterwards.

## Acceptance criteria

- [ ] Linking a job to a `tool` and to an `api` from `LinkPicker`'s manual
      section both succeed (no 400) and render via `LinkedArtifact`
- [ ] Unlinking either still downgrades a `live` job to `in_development` per the
      existing rule (`route.ts:183-185`) — unchanged behavior, verify not broken
- [ ] `route.ts` imports `AutonomyLinkedKind` rather than restating the union
- [ ] **No migration was added**
- [ ] `autonomy.build.*` exists in both catalogs with identical key sets
- [ ] `BuildJobButton` contains no string literals; `grep -n "Construir\|Build this job"`
      on it returns nothing
- [ ] `i18n:lint` **fails** on a deliberately reintroduced locale ternary and
      **passes** on the real tree with zero allowlist additions
- [ ] `npm run typecheck` / `test` / `build` all pass
- [ ] **Cannot be verified in this environment, state so in the PR:** the live
      Supabase write of a `tool`/`api` `linked_kind` against the real
      constraint — no project reachable from here. The constraint text is
      verified by reading the migration.
