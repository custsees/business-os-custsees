# PRP 04: Job Brief → Real Build (Option 3, Reframed)

> **Epic:** Fleet Self-Service Authoring (`fleet-self-service-authoring`)
> **Status:** Proposed, not started.
> **Dependencies:** PRPs 01–03 of this epic (the tools this PRP's brief text
> references must exist and be callable). **`epics/autonomy-build-job-handoff/`
> (all 3 sub-PRPs) must ship first** — see "Why this depends on a whole
> other epic" below. Do not start this PRP until `grep -rn "prefill"
> src/` returns nothing (that epic's own acceptance criterion) and
> `useAskAgent()` is confirmed as the live delivery path for
> `BuildJobButton.tsx`.
> **Branch:** `feat/job-brief-real-build`, off `main`. Small enough to be
> 1-2 commits total (brief text + its test) — PR to `main` when done, see
> the epic README's "Implementation workflow" section.

---

## Goal

When a human clicks "Build this job" on `/autonomia` and sends the resulting
brief in chat, give the agent a real path to **actually build** the
automation — create the skill, create the cron, link the evidence — instead
of only filing tracking tasks for a human (or a separate coding-agent
session) to implement later. This is "Option 3" from the epic's original
three-option pitch, but reframed after checking ground truth: it does not
add a new wizard screen. It extends `buildJobBrief()`'s generated text.

## Why this depends on a whole other epic

`autonomy-build-job-handoff` exists because "Build this job" is **currently
broken in production** — `BuildJobButton.tsx` navigates to
`/chat?prefill=<brief>`, and nothing in the app reads `?prefill=`. The brief
is silently discarded; a user who clicks it lands on an empty composer. That
epic's PRP 01 fixes the delivery mechanism (routes through the existing,
already-proven `useAskAgent()` hook instead), and its PRP 02 hardens the
surrounding flow (atomic project dedup, error surfacing, an always-on-job
guard, a confirm-before-demoting-a-live-job guard).

Building on top of a brief-delivery mechanism that doesn't work would mean
this PRP's entire payoff is invisible in production — worse, testing it
would require manually reproducing what the OTHER epic is about to fix
first. **Do not attempt to patch or route around the delivery bug here** —
that epic owns `BuildJobButton.tsx`, including a planned full rewrite in its
PRP 02; this PRP touches `job-brief.ts` only, which is a separate, already-
independent file the other epic doesn't rewrite (it only *extends* it, per
that epic's own Decision 4).

## Ground truth

- `src/features/autonomy/lib/job-brief.ts`'s `buildJobBrief()` **already**
  generates an `askBody` instructing the agent to break the job into tasks
  via `create_task` — confirmed live in the current file (2026-08-08), not
  the dead/unwritten thing `autonomy-build-job-handoff`'s README implies
  is still needed; re-check this against `main` when this PRP starts, since
  that other epic may touch this exact text as part of its own Decision 4.
  If it has already changed by the time this PRP starts, treat the version
  on `main` as ground truth, not this PRP's quoted excerpt.
- The brief cannot know in advance which agent will actually receive it —
  `useAskAgent()` hands text to whatever agent the human currently has
  selected in `/chat` when they click Send, which could be `operator`
  (has the new tools per this epic's decision 3), `assistant` (does not),
  or anything else. **The added instruction must be self-conditional** —
  tell the agent to check whether it has `create_skill`/`create_cron`
  available and act accordingly, not assume it does.
- `daemon/src/agent/tools/autonomy.ts`'s `link_job` tool
  (`update_job_status`/`link_job`/`query_jobs`/`query_blueprints` are the
  existing autonomy tools) — takes a job id, a link `kind`
  (`skill`/`agent`/`cron`/`tool`/`api`), and evidence — this is the
  mechanism that marks a job's progress with real, checkable proof instead
  of a self-reported status flip. `dev-lead`/`code-agent` already have this
  tool per the live fleet config; confirm which agents need it added for
  this new use (likely `operator`, if it doesn't already have it via its
  `tools: null` full-access default — it does, `link_job` is a
  `BUSINESS_OS_TOOL_IDS` member).
- `epics/autonomy-task-loop-closure/` (unstarted, sibling epic) wants
  exactly this kind of evidence link as the payoff of its "completion
  nudge." This PRP's `link_job` call is the thing that nudge is trying to
  get a human to eventually supply by hand — if both epics are in flight
  together, coordinate so the nudge doesn't prompt for something the agent
  already did automatically.

## The change

Extend `buildJobBrief()`'s `askBody` (both `es` and `en` branches) with a
second paragraph, appended after the existing task-filing instruction, not
replacing it — filing tasks stays the always-safe fallback:

> *(English, for reference — write the real copy bilingual, matching the
> existing file's tone and the "Autonomy job:" machine-readable-marker
> convention already established there)*
>
> "Before filing tasks, check whether you have the `create_skill` and
> `create_cron` tools available. If you do, and this job's scope is
> achievable as a skill + a schedule (not custom application code), offer
> to build it directly: create the skill with the guidance from 'What it
> does' above, create the cron on an appropriate schedule, then call
> `link_job` with kind `skill` or `cron` pointing at what you built, so this
> job's progress reflects real evidence instead of a task list. Only fall
> back to filing tasks if you don't have these tools, or if the job
> genuinely needs custom code this mechanism can't produce."

## Fixed decisions

| # | Question | Decision |
|---|---|---|
| 1 | New wizard UI, or extend the brief? | **Extend the brief** — see the epic README's decision 5. A working, editable, human-reviewed brief handoff (once the other epic ships it) already delivers the "guided, reviewable, non-technical-friendly" property a wizard would exist to provide. |
| 2 | Does the agent decide skill-vs-task on its own, or does the UI ask the human up front? | **The agent decides**, conditionally, in the brief text — keeps `BuildJobButton.tsx` (owned by the other epic) completely untouched, and keeps this PRP's blast radius to one file. |
| 3 | What if the agent has the tools but builds something wrong? | **Out of scope for correctness guarantees.** Same trust model as every other agent action in this app — a human reviews the brief before sending (that's the whole point of the non-auto-send handoff), and can review what got built afterward via the Skills/Automations tabs (PRP 02, existing Automations tab) same as any other change. |

## Files to create / modify

| File | Change |
|---|---|
| `src/features/autonomy/lib/job-brief.ts` | Extend `askBody` (both locales) with the conditional direct-build instruction above |
| `src/features/autonomy/lib/job-brief.test.ts` | If this file exists by the time this PRP starts (check — `autonomy-build-job-handoff` PRP 01 adds "its first unit test" per that epic's sequencing notes), extend it with a case covering the new paragraph; otherwise this PRP adds the first one, snapshot-style, matching whatever test pattern that epic established |

That is the entire file list. This PRP is deliberately small — it is text
generation, not new surface area, by design (decision 1/2 above).

## Verification Plan

### Automated

```bash
npm run typecheck
npm run test
npm run i18n:lint
npm run build
```

### Manual (needs `autonomy-build-job-handoff` shipped, a reachable
Supabase project, and a live model turn — not available in this authoring
environment)

1. Click "Build this job" on a job whose scope is plausibly skill+cron
   shaped (e.g. a recurring digest/report job), confirm the brief lands in
   the composer (that other epic's own criterion) and contains the new
   conditional paragraph.
2. Send it to an agent that has `create_skill`/`create_cron`
   (`operator`) — confirm it actually creates a skill and/or cron rather
   than only filing tasks, and that `link_job` gets called with the right
   evidence.
3. Send the identical brief to an agent that does **not** have those tools
   — confirm it falls back cleanly to the existing task-filing behavior
   with no error or confusing dead-end.
4. Confirm an always-on job still shows no "Build this job" button at all
   (unchanged, owned by the other epic) — this PRP must not need that gate
   to be re-verified, only not accidentally weaken it.
