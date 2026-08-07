# PRP 02 — Nudge a job to `live` when its tasks are done

> **Epic:** [autonomy-task-loop-closure](README.md) · **Closes:** G2, G3, G4 +
> Decisions 2, 3, 5 · **Status:** not started
> **Independent of PRP 01** — either order.

Verified against `main` at `c8295a8`. Re-grep line numbers before editing.

---

## Problem

Finishing every task in a job's project changes **nothing**. Grepped for a
write path from tasks into `autonomy_job_state`: none exists — the only
reference (`api/openclaw/action/route.ts:621`) is a read inside `query_jobs`.
So a fully-delivered job sits at `in_development` until someone remembers to
open its drawer.

And the thing it needs in order to reach `live` — a linked
skill/agent/cron/tool/api, enforced server-side at
`api/autonomy/state/route.ts:192-200` — is exactly what the just-finished work
produced. Nothing connects the two.

## Change 1 — the `ready` predicate, as a pure function

New `src/features/autonomy/lib/job-readiness.ts`:

```ts
import type { AutonomyStatus } from '../types'

export interface JobTaskCounts {
  open: number
  total: number
}

/**
 * True when a job's project has delivered work and nothing is left open —
 * the moment to ask for the evidence link that takes it to 'live'
 * (autonomy-task-loop-closure PRP 02).
 *
 * All three clauses matter:
 *  - total > 0    excludes a never-built job; 0/0 is indistinguishable from
 *                 "finished" on the open count alone, which is exactly why
 *                 total_task_count was added (autonomy build-job epic, #72).
 *  - open === 0   the completion signal itself.
 *  - not live     never nudge a job that is already done.
 */
export function isReadyToGoLive(counts: JobTaskCounts | null, status: AutonomyStatus): boolean {
  if (!counts) return false
  if (status === 'live') return false
  return counts.total > 0 && counts.open === 0
}
```

## Change 2 — lift `useProjects()` (Decision 5)

`useProjects()` opens its **own Supabase realtime channel** per call
(`useProjects.ts:58-64`). `JobDrawer` already calls it (`:49`); `BoardView`
does not (verified: 0 matches). Adding a call in `BoardView` naively would
mean two live channels whenever the drawer is open.

Instead:

- `BoardView` and `MapView` each call `useProjects()` **once**.
- `JobDrawer` takes `projects: ProjectWithCount[]` as a **prop** and drops its
  own `useProjects()` call, keeping its existing `linkedProject` derivation
  but sourcing from the prop.

Net: one channel per view instead of two. This is the narrow in-scope slice of
the `useAutonomyState`-is-not-a-context smell (`autonomy-build-job-handoff`
F5); promoting **that** hook to a context stays out of scope.

`BuildJobButton` already takes `project` as a prop (PR #72) — unchanged.

## Change 3 — card badge (Decision 2)

`BoardView` computes the ready set and threads it down. **`LaneRow` already
forwards `dimmedIds: Set<string> | null` from `BoardView` to `JobCard`
(`LaneRow.tsx:11-21`) — copy that exact pattern**, don't invent a new one.

In `BoardView`:

```ts
const { projects } = useProjects()

const readyJobIds = useMemo(() => {
  const ready = new Set<string>()
  for (const [jobId, s] of stateByJobId) {
    if (!s.projectId) continue
    const p = projects.find((x) => x.id === s.projectId)
    if (!p) continue
    if (isReadyToGoLive({ open: p.open_task_count, total: p.total_task_count }, s.status)) {
      ready.add(jobId)
    }
  }
  return ready
}, [stateByJobId, projects])
```

Thread `readyJobIds` through `LaneRow` → `JobCard` alongside `dimmedIds`.

In `JobCard`, render a small check badge next to the existing status dot
(`JobCard.tsx:63` renders `STATUS_DOT_CLASS[status]` — put it adjacent). Keep
it to an icon plus an `aria-label`/`title` from a new i18n key; **no literal
text** (`i18n-lint` scans `.tsx`).

`JobNodeMap` (the radial map's job node) is **deliberately out of scope** —
the badge ships on the board only. Note it in the PR rather than silently
skipping it.

## Change 4 — drawer nudge (Decision 3)

In `JobDrawer`, when `isReadyToGoLive(...)` holds and `canEdit`, render a
callout **above** the Build section (the existing
`{canEdit && !isAlwaysOn && (...)}` block). Reuse the inline warning-block
idiom already in this file at `:275-305` (`confirmingLive`) rather than a new
modal:

```
✓ All 6 tasks are done. Ready to mark this live?
[ Link evidence → ]   [ Not yet ]
```

- **Link evidence** calls `setIsLinking(true)` — the state already exists at
  `:47`, with triggers at `:284` and `:334`. No new machinery; the existing
  `LinkPicker` + its `onSelect` → `onSetLink` path then takes the job to
  `live` with real evidence, satisfying the server rule.
- **Not yet** dismisses for the current drawer session (local `useState`, not
  persisted — a dismissal that outlived the session would need a schema field
  and this epic does not add one; say so in the PR).
- Deliberately **not** a direct "mark live": that path requires
  `selfReported: true` and manufactures precisely the state the 422 guard
  exists to discourage (epic Decision 3).

## i18n keys

Add under `autonomy.board.*` in **both** catalogs, keys identical:

| Key | EN | ES |
|---|---|---|
| `readyBadge` | `All tasks done — ready to go live` | `Todas las tareas listas — puede pasar a activo` |
| `readyTitle` | `{count, plural, one {# task is done} other {All # tasks are done}}` | `{count, plural, one {# tarea está lista} other {Las # tareas están listas}}` |
| `readyPrompt` | `Ready to mark this job live?` | `¿Marcar este job como activo?` |
| `linkEvidence` | `Link evidence` | `Vincular evidencia` |
| `notYet` | `Not yet` | `Todavía no` |

Verify parity after editing:

```bash
node -e "const a=require('./src/messages/es.json'),b=require('./src/messages/en.json');
const x=Object.keys(a.autonomy.board).sort(),y=Object.keys(b.autonomy.board).sort();
console.log(JSON.stringify(x)===JSON.stringify(y)?'match':'MISMATCH')"
```

## Files

| File | Change |
|---|---|
| `src/features/autonomy/lib/job-readiness.ts` | **new** — predicate |
| `src/features/autonomy/lib/job-readiness.test.ts` | **new** |
| `src/features/autonomy/components/board/BoardView.tsx` | `useProjects()`, `readyJobIds`, pass `projects` to drawer |
| `src/features/autonomy/components/board/LaneRow.tsx` | forward `readyJobIds` (mirror `dimmedIds`) |
| `src/features/autonomy/components/board/JobCard.tsx` | badge |
| `src/features/autonomy/components/board/JobDrawer.tsx` | nudge; `projects` prop; drop own `useProjects()` |
| `src/features/autonomy/components/map/MapView.tsx` | `useProjects()`, pass `projects` to drawer |
| `src/messages/{es,en}.json` | the five keys |

No migration. No API change — `total_task_count` already ships (#72).

## Tests

`job-readiness.test.ts`:

- `{open: 0, total: 6}` + `in_development` → **true**
- `{open: 0, total: 0}` + `in_development` → **false** (never built — the case
  the open count alone cannot distinguish)
- `{open: 2, total: 6}` + `in_development` → **false**
- `{open: 0, total: 6}` + `live` → **false** (already done)
- `{open: 0, total: 6}` + `not_started` → **true** (tasks exist and are done;
  status lagging is exactly what the nudge is for)
- `null` counts → **false**

## Acceptance criteria

- [ ] A job whose project has tasks, all closed, and status ≠ `live` shows a
      badge on its card **and** a nudge in its drawer
- [ ] A never-built job (`0/0`), a job with open tasks, and an already-`live`
      job all show **neither**
- [ ] "Link evidence" opens the existing `LinkPicker`; selecting an artifact
      takes the job to `live` with a real link (not `self_reported`)
- [ ] "Not yet" hides the nudge for that drawer session; reopening shows it
      again (documented, not a bug)
- [ ] Across `BoardView` + `JobDrawer` + `BuildJobButton`, exactly **one**
      `useProjects()` mounts per view — verify with
      `grep -rn "useProjects()" src/features/autonomy/`
- [ ] `MapView`'s drawer still works (it is the second `JobDrawer` consumer —
      the prop change breaks it at compile time if missed; that is the point)
- [ ] `npm run typecheck` / `test` / `i18n:lint` / `validate:autonomy` /
      `build` pass
- [ ] **Not verifiable here, say so in the PR:** the browser click-through
      (badge rendering in both themes/locales, nudge → LinkPicker → live, a
      `member` session seeing no nudge) and a live Supabase round-trip of the
      task counts driving the predicate.
