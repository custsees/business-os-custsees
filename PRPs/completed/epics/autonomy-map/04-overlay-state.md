# PRP 04 — Overlay state & progress

> **Status: 🟡 IMPLEMENTED, PR #26 open (not yet merged).** Fourth phase of
> the autonomy-map epic (see `README.md`). This is what turns a static map
> into an audit surface — reference map-spec §10 calls the equivalent *"the
> single highest-value feature to port"*.
>
> **Verified live** against the real linked Supabase project — migration
> applied, both tables confirmed empty, RLS confirmed (anon key sees 0 rows
> after a service-role insert), and a full API round trip through the running
> dev server + bearer token: `GET`, `PATCH` status+notes, the 422
> evidence-rule rejection, a successful `live` + `selfReported:true`, 400 on
> an unknown job id, 401 with no/bad auth, and the events table recording
> exactly one row per changed field — then cleaned back to zero rows on the
> real installation. **Not verified**: session-based role checks (owner/admin
> can write, member gets 403) — no browser session was reachable in the
> implementing sandbox. The route reuses the exact auth pattern already
> proven in `/api/finanzas`, but this is worth a real click-through as each
> role before merging.
>
> **Depends on:** 01, 02. **Blocks:** 05 (a board with no status is a poster),
> 06, 07.

## Goal

Per-job **status** (`not_started` / `in_development` / `live`) and **notes**,
persisted **per installation and shared** (decision D6), owner/admin-writable
and member-readable (D8), with a progress counter that is honest about the
difference between an evidenced `live` and a self-reported one.

The original stores this in `localStorage` per browser. Reference §5.3 and §9
both flag that as wrong for a multi-user tool; this app has three roles, a
desktop build with no browser session, and two people who will both look at the
same board. Server-side, shared, one truth.

## Verified ground truth

- Migrations are append-only and idempotent (`if not exists`, guarded
  policies). Precedent for an owner-scoped table with service-role writes:
  `installation_modules` (no client policies at all) and the finance tables
  (select owner/admin, writes service-role only).
- The desktop (Tauri) build has **no browser session** — owner data must flow
  through server-side API routes, never `supabase.from()` in the client
  (`AGENTS.md` → Conventions). So this feature's reads go through an API route
  too, not the anon client.
- `src/lib/role-auth.ts`: `hasSession()` for reads, `isOwnerOrAdmin()` for
  writes. `requireModule('autonomy')` (PRP 01) gates every route → **404, not
  403**, including for bearer callers.
- The catalog is repo content (PRP 02), so these rows reference job ids that
  live in a JSON file, not a foreign key.

## Design

### Migration — `supabase/migrations/<ts>_autonomy_map.sql`

```sql
create table if not exists public.autonomy_job_state (
  job_id       text primary key,            -- catalog id, e.g. 'sales--icp-definition'
  status       text not null default 'not_started'
               check (status in ('not_started','in_development','live')),
  notes        text,
  -- Linkage lands in PRP 06; the columns exist here so 06 is additive-only.
  linked_kind  text check (linked_kind in ('skill','agent','cron')),
  linked_ref   text,                        -- skill name | agent id | cron id
  -- Set when someone marks a job live with no linked artifact (PRP 06's
  -- evidence rule). Makes an unevidenced claim a recorded decision, not a
  -- silent one — the progress counter reports the two separately.
  self_reported boolean not null default false,
  project_id   uuid references public.projects(id) on delete set null,
  updated_by   uuid references public.profiles(id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create table if not exists public.autonomy_job_events (
  id         bigserial primary key,
  job_id     text not null,
  kind       text not null,                 -- 'status' | 'note' | 'link' | 'unlink'
  from_value text,
  to_value   text,
  actor_id   uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists autonomy_job_events_job_idx
  on public.autonomy_job_events (job_id, created_at desc);
```

**No `job_id` foreign key** — the catalog is a JSON file. The consequence is
stated rather than discovered: a row can outlive its job. Reads left-join from
the catalog, so an orphan row is invisible on the board; a maintenance query in
`docs/AUTONOMY-MAP.md` (PRP 08) lists orphans, and PRP 02's validator prints
removed ids at catalog-change time so the orphan is created knowingly.

**Rows are sparse.** A job with no row is `not_started` with no notes — the
same "absent means default" posture `installation_modules` uses. 165 rows are
never pre-seeded; the table stays proportional to real activity.

**Why an events table.** "We automated invoicing in March" is the kind of fact
a business wants a year later, and a mutable `status` column cannot answer it.
Append-only, never edited, no UI in this PRP beyond a "changed X ago" line —
PRP 08's docs explain how to query it. It is cheap now and unrecoverable later.

RLS: enabled, **no client policies** (same posture as `installation_modules`).
All access via `createServiceClient()` behind the API routes below.

### API — `src/app/api/autonomy/state/route.ts`

Every handler starts with `await requireModule('autonomy')` → 404 when off.

| Method | Auth | Behaviour |
|---|---|---|
| `GET` | `hasSession()` (any role) **or** Bearer | Returns all state rows + derived counters. Any role reads — the board is shared |
| `PATCH` | `isOwnerOrAdmin()` **or** Bearer | `{ jobId, status?, notes?, selfReported? }`. Upserts, writes an event row per changed field, returns the updated row |

Bearer (`OPENCLAW_GATEWAY_TOKEN`) is accepted on both so PRP 07's agent actions
route through the same handlers rather than a parallel implementation.

Validation with zod, matching the finance routes' idiom: unknown `jobId`
(not in the catalog) → **400 with the message naming it**, not a silent upsert.
That is the guard that keeps the events table meaningful.

### Derived counters — `src/features/autonomy/lib/progress.ts`

Pure functions over catalog + state. Computed, never stored:

```ts
interface AutonomyProgress {
  total: number                 // catalog jobs in scope
  byStatus: Record<Status, number>
  live: { evidenced: number; selfReported: number }   // NOT one number
  byDepartment: Record<string, { total: number; live: number; inDevelopment: number }>
  byAutonomy: Record<Autonomy, { total: number; live: number }>
}
```

**Scope must be explicit** (PRP 02's rule, applied here): the counter's `total`
states whether always-on jobs are included. Recommended: they are, and the
counter reads `12 de 165` — because a 28-job asterisk is exactly how the source
ended up with three wrong department summaries. If the UI ever wants
"automatable jobs only", that is a named, labelled toggle.

`live.evidenced` vs `live.selfReported` is the honesty rule from the epic's
invariants: a progress number whose meaning drifts between "we built this" and
"someone thinks we did" is worse than no number.

### Hook — `src/features/autonomy/hooks/useAutonomyState.ts`

`useEffect` + `fetch` per the repo's convention (no query library). Exposes
`{ state, progress, loading, error, canEdit, setStatus, setNotes }`.
`canEdit` derives from `useAuth().role` — **cosmetic only**, the API is the
gate. Notes save on blur with a `useToast` confirmation (PRP 15); status
changes are optimistic with rollback on error.

### The `live` confirmation (defines the contract PRP 06 enforces)

Setting `status: 'live'` on a job with no `linked_ref`:
- API accepts it, but only with `selfReported: true` in the body. Without it,
  **422** naming the reason.
- UI shows a `Modal` (PRP 15) explaining that nothing in this installation is
  linked to this job, offering "link it now" (PRP 06) or "mark as live anyway".
- The event row records `to_value: 'live (self-reported)'`.

Building the confirmation here rather than in 06 keeps the contract server-side
from the first commit, so the agent (PRP 07) cannot route around it.

## Files

- `supabase/migrations/<ts>_autonomy_map.sql` — new.
- `src/app/api/autonomy/state/route.ts` — new (GET, PATCH).
- `src/features/autonomy/lib/progress.ts` — new.
- `src/features/autonomy/hooks/useAutonomyState.ts` — new.
- `src/features/autonomy/types/index.ts` — extend (`Status`, `JobState`,
  `AutonomyProgress`).
- `src/features/autonomy/components/CoverageView.tsx` — new; fills the
  `?view=coverage` rail entry PRP 01 stubbed: progress counter, status
  breakdown by department and by autonomy level, list of `live` jobs with no
  evidence.
- `src/messages/{es,en}.json` — `autonomy.state.*`, `autonomy.coverage.*`.

## Acceptance criteria

- [ ] Migration applies cleanly via `npx supabase db push`; both tables start
      **empty** and the board renders every job as `not_started`.
- [ ] RLS proven: a row inserted by the service role is invisible to the anon
      key.
- [ ] `PATCH` as owner and as admin succeeds; as **member** → 403; unsigned →
      403; with a valid Bearer token → succeeds.
- [ ] With the module disabled, `GET` and `PATCH` return **404** for session
      *and* bearer callers.
- [ ] `PATCH` with a `jobId` absent from the catalog → 400 naming the id, and
      **no row is created**.
- [ ] Setting `live` without a link and without `selfReported` → 422; with it →
      succeeds and the counter shows it under self-reported, not evidenced.
- [ ] Every status change and note edit appends exactly one
      `autonomy_job_events` row with the actor.
- [ ] Notes survive reload; two different browsers (or a second role) see the
      **same** note — this is the per-installation decision, verified, not
      assumed.
- [ ] Counter arithmetic: `byStatus` sums to `total` (165), and `live.evidenced
      + live.selfReported === byStatus.live`.
- [ ] `npm run typecheck`, `npm run build`, `npm run i18n:lint` clean.

## Verification

1. `npx supabase db push` on the linked project; confirm empty tables.
2. `curl` the four auth combinations (owner session, member session, bearer,
   none) × (GET, PATCH) and record the matrix.
3. Toggle the module off mid-session and re-run — expect 404s.
4. Set a note in one browser, read it in another signed in as a different role.
5. `select * from autonomy_job_events order by created_at desc limit 10` after
   a short editing session and confirm the trail reads correctly.

## Out of scope

The board UI itself (PRP 05 — this ships the coverage view and the hook the
board consumes). Choosing or suggesting a link (06 — this only stores the
columns and enforces the evidence rule). Agent actions (07). Board projects
(07 — `project_id` exists here, unused). Per-user private notes (explicitly
rejected in D6).
