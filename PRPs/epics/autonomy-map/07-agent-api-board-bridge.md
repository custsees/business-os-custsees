# PRP 07 — Agent API & board bridge

> **Status: 📝 PROPOSED — written with implementation-grade detail after
> PRPs 01-05 shipped.** Seventh phase of the autonomy-map epic (see
> `README.md`). Makes the board obey the house rule — *"the UI is a mirror,
> the agent is the operator"* (`AGENTS.md`) — and connects it to the work
> that actually implements a job.
>
> **Depends on:** 04 (merged — state + the evidence rule), 06 (fleet
> linkage — **must be merged first**, this PRP's `link_job` action is a thin
> wrapper over PRP 06's PATCH body shape; if 06 isn't done, do it first).
> **Blocks:** 08.

## Before you start — read this

1. This PRP touches **two separate codebases**: the Next.js app
   (`src/app/api/openclaw/action/route.ts`) and the daemon
   (`daemon/src/agent/tools/`, `daemon/skills/`). They have **separate
   typecheck/build/test commands** — `npm run typecheck` / `npm run build`
   at the repo root cover the app; the daemon has its own `npm run typecheck
   -w daemon` (check `daemon/package.json` scripts) and `npm test -w daemon`
   (real, working `node:test` suite — the only part of this repo with actual
   automated tests, unlike the app half which has none — see the epic
   README's "Testing gap"). **Run both**, not just the app's.
2. **You cannot fully test the daemon side without a running daemon and a
   real `ANTHROPIC_API_KEY` or Claude Code OAuth token.** Check
   `daemon/.env.example` for what's needed. If those aren't available in
   your environment (they weren't in the sandbox that built PRPs 01-06),
   verify what you can — the tool files compile and typecheck, the zod
   schemas validate correctly against sample payloads via a standalone
   script — and say plainly in the PR what a live model turn would still need
   to confirm (the actual tool-call round trip through a real agent
   conversation).
3. The app-side actions (`query_jobs`, `update_job_status`, `link_job`) ARE
   independently testable via `curl` + bearer token against the running dev
   server, exactly like PRPs 04 and 06 did for `/api/autonomy/state` — do
   that regardless of daemon availability.
4. Same branch/commit/PR discipline as every prior PRP in this epic: branch
   off `main` (confirm PRP 06 merged first), one PR at the end, don't merge
   it yourself.

## Goal

Two things:

1. **Operate the board from chat.** "¿Qué sigue siendo manual en Back
   Office?", "marca facturación como en desarrollo", "vincula ese job con el
   skill finance-analyst" — answered and persisted through the same API a
   human uses, with the same guards (the evidence rule, the catalog-id
   validation — both already server-side from PRP 04, an agent cannot route
   around them because it hits the identical endpoint).
2. **Build a job.** From a job card, hand its full spec to the agent as a
   working brief: create a board project named for the job, file the work as
   tasks under it, and draft the implementing skill/cron. The roadmap stops
   being a parallel universe of status flags and becomes the front door to
   the work (decision D14).

## What already exists — read these files before writing anything new

### The app-facing contract to extend

`src/app/api/openclaw/action/route.ts` (single file, ~900+ lines, every
action type this app already exposes to the daemon). The pattern for adding
a new action is completely mechanical and repeats 10 times already in this
file — copy the shape exactly:

```ts
// 1. A zod schema, extending baseSchema (which just has optional agentId):
const queryJobsSchema = baseSchema.extend({
  action: z.literal('query_jobs'),
  department: z.string().optional(),
  autonomy: z.enum(['manual', 'assisted', 'autonomous']).optional(),
  status: z.enum(['not_started', 'in_development', 'live']).optional(),
  presentation: z.enum(['staged', 'always_on']).optional(), // NO DEFAULT — see below
})

// 2. Add it to the discriminated union (search "const actionSchema = z.discriminatedUnion":
const actionSchema = z.discriminatedUnion('action', [
  createTaskSchema,
  // ...existing 10...
  queryJobsSchema,
  updateJobStatusSchema,
  linkJobSchema,
])

// 3. A handler function, same signature every other handler uses:
async function handleQueryJobs(
  supabase: ReturnType<typeof createServiceClient>,
  payload: z.infer<typeof queryJobsSchema>,
) { /* ... */ }

// 4. A case in the switch (search "switch (payload.action)"):
case 'query_jobs':
  result = await handleQueryJobs(supabase, payload)
  break
```

**Auth is already whole-route, bearer-only** (`OPENCLAW_GATEWAY_TOKEN`,
checked once at the top of `POST()` before any dispatch) — you do not add
auth per-action, it's already covered. But this route is bearer-ONLY (no
session fallback) — it is the daemon's contract, not a browser-facing one.
Don't confuse it with `/api/autonomy/state`, which accepts both.

### `query_jobs` — do not reimplement the catalog accessor

The catalog accessor already exists and does exactly this filtering:
`src/features/autonomy/data/index.ts`'s `getJobs(locale, filter?)`. **Import
and call it directly** from the handler — do not hand-write a second
filtering implementation in the API route. This module has **no framework
imports** (confirmed in PRP 02's design), so importing it from an API route
handler is safe and intended.

```ts
import { getJobs, type JobFilter } from '@/features/autonomy/data'
```

**The one thing to get right, called out explicitly because it's the exact
bug this whole epic exists to prevent**: `getJobs()`'s `presentation` filter
"omitted ⇒ BOTH staged and always_on. Never a silent default" (PRP 02's own
doc comment on `JobFilter`). If a query like "what's manual in Back Office"
comes in with no `presentation` specified, **do not** silently pass
`presentation: 'staged'` to make the numbers look like the old chart — that
is precisely the bug reference §3 documents the *original* SkillTree site
having (wrong counts on 3 of 7 departments from exactly this kind of
implicit exclusion). Pass the filter through unmodified; let the response
include a count broken down by presentation so the model can tell the user
whether always-on jobs were included.

Response should merge catalog data (name, autonomy, department) with overlay
state (status, notes, linkedRef) — the overlay lives in `autonomy_job_state`
(same table PRP 04's route reads), query it with the service client already
available as `supabase` in every handler in this file.

### `update_job_status` and `link_job` — delegate, don't duplicate

**Do not reimplement the evidence rule, the catalog-id check, or the event
logging.** All three already live in `src/app/api/autonomy/state/route.ts`'s
`PATCH` handler (PRP 04, extended by PRP 06 for linking). The cleanest
implementation for these two actions is a **server-side fetch from this
route to that one**, reusing the exact same bearer token this request
arrived with:

```ts
async function handleUpdateJobStatus(payload: z.infer<typeof updateJobStatusSchema>) {
  const res = await fetch(`${process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000'}/api/autonomy/state`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${process.env.OPENCLAW_GATEWAY_TOKEN}`,
    },
    body: JSON.stringify({ jobId: payload.jobId, status: payload.status, notes: payload.notes, selfReported: payload.selfReported }),
  })
  const body = await res.json()
  if (!res.ok) return { error: body.error ?? `Failed (${res.status})` }
  return { state: body.state }
}
```

Check whether `NEXT_PUBLIC_APP_URL` (or an equivalent internal base URL env
var) already exists elsewhere in this codebase before inventing a new one —
grep other server-to-server calls in `src/app/api/` for the pattern this
repo already uses (there may be a simpler same-process approach possible
since both routes run in the same Next.js server; check if any existing
`openclaw/action` handler calls another app API route internally, and copy
whatever pattern they use rather than assuming an HTTP round-trip is
required).

This gives you, for free, with zero new logic to get wrong:
- The evidence rule's 422 (surface it as the action's error field so the
  model reports the reason instead of retrying blindly).
- The catalog-id validation's 400.
- The module-disabled 404 (translate to a clear "this installation doesn't
  run the autonomy module" message for the tool response).
- Identical `autonomy_job_events` rows, with `actor_id: null` (since the
  bearer path in `/api/autonomy/state` doesn't attribute to a user) —
  **this is how a human editor's changes and an agent's changes end up
  indistinguishable in the trail**, which the epic README's invariants table
  flags as something worth fixing: *"writes `autonomy_job_events` with a
  null actor and the source recorded, so the trail distinguishes 'an agent
  did this' from 'a person did this.'"* If you want that distinction, you'll
  need to add an optional `source` field to the event insert in
  `/api/autonomy/state`'s route (a small, additive change — a `source: 'agent'
  | 'human'` column or a value baked into `actor_id`'s absence plus a new
  column) — **decide and document this explicitly rather than silently
  leaving every agent action looking identical to every human one**, since
  the epic's own design doc calls it out as required.

`link_job` follows the identical delegate-don't-duplicate pattern, PATCHing
`{ jobId, link: { kind, ref, label } }` or `{ jobId, unlink: true }` — the
exact body shape PRP 06 added to `/api/autonomy/state`. **The `ref` the
model provides must be validated against the live fleet inventory before
forwarding** — PRP 06's picker UI only ever shows real refs by construction
(it's populated from `/api/deck/overview`), but a model can type anything.
Fetch `/api/deck/overview` server-side (this requires an owner/admin
*session*, not bearer — `requireDeckUser()` — which means this specific
lookup **cannot** reuse the daemon's bearer token the way the rest of this
route does). Options: (a) add a bearer-accepting variant of the inventory
lookup, or (b) accept that `link_job` can only validate `ref` shape
loosely and rely on `/api/autonomy/state`'s foreign-key-less design — but
the epic README's own design says explicitly *"a human cannot link to a
skill that doesn't exist because the picker only lists real ones, and the
agent must not be able to either by typing a plausible name"* — **this needs
a real decision, not a shortcut**. The cleanest fix is probably extending
`requireDeckUser`'s dual-mode sibling (`src/lib/deck-auth.ts` already has a
comment mentioning *"Dual-mode gate for deck endpoints the daemon also calls
server-to-server"* — read that file in full, there may already be a bearer
path for exactly this use case that PRP 06's UI didn't need but this PRP
does).

### The daemon tool files

`daemon/src/agent/tools/tasks.ts` is the pattern to copy exactly — every
tool in this codebase is a thin wrapper calling `action()`, which POSTs to
`/api/openclaw/action`:

```ts
import { z } from 'zod'
import { tool } from '@anthropic-ai/claude-agent-sdk'
import { mcFetch } from '../../mc/client.js'

function ok(body: unknown) {
  return { content: [{ type: 'text' as const, text: JSON.stringify(body) }] }
}

async function action(payload: Record<string, unknown>) {
  const res = await mcFetch<Record<string, unknown>>('/api/openclaw/action', { body: payload })
  return ok(res.body)
}

export const queryJobsTool = tool(
  'query_jobs',
  'Consulta el catálogo de trabajos automatizables (autonomy map) y su estado en esta instalación. Úsala para responder qué sigue siendo manual, qué está en desarrollo, o qué ya corre solo.',
  {
    department: z.string().optional(),
    autonomy: z.enum(['manual', 'assisted', 'autonomous']).optional(),
    status: z.enum(['not_started', 'in_development', 'live']).optional(),
    presentation: z.enum(['staged', 'always_on']).optional(),
  },
  async (args) => action({ action: 'query_jobs', ...args }),
  { annotations: { title: 'Consultar trabajos de automatización' } },
)

// updateJobStatusTool, linkJobTool follow the identical shape.
```

New file: `daemon/src/agent/tools/autonomy.ts`. Register in
`daemon/src/agent/tools/index.ts` — add the three new tools to the `tools:
[...]` array in `createSdkMcpServer({...})`, following the exact import +
array-entry pattern every other tool file already uses in that file (10
existing tools imported and listed the same way).

**Module-off handling in the tool itself**: the app's action route will
return a 404-shaped error (via the delegated PATCH picking up
`/api/autonomy/state`'s existing module check) — `mcFetch` presumably
surfaces non-2xx as part of `res.body` or throws; check `daemon/src/mc/client.ts`
to see which, and make sure the tool's response to the model clearly states
"this installation doesn't run the autonomy module" rather than a raw error
dump or (worse) a silent retry loop.

### The daemon skill

New: `daemon/skills/autonomy-map/SKILL.md` + `skill.json`. Copy the
`skill.json` shape exactly from `daemon/skills/finance-analyst/skill.json`:

```json
{
  "name": "autonomy-map",
  "description": "Consulta y anota el mapa de autonomía — qué trabajos de la empresa siguen siendo manuales, cuáles están asistidos, cuáles corren solos, y su estado de implementación en esta instalación.",
  "category": "strategy",
  "tools": ["query_jobs", "update_job_status", "link_job"]
}
```

`SKILL.md` should teach, in the same terse instructional register as
`daemon/skills/finance-analyst/SKILL.md` (read it for voice/length — it's
short, direct, no preamble):

- Always call `query_jobs` before asserting any coverage number — never
  state a count from memory or a prior turn.
- The `presentation` distinction in plain words, with the warning that
  excluding always-on jobs silently is how the source (skilltree.altari.ai)
  got three of seven department summaries wrong — this is real, cite-able
  context the model should understand, not just a rule to follow blindly.
- The evidence rule: never call `update_job_status` with `status: 'live'`
  unless either (a) the job already has a link, or (b) the user has
  explicitly said this is a self-report and `selfReported: true` should be
  passed. If the API returns the 422, tell the user why instead of retrying
  with `selfReported: true` on its own initiative.
- Linkage is **proposed to the user in conversation, never asserted as
  fact** — if asked "is X automated," the model should check `query_jobs`
  and report the linked artifact's real stats if one exists, or say plainly
  that nothing is linked and the status is self-reported if that's the case.

**Add `'autonomy-map'` to `SHIPPED_SKILLS`** in
`daemon/src/deck/inventory.ts` (currently `new Set(['finance-analyst',
'local-events-scout'])` at line 31) — otherwise the Deck will report this
new skill as `'custom'` instead of `'shipped'`, which is wrong for a skill
that ships in the repo. **Note while you're in that file**: `statement-ingestion`
(from the family-finance epic) is *also* missing from this set even though
it ships in `daemon/skills/` — a pre-existing gap, not something introduced
by this epic. Don't silently fix it as a drive-by (it's out of scope and
unrelated to autonomy-map), but it's worth a one-line mention in your PR
description in case the owner wants a follow-up.

### Agent assignment — deliberately not a new fleet agent

Grant the new tools + skill to the **existing default assistant** (check
`agent_fleet_config` in Supabase, or `daemon/agents.example.json` for the
shape — PRP 13 moved the source of truth to Supabase, the `.example.json`
file is a mirror/documentation copy, not the live source). Add
`"autonomy-map"` to that agent's `skills` array and the three new tool names
to its `tools` array, following exactly how `finance-analyst` and
`statement-ingestion` are already granted to the `finance` agent in the
example file (lines ~43 in `daemon/agents.example.json` at time of writing —
verify the line number, files change).

**Why not a dedicated agent**: a domain gets its own fleet agent when it has
a long-running pipeline and a distinct prompt surface (finance does — a
whole ingestion pipeline). This is a query-and-annotate surface over data the
default assistant already reasons about in normal conversation. Document
this reasoning in your PR if you reconsider it, so it doesn't read as an
oversight to whoever reviews it (this exact phrasing is already in this
PRP's original spec — reuse it, it's the agreed reasoning, not just
boilerplate).

## The board bridge — "build this job"

New component/handler, wired from the job drawer (`JobDrawer.tsx`, owner/admin
only — check `canEdit` the same way every other write affordance in that
file already does).

1. On click: set the job to `in_development` if it isn't already (reuse
   `useAutonomyState().setStatus`, already exists).
2. Create a board project named for the job **unless
   `autonomy_job_state.project_id` is already set** on that row (the column
   exists from PRP 04's migration, currently always null since nothing
   writes it yet) — call the existing `create_project` action
   (`src/app/api/openclaw/action/route.ts`'s `handleCreateProject`, already
   built, PRP 16) via a normal session-authenticated fetch from the client
   (check how other client components in this app call `create_project` —
   there should be an existing pattern in `src/features/projects/` to copy
   rather than hand-rolling a new fetch). Store the returned project id back
   onto `autonomy_job_state.project_id` via a small addition to
   `/api/autonomy/state`'s PATCH (add `projectId` to the zod schema, same
   pattern as `notes`).
3. Open `/chat` with a **prefilled, editable** message — new pure function
   `src/features/autonomy/lib/job-brief.ts`:

   ```ts
   export function buildJobBrief(job: Job, locale: 'es' | 'en'): string
   ```

   Content: job name, department, `what_it_does`, `replaces`, the
   `autonomous` rung from `job.ladder` (what the end state looks like),
   `how_to_run`, `job.skill_names`/`job.tools`, and the project name to file
   work under. Check how `/chat` currently accepts a prefilled-but-unsent
   composer value (grep `useChat` or the chat composer component for an
   existing `?prefill=` query param or similar — if nothing like that
   exists yet, this is new surface area worth flagging explicitly in your
   PR rather than quietly bolting an undocumented mechanism onto the chat
   composer).

**It prefills, it does not auto-send.** This is a hard requirement, not a
suggestion — a one-click action that silently starts an agent turn which
creates projects and drafts files is exactly the kind of outward-moving
action that needs a human's explicit confirmation (the user reads the brief,
presses send themselves).

## Files

- `src/app/api/openclaw/action/route.ts` — three new cases + zod schemas +
  handlers. **Modify the existing file** (it's one big file by established
  convention in this codebase, ~900+ lines already — don't split it up as
  part of this PRP, that's an unrelated refactor).
- `src/types/openclaw.ts` — action payload/response types, if this repo
  maintains a shared type file for them (check whether one exists before
  adding — grep for how existing actions like `create_task` are typed
  outside the route file itself).
- `src/features/autonomy/lib/job-brief.ts` — new (pure).
- `src/features/autonomy/components/board/BuildJobButton.tsx` — new.
- `src/app/api/autonomy/state/route.ts` — add `projectId` to the PATCH zod
  schema; consider the `source: 'agent' | 'human'` event-attribution
  addition discussed above.
- `daemon/src/agent/tools/autonomy.ts` — new; registered in
  `daemon/src/agent/tools/index.ts`.
- `daemon/skills/autonomy-map/{SKILL.md,skill.json}` — new.
- `daemon/src/deck/inventory.ts` — add `'autonomy-map'` to `SHIPPED_SKILLS`.
- `daemon/agents.example.json` — document the tool/skill grant on the
  default assistant (and check whether the *live* `agent_fleet_config`
  Supabase table also needs a matching update for this to actually work on
  this installation — the `.example.json` file may be documentation-only).
- `src/messages/{es,en}.json` — `autonomy.build.*`.

## Acceptance criteria

- [ ] `query_jobs` with no `presentation` filter returns both staged and
      always-on jobs, and the response makes that explicit (a count broken
      down by presentation, not just a flat list) — verify by curl, checking
      the raw JSON, not just eyeballing a chat response.
- [ ] `update_job_status` with `status: 'live'` and no existing link and no
      `selfReported: true` returns the 422 from the delegated
      `/api/autonomy/state` call, unmodified — verify the daemon tool
      surfaces this as a clear message, not a stack trace or a silent retry.
- [ ] `link_job` with a `ref` that isn't in the live fleet is rejected
      (exact mechanism depends on which option you chose above for
      inventory access — document which one you picked and why).
- [ ] With the module disabled (toggle off in Settings, or via the DB script
      from PRP 06's "before you start" section), all three actions return an
      honest "module disabled" message through the full chain: app route →
      daemon tool → model's response to the user.
- [ ] "Build this job": creates exactly one project per job (verify by
      running it twice — the second run must not create a duplicate),
      stores `project_id` on the state row, opens chat prefilled and
      **unsent**.
- [ ] The card/drawer shows the linked project's open/closed task counts
      once the brief has actually been sent and the agent has filed tasks
      (this part requires a real model turn to fully verify — say so if you
      can't complete it).
- [ ] `/deck` lists the new `autonomy-map` skill as `source: 'shipped'`, not
      `'custom'` — verify via `GET /api/deck/overview` directly, zero
      deck-side code changes required.
- [ ] A member session gets 403 from the app route for any of the three new
      actions if called directly (bearer-only route, so this specific check
      is somewhat moot — the real check is that no UI affordance for
      "build this job" renders for a member, same `canEdit` gate as
      everywhere else).
- [ ] `npm run typecheck` (app), the daemon's own typecheck command, `npm
      test -w daemon`, `npm run build`, `npm run i18n:lint` — all clean.
      **Do not skip the daemon's own commands** just because they're not
      part of this epic's usual `validate:autonomy` + app-typecheck routine.

## Verification

1. Real chat turns for each of the three actions if a live model connection
   is available in your environment — including the two failure paths (422,
   invalid ref) — read what the agent actually says back, not just the HTTP
   status.
2. If no live model connection is available: curl-test the app-side actions
   directly (bearer token, exactly like PRPs 04/06), and separately confirm
   the daemon tool files typecheck and that `daemon/src/agent/tools/index.ts`
   correctly imports and registers them (a standalone script that imports
   `businessOsServer` and checks the tool list contains the three new names
   is enough signal without a live model).
3. Toggle the module off and repeat one query end-to-end; confirm the
   honest message reaches whatever surface you tested from.
4. Full build-a-job flow, then check `/board` for the project and (if a live
   model turn was possible) its tasks.
5. `GET /api/deck/overview` and confirm `source: 'shipped'` on the new skill.

## Out of scope

A dedicated fleet agent (documented reasoning above). Any new write path for
creating skill/cron files — the fleet already has one via normal agent
tool use, this PRP only supplies the brief. Telegram delivery of board
digests. Auto-sending the build brief. Auto-linking. Fixing the pre-existing
`statement-ingestion` / `SHIPPED_SKILLS` gap (flag it, don't fix it here).
