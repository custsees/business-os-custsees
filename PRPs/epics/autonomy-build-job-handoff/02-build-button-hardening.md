# PRP 02 — Harden the Build button: atomic projects, honest status, real errors

> **Epic:** [autonomy-build-job-handoff](README.md) · **Fixes:** F2, F3, F4, F6
> (and removes the button's exposure to F5) · **Status:** not started
> **Order:** land **after** PRP 01. Both edit `BuildJobButton.tsx`; the final
> file below assumes PRP 01's `useAskAgent()` swap is already in.

Verified against commit `26edf47`. Re-grep line numbers before editing.

---

## Problems being fixed

**F3 — duplicate projects.** `BuildJobButton.tsx:22-29`:

```ts
      let projectId = projects.find((p) => p.name === job.name)?.id

      if (!projectId) {
        const out = await create({ name: job.name })
        if (out.ok && out.project) {
          projectId = out.project.id
        }
      }
```

`projects` comes from `useProjects()`, which starts `[]` and populates after
`GET /api/projects` resolves (`useProjects.ts:32-50`). The button is enabled the
whole time. Click promptly after opening the drawer → `find` returns undefined →
a **second** project with the same name. It also matches **closed** projects
(`projects` is unfiltered; `useProjects` exposes `active`/`closed` separately at
lines 127-128 and this code uses neither), and breaks entirely if the project is
renamed. `autonomy-map` PRP 07 specified checking
`autonomy_job_state.project_id` **on the state row**; matching on name instead
is the direct cause of its own *"run it twice — the second run must not create a
duplicate"* criterion not holding.

**F2 — silent demotion.** `BuildJobButton.tsx:36` sends `status: 'in_development'`
unconditionally. A `live` job with linked evidence is downgraded, a `status`
event is written to `autonomy_job_events`
(`src/app/api/autonomy/state/route.ts:205-206`), and the board's headline
progress drops. No confirmation.

**F4 — swallowed errors.** `BuildJobButton.tsx:31-39` never checks `res.ok`;
line 26's `out.ok === false` silently leaves `projectId` undefined; there is no
`catch`. 403 / 404 / 422 / 500 all end identically — `router.push` runs anyway.
Every *other* mutation in this drawer surfaces `toast.error` via
`BoardView.tsx:75-109`.

**F6 — offered on always-on jobs.** `JobDrawer.tsx:111` computes
`showStagedSections = !isAlwaysOn`, but line 398 renders the button **outside**
that guard. Always-on jobs are the human edge by definition — the catalog
validator enforces `autonomy: 'manual'` and `blueprint: null` on every one
(`scripts/validate-autonomy-catalog.mjs:152`).

---

## Verified schema facts (do not re-derive, do not "confirm" — these are settled)

- `autonomy_job_state.job_id` is the **primary key**, alone
  (`supabase/migrations/20260801000000_autonomy_map.sql:24`). The later
  `catalog` column is explicitly **not** part of it — see
  `20260804000000_autonomy_catalog_scope.sql:13-16`: *"`catalog` is NOT part of
  the primary key: job_id is already globally unique across both catalogs by
  construction."* So the existing `upsert(row, { onConflict: 'job_id' })` at
  `route.ts:237` is correct and needs no change.
- `autonomy_job_state.project_id` is `uuid references public.projects(id) on
  delete set null` (migration line 32) — a deleted project nulls the link
  rather than orphaning it.
- **No migration is needed for this PRP.**

---

## Change 1 — new `src/features/projects/lib/ensure-project.ts`

Server-only helper. Create the `lib/` directory (the feature currently has
`components/`, `hooks/`, `palette.ts`).

```ts
import type { createServiceClient } from '@/lib/supabase/service'
import { PROJECT_COLOR_HEXES } from '../palette'

type ServiceClient = ReturnType<typeof createServiceClient>

export interface EnsureProjectResult {
  projectId: string | null
  created: boolean
  error?: string
}

/**
 * Find-or-create the project a job's work is filed under
 * (autonomy-build-job-handoff PRP 02).
 *
 * Keyed on the caller's stored project id, NOT on the project name: name
 * matching was the old client-side approach and it duplicated on a cold load,
 * broke on rename, and happily reused a closed project. An existing id is
 * reused only when that row still exists AND is active — a closed project
 * yields a fresh one rather than silently filing new work into a closed bucket.
 */
export async function ensureProjectForName(
  service: ServiceClient,
  name: string,
  existingProjectId: string | null,
): Promise<EnsureProjectResult> {
  if (existingProjectId) {
    const { data } = await service
      .from('projects')
      .select('id, status')
      .eq('id', existingProjectId)
      .maybeSingle()
    if (data && data.status === 'active') {
      return { projectId: data.id, created: false }
    }
  }

  // Palette rotation mirrors handleCreateProject
  // (src/app/api/openclaw/action/route.ts:404-412).
  const { count } = await service
    .from('projects')
    .select('id', { count: 'exact', head: true })
    .eq('status', 'active')
  const idx = (count ?? 0) % PROJECT_COLOR_HEXES.length

  const { data: project, error } = await service
    .from('projects')
    .insert({ name, color: PROJECT_COLOR_HEXES[idx], position: count ?? 0 })
    .select('id')
    .single()

  if (error || !project) {
    return { projectId: null, created: false, error: error?.message ?? 'Failed to create project' }
  }
  return { projectId: project.id, created: true }
}
```

### Deliberately NOT refactoring `handleCreateProject`

An earlier draft of this epic said to extract the shared palette rotation out of
`handleCreateProject` (`src/app/api/openclaw/action/route.ts:400-424`).
**Don't.** That function has a different contract — it honors an explicit
caller-supplied `color` when valid, returns the full `{id, name, color, status}`
row, and does no find-or-create at all. Refactoring it to fit this helper would
change a working agent-facing path for the sake of five deduplicated lines.
Leave it; note the near-duplication in the PR description.

---

## Change 2 — new `src/features/autonomy/lib/build-status.ts`

Pure function so the demotion guard is unit-testable without a DOM.

```ts
import type { AutonomyStatus } from '../types'

export interface BuildStatusDecision {
  /** Status to send in the PATCH. Omitted entirely when nothing should change,
   * so no redundant autonomy_job_events row is written. */
  status?: 'in_development'
  /** True when this transition would DEMOTE a live job — the caller must get
   * an explicit human confirm first (autonomy-build-job-handoff F2). */
  needsConfirm: boolean
}

/** "Build this job" only ever RAISES status on its own. */
export function nextStatusForBuild(current: AutonomyStatus): BuildStatusDecision {
  switch (current) {
    case 'not_started':
      return { status: 'in_development', needsConfirm: false }
    case 'in_development':
      return { needsConfirm: false }
    case 'live':
      return { status: 'in_development', needsConfirm: true }
  }
}
```

---

## Change 3 — `src/app/api/autonomy/state/route.ts`

**3a. Import** (add below the existing imports, lines 1-8):

```ts
import { ensureProjectForName } from '@/features/projects/lib/ensure-project'
```

**3b. Zod schema** (lines 102-114). Add two fields:

```ts
const patchSchema = z.object({
  jobId: z.string().min(1),
  status: z.enum(['not_started', 'in_development', 'live']).optional(),
  notes: z.string().nullable().optional(),
  selfReported: z.boolean().optional(),
  projectId: z.string().nullable().optional(),
  /** autonomy-build-job-handoff PRP 02 — server-side find-or-create, keyed on
   * the row's own project_id. The client never supplies a project NAME: that
   * is what makes this immune to renames and to the cold-load race. */
  ensureProject: z.boolean().optional(),
  /** Locale for the derived project name when ensureProject creates one.
   * Only affects the FIRST creation — after that project_id makes it
   * idempotent regardless of who clicks. */
  locale: z.enum(['es', 'en']).optional(),
  link: z.object({
    kind: z.enum(['skill', 'agent', 'cron']),
    ref: z.string().min(1),
    label: z.string().min(1),
  }).optional(),
  unlink: z.boolean().optional(),
})
```

> The `link.kind` enum above is left narrow **on purpose here** — widening it is
> PRP 03's job. If PRP 03 has already landed, keep its widened version.

**3c. Destructure** (line 137):

```ts
  const { jobId, status, notes, selfReported, link, unlink, projectId, ensureProject, locale } = parsed.data
```

**3d. Keep the resolved job** (lines 144-147). Before:

```ts
  const catalog = await getActiveCatalog()
  if (!catalog.getJob(jobId)) {
    return NextResponse.json({ error: `Unknown job id: ${jobId}` }, { status: 400 })
  }
```

After — the route already resolves the job for validation; keep the object so
the project name can be derived from it rather than trusted from the client
(`getJob(id, locale = 'es')`, `src/features/autonomy/data/index.ts:306`):

```ts
  const catalog = await getActiveCatalog()
  const job = catalog.getJob(jobId, locale ?? 'es')
  if (!job) {
    return NextResponse.json({ error: `Unknown job id: ${jobId}` }, { status: 400 })
  }

  // F6, server-side: always_on jobs stay human by design (the catalog
  // validator enforces autonomy:'manual' + blueprint:null on every one of
  // them). The UI hides the button; this makes it a real rule, not a
  // cosmetic one.
  if (ensureProject && job.presentation === 'always_on') {
    return NextResponse.json(
      { error: 'Always-on jobs cannot be built — they stay human by design' },
      { status: 422 },
    )
  }
```

**3e. Find-or-create** (line 160). Before:

```ts
  const nextProjectId = projectId !== undefined ? projectId : (existing?.project_id ?? null)
```

After (note `const` → `let`):

```ts
  let nextProjectId = projectId !== undefined ? projectId : (existing?.project_id ?? null)

  if (ensureProject) {
    const outcome = await ensureProjectForName(service, job.name, nextProjectId)
    if (outcome.error) {
      return NextResponse.json({ error: outcome.error }, { status: 500 })
    }
    nextProjectId = outcome.projectId
  }
```

`service` is already created at line 149, above this point — no reordering
needed. Everything downstream (`row.project_id` at line 230) already carries
`nextProjectId`.

---

## Change 4 — `src/features/autonomy/hooks/useAutonomyState.ts`

Expose the build mutation so it flows through the **same** hook instance the
board renders from. This is what makes the old `refresh()` call unnecessary
(F5): `patch()` already writes the returned row into `stateByJobId` at lines
77-81.

**4a.** Add to `UseAutonomyStateResult` (after line 25, `clearLink`):

```ts
  /** autonomy-build-job-handoff PRP 02 — one PATCH that raises status (or
   * leaves it alone) and find-or-creates the job's project server-side. */
  build: (jobId: string, opts: { status?: AutonomyStatus }) => Promise<AutonomyJobState>
```

**4b.** Add the implementation after `clearLink` (line 97):

```ts
  const build = useCallback(
    (jobId: string, opts: { status?: AutonomyStatus }) =>
      patch(jobId, {
        ...(opts.status ? { status: opts.status } : {}),
        ensureProject: true,
        locale,
      }),
    [patch, locale],
  )
```

`locale` already exists at line 32 (`useLocale() === 'en' ? 'en' : 'es'`).

**4c.** Add `build` to the return object (line 104).

---

## Change 5 — `src/features/autonomy/components/board/BuildJobButton.tsx` (full rewrite)

```tsx
'use client'

import { useState } from 'react'
import { useLocale, useTranslations } from 'next-intl'
import { PlayIcon, Loader2Icon } from 'lucide-react'
import { useAskAgent } from '@/shared/hooks/useAskAgent'
import { buildJobBrief } from '../../lib/job-brief'
import { nextStatusForBuild } from '../../lib/build-status'
import type { Job } from '../../data'
import type { AutonomyJobState } from '../../types'

interface BuildJobButtonProps {
  job: Job
  state: AutonomyJobState | undefined
  /** Runs the PATCH. MUST reject on failure — this component relies on that to
   * stay on the page instead of navigating into an empty chat (F4). */
  onBuild: (opts: { status?: 'in_development' }) => Promise<void>
}

export function BuildJobButton({ job, state, onBuild }: BuildJobButtonProps) {
  const t = useTranslations('autonomy.build')
  const locale = useLocale() as 'es' | 'en'
  const askAgent = useAskAgent()
  const [loading, setLoading] = useState(false)
  const [confirming, setConfirming] = useState(false)

  const decision = nextStatusForBuild(state?.status ?? 'not_started')

  async function run() {
    setLoading(true)
    try {
      await onBuild({ status: decision.status })
      // Only navigate once the write actually succeeded.
      askAgent(buildJobBrief(job, locale))
    } catch {
      // BoardView already surfaced the toast; stay put.
    } finally {
      setLoading(false)
      setConfirming(false)
    }
  }

  function handleClick() {
    if (decision.needsConfirm) {
      setConfirming(true)
      return
    }
    void run()
  }

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        disabled={loading}
        className="w-full flex items-center justify-center text-[13px] font-medium px-4 py-2 rounded-md bg-primary text-white hover:bg-primary-hover disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
      >
        {loading ? <Loader2Icon className="w-4 h-4 mr-2 animate-spin" /> : <PlayIcon className="w-4 h-4 mr-2" />}
        {loading ? t('building') : t('cta')}
      </button>

      {confirming && (
        <div className="mt-2.5 rounded-md border border-warning/30 bg-warning/5 p-2.5">
          <p className="text-[11px] text-foreground/85">{t('confirmLiveRebuild')}</p>
          <div className="mt-2 flex gap-2">
            <button
              type="button"
              onClick={() => void run()}
              className="text-[11px] font-medium px-2 py-1 rounded-md bg-primary text-white"
            >
              {t('rebuild')}
            </button>
            <button
              type="button"
              onClick={() => setConfirming(false)}
              className="text-[11px] font-medium px-2 py-1 rounded-md text-muted hover:text-foreground/85"
            >
              {t('cancel')}
            </button>
          </div>
        </div>
      )}
    </>
  )
}
```

Notes on what changed and why:

- **`useAutonomyState()` and `useProjects()` are both gone.** The first was a
  *separate hook instance* from `BoardView`'s (it is a plain hook with its own
  `useState`, `useAutonomyState.ts:35` — not a context), so its `refresh()`
  updated a map nothing rendered, and mounting it fired a wasted extra
  `GET /api/autonomy/state` on every drawer open. The second duplicated a fetch
  **and a Supabase realtime channel** that `JobDrawer.tsx:49` already opens.
  Removing both calls is in scope. Promoting the hook to a context provider is
  **not** (epic Decision 5) — file it as a follow-up.
- The confirm block deliberately copies the markup idiom of the drawer's
  existing `confirmingLive` block (`JobDrawer.tsx:275-305`) rather than
  introducing a new modal.
- `autonomy.build.*` keys come from **PRP 03**. If PRP 03 has not landed yet,
  land it first or the labels throw at runtime — next-intl raises on a missing
  key, it does not fall back silently.

---

## Change 6 — `src/features/autonomy/components/board/JobDrawer.tsx`

**6a. Props interface** (lines 26-36) — add:

```ts
  onBuild: (opts: { status?: 'in_development' }) => Promise<void>
```

**6b. Destructure** (line 38) — add `onBuild`.

**6c. Drop the now-unused projects lookup.** Lines 19, 49 and 51:

```ts
import { useProjects } from '@/features/projects/hooks/useProjects'
// …
  const { projects } = useProjects()
  const linkedProject = state?.projectId ? projects.find(p => p.id === state.projectId) : null
```

`linkedProject` is still needed for the footer at lines 401-410, so keep this
one — it is `JobDrawer`'s own single instance and is not the duplicate. **Only
the copy inside `BuildJobButton` was redundant.**

**6d. Gate on always-on and pass the new props.** Lines 398-412. Before:

```tsx
          {canEdit && (
            <section className="pt-4 border-t border-border-subtle">
              <BuildJobButton job={job} />
```

After:

```tsx
          {canEdit && !isAlwaysOn && (
            <section className="pt-4 border-t border-border-subtle">
              <BuildJobButton job={job} state={state} onBuild={onBuild} />
```

Use the explicit `!isAlwaysOn` rather than folding the section into
`showStagedSections` — it reads as an intentional product rule instead of an
accident of section grouping. `isAlwaysOn` already exists at line 109.

---

## Change 7 — `src/features/autonomy/components/board/BoardView.tsx`

**7a.** Add `build` to the destructure (line 37):

```ts
  const { stateByJobId, canEdit, setStatus, setNotes, setLink, clearLink, build } = useAutonomyState()
```

**7b.** Add the handler next to its four siblings (after `handleClearLink`,
line 109). Note the **rethrow** — `BuildJobButton` needs the rejection to know
not to navigate:

```ts
  async function handleBuild(opts: { status?: 'in_development' }) {
    if (!drawerJob) return
    try {
      await build(drawerJob.id, opts)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t('updateFailed'))
      throw err
    }
  }
```

**7c.** Pass it to the drawer (line 158, after `onClearLink`):

```tsx
          onBuild={handleBuild}
```

---

## Change 8 — tests

**`src/features/autonomy/lib/build-status.test.ts`** (new):

```ts
import { describe, it, expect } from 'vitest'
import { nextStatusForBuild } from './build-status'

describe('nextStatusForBuild', () => {
  it('raises a fresh job into development without confirmation', () => {
    expect(nextStatusForBuild('not_started')).toEqual({ status: 'in_development', needsConfirm: false })
  })

  it('sends no status for a job already in development (no redundant event)', () => {
    const d = nextStatusForBuild('in_development')
    expect(d.status).toBeUndefined()
    expect(d.needsConfirm).toBe(false)
  })

  it('never demotes a live job without an explicit confirm', () => {
    expect(nextStatusForBuild('live')).toEqual({ status: 'in_development', needsConfirm: true })
  })
})
```

**`src/features/projects/lib/ensure-project.test.ts`** (new): hand-roll a small
fake service client (the suites in this repo do not use a mocking library —
see `src/features/agents-admin/lib/hire.test.ts` for the established style).
Cover:

- existing id, row active → reused, **zero inserts**
- existing id, row `status: 'closed'` → a new project is inserted
- existing id, row deleted/missing → a new project is inserted
- `null` id → a new project is inserted, color = `PROJECT_COLOR_HEXES[count % 10]`
- insert returns an error → `{ projectId: null, error }`, never throws

---

## Files touched

| File | Change |
|---|---|
| `src/features/projects/lib/ensure-project.ts` | **new** |
| `src/features/projects/lib/ensure-project.test.ts` | **new** |
| `src/features/autonomy/lib/build-status.ts` | **new** |
| `src/features/autonomy/lib/build-status.test.ts` | **new** |
| `src/app/api/autonomy/state/route.ts` | `ensureProject`/`locale` schema, job object, always-on 422, find-or-create |
| `src/features/autonomy/hooks/useAutonomyState.ts` | expose `build()` |
| `src/features/autonomy/components/board/BuildJobButton.tsx` | full rewrite |
| `src/features/autonomy/components/board/JobDrawer.tsx` | always-on gate, `state`/`onBuild` props |
| `src/features/autonomy/components/board/BoardView.tsx` | `handleBuild` + wiring |

**No migration.**

---

## Verification

```bash
npm run typecheck
npm run test
npm run i18n:lint
npm run build
# the button must no longer mount either hook:
grep -n "useAutonomyState\|useProjects" src/features/autonomy/components/board/BuildJobButton.tsx  # → nothing
```

## Acceptance criteria

- [ ] Clicking Build **twice** creates exactly one project — including when the
      second click lands before `GET /api/projects` would have resolved (the
      case that fails today). Verify against the DB, not the UI.
- [ ] Renaming the project and clicking Build again **reuses** it
- [ ] A job whose project was **closed** gets a fresh active project, not the
      closed one
- [ ] A `live` job shows the confirm block before demoting; cancelling changes
      nothing and writes **no** `autonomy_job_events` row
- [ ] An `in_development` job writes no redundant `status` event
- [ ] Always-on jobs render no Build button, **and** a direct
      `PATCH {ensureProject:true}` against an always-on job id returns 422
- [ ] A `member` session (403) and a disabled module (404) each show a toast and
      **stay on the page** — no navigation to an empty chat
- [ ] `BuildJobButton` mounts neither `useAutonomyState()` nor `useProjects()`
- [ ] `npm run typecheck` / `test` / `i18n:lint` / `build` all pass
- [ ] **Cannot be verified in this environment, state so in the PR:** the live
      Supabase round-trip for `ensureProjectForName` (no project reachable from
      here — the standing gap every route/migration PRP in this repo has
      flagged; the logic is covered by unit test against a fake client), and the
      browser click-through (both themes, both locales, mobile width, a genuine
      `member` session confirming no button renders).
