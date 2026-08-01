# PRP 06 — Fleet linkage

> **Status: 📝 PROPOSED — written with implementation-grade detail after
> PRPs 01-05 shipped, specifically so a different agent/model can execute
> this without re-deriving context or guessing at interfaces that already
> exist.** Sixth phase of the autonomy-map epic (see `README.md`). This is
> the phase that makes the board *this installation's* board rather than a
> poster of an industry map.
>
> **Depends on:** 02, 04 (merged — the columns and the evidence rule already
> exist and are live on the real Supabase project), 05 (open PR #27 — the
> card and drawer this lives in; **check whether #27 is merged before
> starting** — if not, branch off `epic/autonomy-map-prp-05`, not `main`,
> or `IMPLEMENTADO POR` won't exist to wire up). **Blocks:** 07, 08.

## Before you start — read this

1. **Confirm what's merged.** Run `git log origin/main --oneline -10` and
   `gh pr list`. PRPs 01-04 should be on `main`. If PRP 05 (PR #27) is not
   yet merged, branch off `epic/autonomy-map-prp-05` instead of `main`, or
   the board/drawer components this PRP extends won't exist yet.
2. **Run the validator first**, before touching anything:
   `npm run validate:autonomy` — should print `PASS` with `165/165` jobs and
   `78/78` skills at 100% coverage in both locales. If it doesn't, something
   upstream broke and you should stop and investigate before adding linkage
   on top of a broken catalog.
3. **The module is off by default** (`src/lib/modules.ts`, `autonomy:
   { enabled: false, mode: 'business', settings: {} }`). To test anything
   live against the real Supabase project, you'll need to enable it via the
   Settings UI or a service-role script, and **remember to verify you're
   restoring or intentionally leaving the state you found it in** — this repo
   is the owner's real family installation. Check current state first:
   ```
   node -e "require('dotenv').config({path:'.env.local'});const{createClient}=require('@supabase/supabase-js');createClient(process.env.NEXT_PUBLIC_SUPABASE_URL,process.env.SUPABASE_SERVICE_ROLE_KEY).from('installation_modules').select('*').then(({data})=>console.log(JSON.stringify(data,null,2)))"
   ```
4. **No browser session was reachable in the sandbox that built PRPs 01-05.**
   Chrome cookie import fails on a Windows DPAPI error; Edge cookie import
   opens an interactive picker with no scriptable completion path. If you hit
   the same wall, don't burn time retrying — verify via `curl` + the bearer
   token (`OPENCLAW_GATEWAY_TOKEN` in `.env.local`) against the running dev
   server instead, exactly as PRP 04's implementation did (see its commit
   message on `main` for the exact curl sequence used), and say plainly in
   your PR what wasn't seen rendering.
5. **Match the established commit/PR rhythm**: one branch per PRP off
   `epic/autonomy-map-prp-06`, commit-per-task within it, `npm run
   validate:autonomy && npm run typecheck && npm run build && npm run
   i18n:lint` clean before every commit that touches code, one PR at the end
   targeting `main`. Do not merge it yourself — wait for the owner.

## Goal

Connect a catalog job to the **real** skill, agent or cron in this
installation that implements it — authored by a human, **suggested** by the
system, never applied silently (decision D9). A linked job shows its
artifact's actual usage (invocations, last run, status) on the card, which is
what makes `live` a fact you can click through to rather than a checkbox
someone ticked.

The asymmetry this exploits: the source has no concept of whether a job is
actually running. We have `GET /api/deck/overview` returning real invocation
counts and last-run timestamps for every skill, agent and cron in the fleet.

## What already exists — read these files before writing anything new

### The schema (already migrated, already live)

`supabase/migrations/20260801000000_autonomy_map.sql` (PRP 04, already
applied via `npx supabase db push` and confirmed empty on the real project)
already has every column this PRP needs:

```sql
create table if not exists public.autonomy_job_state (
  job_id        text primary key,
  status        text not null default 'not_started' check (...),
  notes         text,
  linked_kind   text check (linked_kind in ('skill', 'agent', 'cron')),
  linked_ref    text,
  linked_label  text,
  self_reported boolean not null default false,
  project_id    uuid references public.projects(id) on delete set null,
  updated_by    uuid references public.profiles(id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
```

**No new migration is needed for the columns.** If you need a new migration
at all, it should only be for something this PRP's design below actually
requires and the existing schema doesn't cover — check first.

### The API route to extend

`src/app/api/autonomy/state/route.ts` (PRP 04, merged). Current `PATCH` zod
schema, verbatim:

```ts
const patchSchema = z.object({
  jobId: z.string().min(1),
  status: z.enum(['not_started', 'in_development', 'live']).optional(),
  notes: z.string().nullable().optional(),
  selfReported: z.boolean().optional(),
})
```

The route's own comment already flags this PRP's job:

```ts
/**
 * Linking (linked_kind/linked_ref/linked_label) is PRP 06's job — the
 * columns exist on the row (this PRP's migration) but this route does not
 * accept them yet. This PATCH body is deliberately just
 * { jobId, status?, notes?, selfReported? }.
 */
```

Extend the schema to accept `link` and `unlink`:

```ts
const patchSchema = z.object({
  jobId: z.string().min(1),
  status: z.enum(['not_started', 'in_development', 'live']).optional(),
  notes: z.string().nullable().optional(),
  selfReported: z.boolean().optional(),
  link: z.object({
    kind: z.enum(['skill', 'agent', 'cron']),
    ref: z.string().min(1),
    label: z.string().min(1),
  }).optional(),
  unlink: z.boolean().optional(),
})
```

The route already loads `existing` (the current row) before deciding what to
write — reuse that variable. Add `link`/`unlink` handling to the "next
value" computation block (search for `const nextStatus =` — the pattern to
copy is right there: compute `nextLinkedKind`/`nextLinkedRef`/
`nextLinkedLabel` the same way `nextStatus`/`nextNotes` are computed), then:

- If `unlink` is true: null out all three linked_* fields. If there was a
  previous `linked_ref`, push an `{ kind: 'unlink', from_value:
  existing.linked_ref, to_value: null }` event.
- If `link` is present: set the three fields from `link.kind/ref/label`, and
  **force `self_reported: false`** — evidence arriving clears any prior
  self-report (this is explicitly required by the epic's invariants, don't
  skip it). Push a `{ kind: 'link', from_value: existing?.linked_ref ??
  null, to_value: link.ref }` event.
- The evidence-rule check that's already there
  (`if (nextStatus === 'live' && !existing?.linked_ref && !nextSelfReported)`)
  needs its condition updated to also treat a link being applied *in this
  same call* as evidence — i.e. check `!nextLinkedRef` instead of
  `!existing?.linked_ref`, where `nextLinkedRef` accounts for `link`/`unlink`
  in the current request. Get this right: a single PATCH with both `link` and
  `status: 'live'` in the same body must NOT trip the 422.

**Do not build a parallel PATCH endpoint or a separate route for
linking.** The whole point of routing through this one handler (stated in its
own docstring) is so PRP 07's agent actions and the UI use identical
validation and identical event-logging.

### Where the UI already has a stub waiting

`src/features/autonomy/components/board/JobDrawer.tsx` (PRP 05, PR #27 —
confirm merged or branch off it). The disabled stub, verbatim, currently at
the end of the drawer body:

```tsx
<section>
  <DrawerLabel>{t('implementedBy')}</DrawerLabel>
  {state?.linkedRef ? (
    <p className="text-xs text-foreground/85">{state.linkedLabel ?? state.linkedRef}</p>
  ) : (
    <p className="text-xs text-muted/60">{t('notLinkedYet')}</p>
  )}
</section>
```

This already reads `state.linkedRef`/`linkedLabel` correctly — the
`AutonomyJobState` type (`src/features/autonomy/types/index.ts`) already has
`linkedKind`, `linkedRef`, `linkedLabel`, `selfReported` fields, all wired
through the API's `rowToState()` function. **You are not adding new state
shape** — you're adding the picker UI that lets a human set those fields, and
the stats display once linked.

Also in `JobDrawer.tsx`, the live-confirmation flow already exists:

```tsx
async function handleStatusChange(next: AutonomyStatus) {
  if (next === 'live' && !state?.linkedRef) {
    setConfirmingLive(true)
    return
  }
  await onSetStatus(next)
}
```

Per the epic invariants, this confirm modal should gain a **"link now"**
primary action (opens the picker) alongside the existing "mark live anyway"
— currently it only offers the self-report path. Check
`PRPs/epics/autonomy-map/README.md`'s invariants table: *"A suggested link is
never an applied link"* and *"`live` requires evidence or an explicit
override."* Both are already enforced server-side (PRP 04); this PRP's job is
making the human path to satisfying them easy, not re-implementing the rule.

### The linkage source: `GET /api/deck/overview`

`src/app/api/deck/overview/route.ts` — **session-gated, owner/admin only**,
via `requireDeckUser()` from `src/lib/deck-auth.ts` (401 unauthenticated, 403
wrong role — not a bearer route). Since linking is already owner/admin-only
(D8, enforced by this same posture), calling this endpoint from the picker UI
needs **no new auth work** — a member never reaches the picker in the first
place (the "Implemented by" edit affordance should only render when
`canEdit` from `useAutonomyState()` is true, same flag `JobDrawer` already
uses to gate the status buttons and notes textarea).

Response shape (`src/features/deck/types/index.ts`), exactly:

```ts
interface DeckOverview {
  generatedAt: string
  daemonOffline: boolean       // true ⇒ inventory is null. NEVER render this as "no fleet" — say "couldn't reach it"
  inventory: DeckInventory | null
  activity: DeckActivityDay[]
  streak: DeckStreak
  sourceUsage: DeckSourceUsage[]
  mock?: boolean
}

interface DeckInventory {
  scannedAt: string
  transcriptsAvailable: boolean
  skills: DeckSkillInfo[]
  agents: DeckAgentInfo[]
  crons: DeckCronInfo[]
  sessions: DeckSessionInfo[]
  toolUsage: DeckToolUsage[]
}

interface DeckSkillInfo {
  name: string; description?: string; category: string; tools: string[]
  prompt: string; source: 'shipped' | 'custom'; usedByAgents: string[]
  invocations: number; lastInvokedAt: string | null
}

interface DeckAgentInfo {
  id: string; name: string; description?: string; model: string; effort: string
  isDefault: boolean; personaExcerpt: string; skills: string[]; tools: string[]
  canDelegateTo: string[]; sessions: number; lastActiveAt: string | null
}

interface DeckCronInfo {
  id: string; label?: string; schedule: string; agentId?: string
  status: 'active' | 'paused' | 'running'; prompt: string
  nextRun: string | null; lastRun: string | null
  lastStatus: 'ok' | 'error' | null; lastResultPreview: string | null; lastResult: string | null
}
```

`DeckSkillInfo` has no `id` field — **skills are identified by `name`**. Use
`name` as the `linked_ref` value for `kind: 'skill'`. Agents use `id`. Crons
use `id`. This asymmetry is real, not an oversight — check `DeckAgentInfo`
and `DeckCronInfo` both have `id`, `DeckSkillInfo` doesn't.

**Current live fleet, as of PRP 04's implementation** (verify this hasn't
changed — it's config, not code): `daemon/src/deck/inventory.ts`'s
`SHIPPED_SKILLS` set lists `finance-analyst` and `local-events-scout` as
shipped; `daemon/skills/` also has `statement-ingestion` on disk. Plausible
real matches per the epic README: `finance-analyst` ↔ a Back Office
reporting job, `statement-ingestion` ↔ a Back Office records job,
`local-events-scout` ↔ an Intelligence monitoring job. **Don't hardcode these
matches** — they're suggestion-scoring inputs (§ below), and the picker's
"All" tab must show whatever the fleet actually has when this PRP runs, not
this snapshot.

## Design

### The linkage contract

```ts
type LinkedKind = 'skill' | 'agent' | 'cron'
interface JobLink {
  kind: LinkedKind
  ref: string          // skill NAME | agent id | cron id — see the asymmetry note above
}
```

One artifact per job, not many. The reverse is not constrained — one skill
may implement several jobs, and the coverage view (PRP 04's
`CoverageView.tsx`) doesn't need to change for that.

### Suggestions — proposed, never applied

New file: `src/features/autonomy/lib/suggest-links.ts`, pure (no fetch, no
React):

```ts
import type { Job } from '../data'
import type { DeckInventory } from '@/features/deck/types'

export type LinkedKind = 'skill' | 'agent' | 'cron'
export interface LinkSuggestion { kind: LinkedKind; ref: string; label: string; score: number; because: string }

export function suggestLinks(job: Job, inventory: DeckInventory): LinkSuggestion[]
```

Scoring — simple token-overlap, explainable, matching the design already
agreed in the epic README:

| Signal | Weight |
|---|---|
| token overlap between `job.name`/`job.group` and artifact name | high |
| token overlap between `job.what_it_does` and artifact description | medium |
| `job.skill_names` (already on the `Job` type from PRP 02, see
  `src/features/autonomy/data/index.ts`) ≈ artifact name | high |
| department ↔ skill `category` field | low |

Cap at 5 suggestions; below a floor score show none (the UI says "nothing
similar found" — see acceptance criteria). Every suggestion carries
`because`, a short human-readable string — no suggestion without one.

### The picker — `LinkPicker.tsx`

New file: `src/features/autonomy/components/board/LinkPicker.tsx`. Opens from
the `IMPLEMENTADO POR` section's edit affordance (only when `canEdit`).
Fetches `GET /api/deck/overview` client-side on open (it's a session-cookie
route, so a plain `fetch('/api/deck/overview')` from a client component
works — no bearer needed, the browser sends the session cookie
automatically, same as every other session-gated route this app already
calls from `'use client'` components).

Contents:
1. **Suggested** (`suggestLinks()` output) — each row shows `because` and
   real stats (`invocations`/`lastInvokedAt` for a skill; `lastRun`/
   `lastStatus` for a cron; `sessions`/`lastActiveAt` for an agent).
2. **All** — full inventory grouped by kind, a simple text filter (no need
   for anything fancier — the fleet is small, currently 3 skills plus
   whatever agents/crons exist).
3. **Unlink** button, shown only when the job already has a link.

Handle `daemonOffline: true` from the response explicitly: show "couldn't
reach the fleet right now" and only offer Unlink — **never render an empty
"All" list**, which reads as "you have no skills" when the truth is "the
daemon didn't answer." This exact honesty rule is already established
practice in this codebase (PRP 25/26) — grep `daemonOffline` in
`src/features/deck/components/` for three or four existing examples of how
it's handled elsewhere before inventing your own phrasing.

Selecting a suggestion or an "All" row calls the PATCH via
`useAutonomyState()`'s pattern (see below) with `{ link: { kind, ref, label }
}` — never auto-applies anything on its own, always requires the explicit
click this component's whole job is to gate.

### Wiring into `useAutonomyState`

`src/features/autonomy/hooks/useAutonomyState.ts` currently exposes
`setStatus`/`setNotes`, both built on a shared internal `patch()` helper:

```ts
const patch = useCallback(async (jobId: string, body: Record<string, unknown>): Promise<AutonomyJobState> => {
  const res = await fetch('/api/autonomy/state', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ jobId, ...body }),
  })
  // ...
}, [])
```

Add `setLink` and `unlink` following the exact same shape as `setStatus`:

```ts
const setLink = useCallback(
  (jobId: string, link: { kind: AutonomyLinkedKind; ref: string; label: string }) => patch(jobId, { link }),
  [patch],
)
const clearLink = useCallback((jobId: string) => patch(jobId, { unlink: true }), [patch])
```

Add both to `UseAutonomyStateResult` and the hook's return object. **Do not**
add a second hook or a separate fetch path — `LinkPicker` should consume
`useAutonomyState()` the same way `JobDrawer`'s status buttons already do.

### On the card and in the drawer

`src/features/autonomy/components/board/JobCard.tsx` currently shows a
status dot but no linkage indicator. Add a small artifact chip (kind icon +
`state.linkedLabel`) next to the status dot when `state?.linkedRef` is set —
follow the existing chip styling already used elsewhere in this file
(`className="chip text-[11px] font-medium px-2 py-1 rounded-md bg-card-hover text-muted"`
appears three times in `JobCard.tsx` and `JobDrawer.tsx` — reuse it, don't
invent a fourth variant).

In the drawer's now-wired `IMPLEMENTADO POR` section, once linked, show the
real stats fetched with the same inventory call the picker used (cache it in
the picker's parent state rather than refetching per-drawer-open if you can
avoid the extra round trip, but this is a minor optimization, not a
correctness requirement — don't over-engineer it).

Add a **deep link out** to `/deck` or `/capabilities` for the linked object
— per the epic's own non-goals list, this board does not duplicate the
Deck's own UI. A plain `<Link href="/deck?view=library">` (check
`src/features/deck/hooks/useDeckParams.ts` for the exact query-param
contract the Deck's library view expects) is enough.

### Drift (a signal, not a blocker)

A job marked `live` whose linked cron has `lastStatus: 'error'`, or whose
linked skill has `invocations: 0`, is a flag in `CoverageView.tsx` (PRP 04,
`src/features/autonomy/components/CoverageView.tsx` — it already has an
`unevidencedLiveJobs` section using the exact list-rendering pattern to
copy). Add a parallel "drifted" list. **Never auto-demote status** — this is
explicitly a house rule from the epic invariants table, not a suggestion.

### The member read path

`GET /api/autonomy/state` (PRP 04) already returns `linkedLabel` on every
row, and it's a **session route open to every role** (not owner/admin-gated
like `/api/deck/overview`). This means a member already sees what a job is
linked to via the existing API — you don't need to add anything for the read
side. What you're adding is: owner/admin sees *live stats* too (fetched
separately, client-side, from `/api/deck/overview`, which a member's session
would get a 403 from — don't call it from a component a member can reach).

Confirm `JobCard`/`JobDrawer` don't attempt the `/api/deck/overview` fetch
when `canEdit` is false — gate that fetch the same way the picker's open
affordance is gated.

## Files

- `src/app/api/autonomy/state/route.ts` — extend zod schema + PATCH logic
  (link/unlink), **modify, don't duplicate**.
- `src/features/autonomy/lib/suggest-links.ts` — new (pure).
- `src/features/autonomy/components/board/LinkPicker.tsx` — new.
- `src/features/autonomy/components/board/LinkedArtifact.tsx` — new (small
  chip component, used by both `JobCard` and `JobDrawer` — don't duplicate
  the markup in both places).
- `src/features/autonomy/hooks/useAutonomyState.ts` — add `setLink`/
  `clearLink`.
- `src/features/autonomy/components/board/JobCard.tsx` — render the chip.
- `src/features/autonomy/components/board/JobDrawer.tsx` — wire the picker
  into `IMPLEMENTADO POR`, add "link now" to the live-confirm modal.
- `src/features/autonomy/components/CoverageView.tsx` — add the drifted-jobs
  list next to the existing unevidenced-live list.
- `src/messages/{es,en}.json` — new `autonomy.link.*` namespace. Follow the
  existing `autonomy.board.*` and `autonomy.coverage.*` namespaces for style
  (short keys, `{count}`/`{live}`-style ICU placeholders where PRP 04's
  `coverage.liveOfTotal` already sets the pattern).

## Acceptance criteria

- [ ] Linking a real shipped skill (e.g. `finance-analyst`) to a plausible
      Back Office job persists, shows on the card with that skill's **real**
      invocation count pulled live from `/api/deck/overview`, and the deep
      link opens `/deck` at the right skill.
- [ ] Suggestions appear with a `because` line each; **no link is ever
      applied without an explicit click**, at any score — verify by reading
      the code path, not just testing the happy path.
- [ ] A job with no plausible match shows "nothing similar found," not five
      bad guesses padded to fill the list.
- [ ] `daemonOffline: true` (stop the daemon, or unset `OPENCLAW_GATEWAY_TOKEN`
      temporarily to simulate): the picker says the fleet is unreachable, does
      **not** render an empty inventory, and already-linked jobs still show
      their denormalized `linkedLabel` (which came from `GET
      /api/autonomy/state`, unaffected by the daemon being down).
- [ ] Marking `live` without a link now offers "link now" as the primary
      action in the confirm modal (not just "mark live anyway" as before this
      PRP).
- [ ] Linking a job that's currently `live` and self-reported flips
      `selfReported` to `false` in the same request — verify via `GET
      /api/autonomy/state` after, and check the `autonomy_job_events` table
      has both a `link` event and (if you also changed status in the same
      call) a `status` event, not a merged/missing one.
- [ ] A `live` job whose linked cron last errored is flagged in
      `CoverageView` and is **not** auto-demoted — verify by checking the
      `autonomy_job_state.status` row is untouched.
- [ ] A **member** session: `GET /api/autonomy/state` still shows
      `linkedLabel`; the picker UI never renders (no edit affordance); a
      direct `PATCH .../state` with a `link` body from a member session
      returns 403 (same gate as `status`/`notes` already enforce — this
      should require zero new server code if the route's existing
      `isOwnerOrAdmin` check wraps the whole handler, which it does — verify
      it still does after your edit, don't accidentally scope it to only the
      pre-existing fields).
- [ ] One skill linked from two different jobs is allowed; `CoverageView`
      doesn't crash or double-count anything odd.
- [ ] Unlinking appends an `unlink` event and leaves `status` untouched.
- [ ] `npm run validate:autonomy`, `npm run typecheck`, `npm run build`,
      `npm run i18n:lint` all clean. New `es`/`en` keys checked for parity
      the same way prior PRPs did — a quick Node script diffing the flattened
      key sets of both message files (see PRP 05's commit for the exact
      one-liner if you want to reuse it verbatim).

## Verification

1. Enable the module (see "Before you start" step 3), link all real shipped
   skills to plausible jobs, read the resulting `CoverageView` — this is also
   the first honest answer the board gives about this installation.
2. Stop the daemon (or blank `OPENCLAW_GATEWAY_TOKEN` in a throwaway local
   env override, never commit that) and confirm every degradation path above.
3. Curl-test the PATCH route directly with a bearer token for the
   `link`/`unlink` cases the same way PRP 04 verified `status`/`notes` (its
   commit message has the exact command sequence) — this doesn't require a
   browser and is the fastest way to prove server-side correctness before
   attempting any UI check.
4. If you also can't reach a browser session: say so plainly in the PR, same
   as PRPs 04 and 05 did, and list exactly what's unverified.
5. Clean up any test rows you create on the real installation before
   finishing — `delete from autonomy_job_events where job_id = '...'` then
   `delete from autonomy_job_state where job_id = '...'`, or restore the
   module to whatever enabled/disabled state you found it in.

## Out of scope

Agent-driven linking (PRP 07 — the API accepts bearer already; PRP 07 adds
the daemon tool). Auto-linking at any confidence, ever. Many-to-many links.
Changing `/api/deck/overview`'s auth or any `/deck` behavior. Building the
actual implementation for a job (PRP 07's "build this job").
