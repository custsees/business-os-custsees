# PRP 01 — Give the per-task agent handoff real context

> **Epic:** [autonomy-task-loop-closure](README.md) · **Closes:** G1 +
> Decisions 1 and 4 · **Status:** not started
> **Independent of PRP 02** — either order.

Verified against `main` at `c8295a8`. Re-grep line numbers before editing.

---

## Problem

`src/features/tasks/components/TaskDetailPanel.tsx:308`:

```tsx
onClick={() => askAgent(t('askAgent.aboutTaskPrompt', { taskId, title: task.title }))}
```

with `tasks.askAgent.aboutTaskPrompt` = `"About task #{taskId} \"{title}\": "`
(ES: `"Sobre la tarea #{taskId} \"{title}\": "`).

That is the entire handoff — a prefix that stops mid-sentence. It omits the
task's own description, the project it belongs to, and any hint of the
autonomy job that produced it. "Build this job" hands the agent a full
document; this hands it a fragment, and **this** is the step repeated once per
task.

## What the panel already has — no fetching required

| Data | Where |
|---|---|
| `task.description` | `src/types/database.ts:524` (non-null `string`) |
| `task.title`, `task.id` | same interface |
| project name | `projectsById` from `useProjectsStore`, already wired at `TaskDetailPanel.tsx:76`, used at `:209` and `:382`. `ProjectLite` = `{id, name, color, status}` |

**Deliberately NOT added** (epic Decision 1): any `project → autonomy job`
lookup. That would make the tasks surface depend on the autonomy module, which
returns **404 when disabled** — the tasks board must not care. The agent has
`query_tasks` if it needs more.

---

## Change 1 — a pure prompt builder

New `src/features/tasks/lib/task-prompt.ts` (create the `lib/` dir — the
feature currently has `components/`, `hooks/`, `utils/`). A pure function so it
is unit-testable in this repo's Node-only vitest setup:

```ts
export interface TaskPromptInput {
  taskId: string
  title: string
  description: string
  projectName: string | null
}

/**
 * The draft handed to the chat when someone asks the agent about one task
 * (autonomy-task-loop-closure PRP 01). Deliberately ends mid-sentence, after
 * a labelled prompt for the ask: this is prefilled and NEVER auto-sent (see
 * useAskAgent), so the cursor lands where the human types what they want.
 *
 * Context comes only from what the task panel already holds — no autonomy
 * lookup, so this keeps working with the autonomy module disabled.
 */
export function buildTaskPrompt(input: TaskPromptInput, locale: 'es' | 'en'): string
```

Shape it produces (English; mirror in Spanish, branching labels at the top the
way `job-brief.ts` does):

```
About task #4821 "Set up lint + formatter"

**Project:** Repo Structuring & Setup

**Task description:**
Autonomy job: Repo Scaffolding
Add eslint + prettier, wire a pre-commit hook.

**What I need:**
```

Rules:

- Omit the `**Project:**` line entirely when `projectName` is null (an
  unfiled task) — never render an empty label.
- Omit the `**Task description:**` block when `description` is empty/blank —
  many tasks have none.
- Always end with the `**What I need:**` label and a trailing newline, so the
  composer's cursor sits on a fresh line under it.
- Do not include the task's status/priority/assignee — the agent can
  `query_tasks` for those, and they are the fields most likely to be stale by
  the time the message is sent.

## Change 2 — use it in `TaskDetailPanel.tsx`

Replace the `askAgent(...)` call at `:308`. The project lookup mirrors the
existing pattern at `:209`/`:382`:

```tsx
onClick={() =>
  askAgent(
    buildTaskPrompt(
      {
        taskId,
        title: task.title,
        description: task.description,
        projectName: task.project_id ? (projectsById[task.project_id]?.name ?? null) : null,
      },
      locale === 'en' ? 'en' : 'es',
    ),
  )
}
```

`locale` already exists at `:70` (`useLocale() as Locale`).

`aboutTaskPrompt` becomes unused in that file — **check whether anything else
uses it** before deleting the key:

```bash
grep -rn "aboutTaskPrompt" src/
```

If nothing else references it, remove it from **both** `src/messages/es.json`
and `src/messages/en.json`. If something does, leave it and say so in the PR.

### i18n note

`buildTaskPrompt` lives in `lib/`, not a component, and produces **chat
message content**, not UI chrome — the same category as `job-brief.ts`, which
branches on locale inline rather than going through `next-intl`. Follow that
precedent. `i18n-lint.mjs` only scans `.tsx`, so a `.ts` builder is outside
its scope either way; do **not** add an allowlist entry.

## Change 3 — the brief's job-reference line (Decision 4)

In `src/features/autonomy/lib/job-brief.ts`, extend the existing `askBody`
instruction so each filed task carries its origin. Keep it to **one line** —
not a task-quality spec (epic Decision 4).

Append to both locale branches of `askBody`, something like:

- EN: `Start each task's description with the line "Autonomy job: ${job.name}" so the task is self-describing later.`
- ES: `Empieza la descripción de cada tarea con la línea "Autonomy job: ${job.name}" para que la tarea se explique sola después.`

Keep the literal marker `Autonomy job:` **in English in both locales** — it is
a machine-readable stamp, not display copy, and a future feature keying on it
must not have to match two spellings. Say so in a code comment.

## Files

| File | Change |
|---|---|
| `src/features/tasks/lib/task-prompt.ts` | **new** — pure builder |
| `src/features/tasks/lib/task-prompt.test.ts` | **new** |
| `src/features/tasks/components/TaskDetailPanel.tsx` | use the builder at `:308` |
| `src/features/autonomy/lib/job-brief.ts` | one-line job reference in `askBody` |
| `src/features/autonomy/lib/job-brief.test.ts` | assert the new instruction |
| `src/messages/{es,en}.json` | drop `tasks.askAgent.aboutTaskPrompt` **only if** unreferenced |

No migration. No API change. No new dependency on the autonomy module.

## Tests

`task-prompt.test.ts` (vitest, Node env, `include: ['src/**/*.test.ts']`):

- both locales: full input renders task id, title, project, description, and
  ends with the "what I need" label
- `projectName: null` → no project line, and no stray `**` label left behind
- empty `description` → no description block
- a description containing markdown/newlines survives intact (it is pasted
  verbatim into a markdown message)
- the two locales produce different prose for identical input
- output always ends with a newline (cursor lands on a fresh line)

Extend `job-brief.test.ts` with one case: the brief instructs the agent to
stamp `Autonomy job: <name>` and the marker is the same string in both
locales.

## Acceptance criteria

- [ ] "Ask the agent" on a task opens `/chat` with the task's title, id,
      project name and description in the composer, **unsent**, cursor on a
      fresh line under "What I need"
- [ ] A task with no project and no description produces a clean prompt with
      no empty labels
- [ ] `grep -rn "aboutTaskPrompt" src/` returns nothing (or the PR explains
      what still uses it)
- [ ] `TaskDetailPanel` gained **no** import from `@/features/autonomy` and no
      new fetch
- [ ] The brief tells the agent to stamp `Autonomy job: <name>`, identically
      in both locales
- [ ] `npm run typecheck` / `test` / `i18n:lint` / `build` pass
- [ ] **Not verifiable here, say so in the PR:** a real agent turn consuming
      the enriched prompt (needs `ANTHROPIC_API_KEY` + a running daemon), and
      whether the agent actually complies with the stamp instruction — that
      needs a live run against a real job.
