# PRP 01 — Route the job brief through the real chat handoff

> **Epic:** [autonomy-build-job-handoff](README.md) · **Fixes:** F1 (critical) +
> epic Decision 4 · **Status:** not started
> **Order:** land this **before** PRP 02 — both edit `BuildJobButton.tsx`, and
> PRP 02's rewrite assumes this one has landed.

Everything below was verified against the tree at commit `26edf47`. Line
numbers are from that commit; re-grep before editing if the file has moved.

---

## Problem statement

`src/features/autonomy/components/board/BuildJobButton.tsx:43-45`:

```ts
      const brief = buildJobBrief(job, locale)
      const encoded = encodeURIComponent(brief)
      router.push(`/chat?prefill=${encoded}`)
```

**Nothing anywhere reads `prefill`.** Confirm for yourself before starting:

```bash
grep -rn "prefill" src/          # → exactly ONE hit: the line above
```

`ChatPanel` consumes exactly one query param, `sessionId`, at
`src/features/chat/components/ChatPanel.tsx:1690`. So the brief is dropped by
the browser, the user lands on an **empty composer**, and
`src/features/autonomy/lib/job-brief.ts` (47 lines of bilingual formatting) is
dead code in production.

## The mechanism that already exists — do NOT build a second one

`src/features/chat/components/ChatPanel.tsx:545-561` already implements exactly
this feature under the name `?draft=`:

```ts
  // Deep-link AI-first (?draft=): otras superficies (ej. sala Acciones del
  // otras superficies) prellenan el input con un prompt para el agente. El owner lo
  // revisa/completa y manda — NUNCA se auto-envía.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const draft = params.get('draft')
    if (!draft) return
    setInput(draft)
    requestAnimationFrame(() => {
      const el = textareaRef.current
      if (!el) return
      el.focus()
      el.style.height = 'auto'
      el.style.height = `${Math.min(el.scrollHeight, 200)}px`
      el.setSelectionRange(el.value.length, el.value.length)
    })
  }, [])
```

It is wrapped by a shared hook, `src/shared/hooks/useAskAgent.ts` (21 lines,
reproduced in full):

```ts
'use client'

import { useCallback } from 'react'
import { useRouter } from 'next/navigation'

/**
 * AI-first conversational path: pre-fills the chat input with a draft and opens
 * the chat. It NEVER auto-sends — the chat reads `?draft=` and only sets the
 * input. Gate the buttons that use this behind owner access (the chat is
 * owner-only). This is how "mirror" surfaces hand an action to the agent instead
 * of adding operate-buttons of their own.
 */
export function useAskAgent() {
  const router = useRouter()
  return useCallback(
    (draft: string) => {
      router.push(`/chat?draft=${encodeURIComponent(draft)}`)
    },
    [router],
  )
}
```

Already used by `src/features/search/components/SearchDialog.tsx:130`. Its
"NEVER auto-sends" rule is the same hard requirement `autonomy-map` PRP 07 set
for this button.

**Do not add a `prefill` reader to `ChatPanel`.** That would leave two parallel
mechanisms for one job. Use the hook.

---

## Change 1 — `src/features/autonomy/components/board/BuildJobButton.tsx`

Three edits. Leave everything else in the file untouched (PRP 02 rewrites it).

**1a. Imports (lines 3-10).** Before:

```ts
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { useLocale } from 'next-intl'
import { PlayIcon, Loader2Icon } from 'lucide-react'
import { useAutonomyState } from '../../hooks/useAutonomyState'
import { useProjects } from '@/features/projects/hooks/useProjects'
import { buildJobBrief } from '../../lib/job-brief'
import type { Job } from '../../data'
```

After (`useRouter` removed, `useAskAgent` added):

```ts
import { useState } from 'react'
import { useLocale } from 'next-intl'
import { PlayIcon, Loader2Icon } from 'lucide-react'
import { useAutonomyState } from '../../hooks/useAutonomyState'
import { useProjects } from '@/features/projects/hooks/useProjects'
import { useAskAgent } from '@/shared/hooks/useAskAgent'
import { buildJobBrief } from '../../lib/job-brief'
import type { Job } from '../../data'
```

**1b. Hook call (line 14).** Before:

```ts
  const router = useRouter()
```

After:

```ts
  const askAgent = useAskAgent()
```

**1c. Navigation (lines 43-45).** Before:

```ts
      const brief = buildJobBrief(job, locale)
      const encoded = encodeURIComponent(brief)
      router.push(`/chat?prefill=${encoded}`)
```

After:

```ts
      askAgent(buildJobBrief(job, locale))
```

(`useAskAgent` does the `encodeURIComponent` itself — do not double-encode.)

---

## Change 2 — `src/features/autonomy/lib/job-brief.ts`

Today the brief's last content line is a bare label (line 44):

```ts
  brief += `\n**${projectLabel}** ${job.name}\n`
```

That states a fact but instructs nothing, so what the agent does next depends
entirely on which agent happens to be selected in the picker — and the drawer's
`projectStats` counter ("N open tasks", `JobDrawer.tsx:404`) and "View project"
link stay at zero in most runs, which is why the feature reads as unfinished.

**Verified tool contract** (`src/app/api/openclaw/action/route.ts:37-47`):
`create_task` takes `project` as a **project NAME**, case-insensitive, active
projects only — not a uuid. An unknown name returns an error listing the
available names. So the brief must name the project, which it already does.

**2a.** Add two labels alongside the existing ones (after line 14,
`projectLabel`), following the file's established locale-branch-at-the-top
style:

```ts
  const askLabel = isEs ? 'Qué necesito de ti' : 'What I need from you'
  const askBody = isEs
    ? `Divide este job en tareas concretas y accionables, y archívalas bajo el proyecto «${job.name}» usando la herramienta \`create_task\` con \`project: "${job.name}"\`. Si alguna parte del alcance no está clara, pregúntame antes de crearlas.`
    : `Break this job into concrete, actionable tasks and file them under the project "${job.name}" using the \`create_task\` tool with \`project: "${job.name}"\`. If any part of the scope is unclear, ask me before creating them.`
```

**2b.** Append the section. Before (lines 44-46):

```ts
  brief += `\n**${projectLabel}** ${job.name}\n`

  return brief
```

After:

```ts
  brief += `\n**${projectLabel}** ${job.name}\n`
  brief += `\n## ${askLabel}\n${askBody}\n`

  return brief
```

Keep it this short. This is a prompt the human reads and edits before sending,
not a specification.

---

## Change 3 — new test `src/features/autonomy/lib/job-brief.test.ts`

This repo runs **vitest**, Node environment, `include: ['src/**/*.test.ts']`
(see `vitest.config.ts` — pure-logic unit tests only, no jsdom/RTL). Five
suites exist today; match their style. `src/features/autonomy/lib/department-color.test.ts`
is the closest sibling — it imports `buildCatalog` from `../data` and asserts
against real catalog data rather than fixtures. Do the same.

```ts
import { describe, it, expect } from 'vitest'
import { buildCatalog } from '../data'
import { buildJobBrief } from './job-brief'

const catalog = buildCatalog('business')

describe('buildJobBrief', () => {
  for (const locale of ['es', 'en'] as const) {
    it(`renders every section for a fully-populated staged job (${locale})`, () => {
      const job = catalog
        .getJobs(locale, { presentation: 'staged' })
        .find((j) => j.replaces && j.how_to_run && j.tools.length > 0 && j.blueprint_name)
      expect(job).toBeDefined()
      const brief = buildJobBrief(job!, locale)

      expect(brief).toContain(job!.name)
      expect(brief).toContain(job!.what_it_does)
      expect(brief).toContain(job!.replaces)
      expect(brief).toContain(job!.ladder.autonomous)
      expect(brief).toContain(job!.how_to_run)
      expect(brief).toContain(job!.blueprint_name!)
      for (const tool of job!.tools) expect(brief).toContain(tool)
    })

    it(`omits absent optional sections rather than emitting empty headings (${locale})`, () => {
      const bare = catalog.getJobs(locale, { presentation: 'staged' })[0]
      const brief = buildJobBrief({ ...bare, replaces: '', how_to_run: '', tools: [], blueprint_name: null }, locale)
      expect(brief).not.toMatch(/##\s*\n/)
      expect(brief).not.toMatch(/\*\*[^*]+:\*\*\s*\n/)
    })

    it(`always closes with the task-filing instruction naming the project (${locale})`, () => {
      const job = catalog.getJobs(locale, { presentation: 'staged' })[0]
      const brief = buildJobBrief(job, locale)
      expect(brief).toContain('create_task')
      expect(brief.trimEnd().endsWith('.')).toBe(true)
      // the project name appears both as the filing target and in the instruction
      expect(brief.split(job.name).length - 1).toBeGreaterThanOrEqual(3)
    })
  }

  it('produces different prose per locale for the same job', () => {
    const es = catalog.getJob('sales--lead-capture', 'es') ?? catalog.getJobs('es')[0]
    const en = catalog.getJob(es.id, 'en')!
    expect(buildJobBrief(es, 'es')).not.toEqual(buildJobBrief(en, 'en'))
  })
})
```

**Do not** assert a full-string snapshot — the copy will be edited. Assert
structure and presence only. If `getJobs`'s filter signature differs from the
above, check `src/features/autonomy/data/index.ts` (`JobFilter` is at line 79)
and adjust; do not weaken the assertions to make it pass.

---

## Files touched

| File | Change |
|---|---|
| `src/features/autonomy/components/board/BuildJobButton.tsx` | swap `useRouter`/`?prefill=` → `useAskAgent()` |
| `src/features/autonomy/lib/job-brief.ts` | append the task-filing instruction |
| `src/features/autonomy/lib/job-brief.test.ts` | **new** |

No migration. No message-catalog change (that is PRP 03). No API change.

---

## Verification

```bash
npm run typecheck
npm run test
npm run i18n:lint
npm run build
grep -rn "prefill" src/          # must return NOTHING
grep -rn "useAskAgent" src/features/autonomy/   # must show BuildJobButton
```

## Acceptance criteria

- [ ] `grep -rn "prefill" src/` returns nothing
- [ ] `BuildJobButton` reaches the chat only via `useAskAgent()`; no `useRouter`
      import remains in that file
- [ ] Clicking "Build this job" opens `/chat` with the full brief **visible in
      the composer**, focused, cursor at the end, textarea autosized, and
      **nothing sent** — the criterion `autonomy-map` PRP 07 checked off
      without it ever being true
- [ ] The brief's last section names the project and tells the agent to call
      `create_task` with `project: "<name>"`
- [ ] `npm run typecheck` / `test` / `i18n:lint` / `build` all pass
- [ ] **Cannot be verified in this environment, state so in the PR:** a real
      model turn reading the brief and actually calling `create_task` — needs
      `ANTHROPIC_API_KEY` and a running daemon. The instruction text is covered
      by unit test, not by an agent's response. Also the browser click-through
      (both themes, both locales, mobile width) — no browser here, the same
      standing gap every autonomy epic in this repo has flagged.
