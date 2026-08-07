# EPIC: Autonomy — close the loop between filed tasks and a live job

> **Status:** Scoped, not started. Written 2026-08-07 from the owner's question:
> *"once we have all tasks created, how do we proceed on each task once we use
> the Build this job button?"* Tracing the answer surfaced two real gaps in the
> loop and one prompt weakness.
> **Prerequisites:** all shipped — `autonomy-build-job-handoff` (PR #69),
> the existing-work guard (PR #72), the board project deep-link (PR #73).
> **Locked with the owner before writing this doc:** the four decisions below.

---

## Goal

"Build this job" now files real tasks under a real project, and the board
deep-links to them. But the loop stops there: working an individual task means
re-explaining context the system already has, and finishing every task changes
nothing about the job. This epic closes both ends — richer per-task handoff,
and a completion nudge that leads into the evidence link a job needs to go
`live`.

## The loop as it exists today (verified, not assumed)

| Step | Where | What happens |
|---|---|---|
| 1 | `/autonomia` drawer → **Build this job** | Creates the project, sets `in_development`, opens chat with the brief. Agent files tasks via `create_task` |
| 2 | **View N tasks** → `/board?project=X` | Tasks, filtered to that project (PR #73) |
| 3 | Task panel → **Ask the agent** | `TaskDetailPanel.tsx:308` — opens chat with `About task #{id} "{title}": ` |
| 4 | Kanban | `backlog → todo → in_progress → done`, by drag or by the agent's `update_task` |
| 5 | `/autonomia` drawer | You manually set `live`, which the server requires evidence for — a linked artifact, or an explicit self-report (`api/autonomy/state/route.ts:192-200`) |

The agent genuinely can work tasks: `create_task`, `update_task`, `query_tasks`
are all granted (`daemon/src/agent/tools/index.ts:68`).

## Verified ground truth

### G1 — the per-task prompt carries almost nothing

`TaskDetailPanel.tsx:308`:

```tsx
onClick={() => askAgent(t('askAgent.aboutTaskPrompt', { taskId, title: task.title }))}
```

`tasks.askAgent.aboutTaskPrompt` is `"About task #{taskId} \"{title}\": "` — a
prefix that stops mid-sentence. No description, no project, no job, no goal.
Step 1 hands the agent a full document; step 3 hands it a sentence fragment,
and step 3 is the one you repeat N times per job.

**The panel already holds the missing pieces.** `task.description` exists
(`src/types/database.ts:524`) and `projectsById` is already wired
(`TaskDetailPanel.tsx:76`, used at `:209` and `:382`). Nothing new needs
fetching.

### G2 — nothing connects finished tasks back to the job

Grepped for any write path from tasks into `autonomy_job_state`: there is
none. The only reference (`api/openclaw/action/route.ts:621`) is a **read**
inside `query_jobs`. Close all six tasks and `/autonomia` still reads
`in_development` indefinitely.

### G3 — the finish line is disconnected from the work

`live` requires a linked skill/agent/cron/tool/api. But the tasks the agent
just completed are the work that *produces* that artifact, and nothing links
the two. You finish the tasks, then separately go hunting for something to
link.

### G4 — component chain for the badge (checked, not guessed)

- `JobCard` props are `{job, status, state, isOpen, onToggle, onOpenDrawer, locale}`
  — **no project data**.
- `BoardView` does **not** call `useProjects()` (0 matches); `JobDrawer` does
  (`:49`).
- `LaneRow` already forwards a `dimmedIds: Set<string> | null` from `BoardView`
  down to `JobCard` — **the exact shape a `readyJobIds` set needs**, so this
  is an established pattern to copy, not a new one to invent.
- `JobDrawer` already owns `isLinking` state (`:47`) with `setIsLinking(true)`
  triggers at `:284` and `:334` — the nudge's action is an existing call, not
  new machinery.

### G5 — `useProjects()` opens a realtime channel per call

Each `useProjects()` mounts its own Supabase channel (`useProjects.ts:58-64`).
Adding a call in `BoardView` naively would mean **two** live channels whenever
the drawer is open. See Decision 5.

## Locked decisions (confirmed with the owner 2026-08-07)

1. **The task handoff uses only what the panel already has** — description +
   project name. No `project → job` reverse-lookup endpoint, no new coupling
   from the tasks surface into autonomy, and it keeps working unchanged when
   the autonomy module is disabled (which returns 404 everywhere by design).
   The agent can `query_tasks` if it wants more.
2. **The nudge appears in the drawer *and* as a badge on the job card**, so
   "which jobs are ready?" is answerable by scanning the board rather than
   opening every drawer.
3. **The nudge's primary action opens the existing evidence LinkPicker**, not
   a direct "mark live". The moment the work finishes is exactly when you know
   what artifact it produced — and routing through the picker satisfies the
   server's evidence rule properly instead of manufacturing the
   `self_reported` state that rule exists to discourage.
4. **The brief gains one line of job reference** (`Autonomy job: <name>` in each
   task description), so a task is self-describing wherever it's read. Not a
   full task-quality spec — acceptance criteria and dependency ordering are
   real prompt-engineering work whose output cannot be verified without live
   agent runs, and the brief was just changed twice (#69, #72); it stays stable
   otherwise.
5. **`useProjects()` gets lifted, not duplicated.** Rather than adding a third
   instance, `BoardView`/`MapView` each call it once and pass `projects` down
   to `JobDrawer` as a prop, removing the drawer's own call. Net: one channel
   per view instead of two. This is the narrow, in-scope slice of the
   `useAutonomyState`-is-not-a-context smell (`autonomy-build-job-handoff` F5)
   — promoting *that* hook to a context remains out of scope.

## The "ready" predicate

One rule, used by both the badge and the drawer nudge:

```
total_task_count > 0 && open_task_count === 0 && status !== 'live'
```

All three clauses matter: `total > 0` excludes a job that was never built
(`0/0` reads identical to "finished" on the open count alone — the reason
`total_task_count` was added in #72); `open === 0` is the completion signal;
`status !== 'live'` stops nudging a job that is already done.

## Sequencing

PRP 01 and PRP 02 are independent — 01 is the tasks surface, 02 is the
autonomy surface. Either order.

1. **[01-task-handoff-context.md](01-task-handoff-context.md)** — G1 +
   Decision 1 and 4. Enrich `aboutTaskPrompt` with description + project, add
   the job-reference line to the brief, unit-test both.
2. **[02-completion-nudge.md](02-completion-nudge.md)** — G2, G3, G4 +
   Decisions 2, 3, 5. The `ready` predicate as a tested pure function, the
   card badge, the drawer nudge wired into `LinkPicker`, and the `useProjects`
   lift.

## Verification & acceptance criteria (whole epic)

- [ ] `npm run typecheck`, `npm run test`, `npm run i18n:lint`,
      `AUTONOMY_REQUIRE_FULL_COVERAGE=1 npm run validate:autonomy`, and
      `npm run build` all pass
- [ ] "Ask the agent" on a task opens the chat with the task's description and
      project named, still **unsent**
- [ ] A job whose tasks are all done shows a badge on its card and a nudge in
      its drawer; the nudge opens the LinkPicker; linking there takes the job
      to `live` with real evidence
- [ ] A never-built job (`0/0`) and an already-`live` job show **no** nudge
- [ ] `BuildJobButton`, `JobDrawer`, `BoardView` and `MapView` together mount
      exactly one `useProjects()` per view
- [ ] The autonomy module disabled → the tasks surface is unaffected (no new
      dependency introduced by Decision 1)

## What this epic cannot verify

The standing gaps every autonomy epic here has flagged, unchanged: no browser
for the click-through (badge rendering, nudge → LinkPicker → live, both
themes/locales, a `member` session), no reachable Supabase for a live
round-trip of the task-count reads, and no `ANTHROPIC_API_KEY` for a real agent
turn actually consuming the enriched task prompt. PRP 01's prompt changes are
covered by unit test on the pure builder; PRP 02's predicate by unit test on
the pure function — neither substitutes for watching it work.
