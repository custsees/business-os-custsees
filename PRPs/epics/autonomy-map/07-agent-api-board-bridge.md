# PRP 07 — Agent API & board bridge

> **Status: 📝 PROPOSED.** Seventh phase of the autonomy-map epic (see
> `README.md`). Makes the board obey the house rule — *"the UI is a mirror, the
> agent is the operator"* (`AGENTS.md`) — and connects it to the work that
> actually implements a job.
>
> **Depends on:** 04 (state + the evidence rule), 06 (linkage). **Blocks:** 08.

## Goal

Two things:

1. **Operate the board from chat.** "¿Qué sigue siendo manual en Back Office?",
   "marca facturación como en desarrollo", "vincula ese job con el skill
   finance-analyst" — answered and persisted through the same API a human
   uses, with the same guards.
2. **Build a job.** From a job card, hand its full spec to the agent as a
   working brief: create a board project named for the job, file the work as
   tasks under it, and draft the implementing skill/cron. The roadmap stops
   being a parallel universe of status flags and becomes the front door to the
   work (decision D14).

## Verified ground truth

- `/api/openclaw/action` is the agent-facing contract, Bearer
  `OPENCLAW_GATEWAY_TOKEN`, dispatching on an `action` string
  (`src/app/api/openclaw/action/route.ts:593-620`). Existing cases:
  `create_task`, `update_task`, `query_tasks`, `create_project`,
  `query_projects`, `update_project`, `log_activity`, `update_agent`,
  `query_agents`, `log_conversation`.
- Projects exist and are agent-operable (`docs/PROJECTS.md`, PRP 16). Task
  actions accept a `project` **name** to file a task under a project.
- Daemon tools live in `daemon/src/agent/tools/` (`tasks.ts`, `finanzas.ts`,
  `calendar.ts`, …) and are registered in `tools/index.ts`; per-agent tool
  scoping comes from `agent_fleet_config` (multi-agent epic PRP 03, PRP 13).
- Daemon skills are folders under `daemon/skills/` with `SKILL.md` +
  `skill.json`; the Deck auto-inventories them, and `SHIPPED_SKILLS` in
  `daemon/src/deck/inventory.ts:31` must list any newly committed skill or it
  will be reported as "custom".
- **House rule 5** (`PRPs/README.md`): the daemon reads/writes Supabase **only**
  through the app's HTTP APIs. No daemon-side autonomy store.
- A disabled module returns **404** to bearer callers too (PRP 01/04) — the
  tool must surface that honestly rather than hallucinating around it.

## Design

### App side — three new `/api/openclaw/action` cases

Each delegates to the PRP 04/06 handlers; **no parallel implementation**, so
the evidence rule, the catalog-id validation and the event trail apply
identically whether a human or an agent made the change.

| Action | Payload | Returns |
|---|---|---|
| `query_jobs` | `{ department?, autonomy?, status?, presentation?, linked? }` | matching jobs with their state. `presentation` **defaults to both** — the accessor rule from PRP 02, restated at the API boundary because this is where a model will otherwise guess |
| `update_job_status` | `{ jobId, status, notes?, selfReported? }` | updated row, or **422** naming the evidence rule when marking `live` unlinked without the flag |
| `link_job` | `{ jobId, kind, ref }` \| `{ jobId, unlink: true }` | updated row; **400** if `ref` is not in the current fleet inventory |

`link_job` validating `ref` against the live inventory is the guard that keeps
D9 honest on the agent path: a human cannot link to a skill that doesn't exist
because the picker only lists real ones, and the agent must not be able to
either by typing a plausible name.

Prose in responses comes from the catalog in the **installation's locale**
(`docs/I18N.md`'s "locale beyond the UI" — the daemon already receives a
locale). A Spanish-default installation should not get English job
descriptions read back to it in chat.

### Daemon side — tools + a skill

New `daemon/src/agent/tools/autonomy.ts` exposing `query_jobs`,
`update_job_status`, `link_job`, each a thin HTTP call to the actions endpoint.
Register in `tools/index.ts`. **Module-off handling**: a 404 from the app is
reported to the model as "this installation doesn't run the autonomy module",
never retried and never worked around.

New shipped skill `daemon/skills/autonomy-map/` (`SKILL.md` + `skill.json`,
`category: "strategy"`), teaching:
- always query before asserting coverage — never state a count from memory;
- the `presentation` distinction, in plain words, with the warning that
  excluding always-on jobs silently is how the source got three of seven
  department summaries wrong;
- the evidence rule: never mark a job `live` on the user's behalf without
  either a link or an explicit instruction that they know it's a self-report;
- linkage is proposed to the user, never asserted.

Add `'autonomy-map'` to `SHIPPED_SKILLS` in `daemon/src/deck/inventory.ts`.

**Agent assignment.** Rather than a new fleet agent, grant the new tools and
skill to the existing default assistant. A dedicated agent is warranted when a
domain has its own long-running pipeline and prompt surface (as finances does);
this is a query-and-annotate surface over data the assistant already reasons
about. Document the reasoning so a future reader doesn't read it as an
oversight.

### The board bridge — "build this job"

A button on the job drawer (owner/admin only), which:

1. Sets the job to `in_development` if it isn't already.
2. Creates a board **project** named for the job (via the existing
   `create_project` action) unless `autonomy_job_state.project_id` is already
   set, and stores the id on the row.
3. Opens `/chat` with a **prefilled, editable** first message containing the
   job's brief — name, department, what it does, what it replaces, the
   autonomous rung from the ladder, `how_to_run`, its catalog skills and tools,
   and the project name to file work under.

**It prefills, it does not auto-send.** A one-click action that silently starts
an agent turn which creates projects and drafts files is exactly the kind of
outward-moving action that should be confirmed. The user reads the brief and
presses send.

The agent then does the work with the tools it already has: `create_task` under
the project, and — if the job warrants a skill — drafts one. Creating skill
files and cron entries is **already** within the fleet's capability; this PRP
adds no new write path for it, it supplies the brief.

The card afterwards shows the linked project's task progress (open/closed
counts from `query_projects`), so the roadmap reflects real movement.

### Safety notes

- Every new action is Bearer-gated and module-gated; a disabled module 404s.
- `update_job_status` from the agent writes `autonomy_job_events` with a null
  actor and the source recorded, so the trail distinguishes "an agent did this"
  from "a person did this". A board where you cannot tell which is which stops
  being a record of decisions.
- The daemon's security preamble already treats external data as display-only;
  nothing here ingests external content.

## Files

- `src/app/api/openclaw/action/route.ts` — three new cases + handlers.
- `src/types/openclaw.ts` — action payload/response types.
- `src/features/autonomy/lib/job-brief.ts` — new: job → prefilled chat brief
  (pure, locale-aware).
- `src/features/autonomy/components/board/BuildJobButton.tsx` — new.
- `src/app/api/autonomy/state/route.ts` — record actor source on agent writes.
- `daemon/src/agent/tools/autonomy.ts` — new; registered in `tools/index.ts`.
- `daemon/skills/autonomy-map/{SKILL.md,skill.json}` — new.
- `daemon/src/deck/inventory.ts` — add to `SHIPPED_SKILLS`.
- `daemon/agents.example.json` / `crons.example.json` — document the tool grant.
- `src/messages/{es,en}.json` — `autonomy.build.*`.

## Acceptance criteria

- [ ] In chat: "¿qué sigue siendo manual en Back Office?" answers from the real
      catalog + state, and the count it gives matches the board on screen —
      including always-on jobs, or explicitly saying it excluded them.
- [ ] "Marca X como en desarrollo" persists and is visible on the board after
      reload, with an event row attributing it to the agent.
- [ ] The agent attempting to mark a job `live` with no link gets the **422**
      and reports the reason to the user instead of retrying.
- [ ] `link_job` with a `ref` that isn't in the fleet → 400; with a real one →
      links, and the board shows it.
- [ ] With the module disabled, all three actions return 404 and the tool says
      the module isn't part of this installation.
- [ ] "Build this job": creates a project named for the job, stores
      `project_id`, and opens chat **prefilled and unsent**. Pressing send
      produces tasks filed under that project.
- [ ] Running "build this job" twice does not create a second project.
- [ ] The card shows the linked project's open/closed task counts.
- [ ] `/deck` lists the new `autonomy-map` skill as **shipped**, not custom,
      with zero deck-side code changes.
- [ ] A `member` cannot see the build button; the actions reject their session
      (they are bearer-only anyway).
- [ ] `npm run typecheck` (app + daemon), `npm test -w daemon`, `npm run build`,
      `npm run i18n:lint` clean.

## Verification

1. Real chat turns for each of the three actions, including the two failure
   paths (422 evidence rule, 400 unknown ref) — read what the agent says back,
   not just the HTTP code.
2. Toggle the module off and repeat one query; confirm the honest message.
3. Full build-a-job flow end to end, then check `/board` for the project and
   its tasks.
4. `GET /api/deck/overview` and confirm the new skill's `source: 'shipped'`.

## Out of scope

A dedicated fleet agent (documented decision above). Any new write path for
creating skill/cron files — the fleet already has one. Telegram delivery of
board digests (a plausible follow-up cron, not built here). Auto-sending the
build brief. Auto-linking.
