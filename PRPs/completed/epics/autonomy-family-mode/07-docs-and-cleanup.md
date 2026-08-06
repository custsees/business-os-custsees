# PRP 07 — Docs and cleanup

> **Status: ✅ IMPLEMENTED (2026-08-04).** Final phase of the
> autonomy-family-mode epic. 1 commit series on
> `epic/autonomy-family-mode-prp-07`.
>
> **Shipped:** `ReservedModeNotice.tsx` deleted; `AutonomyPage.tsx` always
> renders `AutonomyShell` regardless of mode; `autonomy.reservedMode.{title,
> body}` removed from both message catalogs (confirmed zero remaining
> references anywhere in `src/`, not just a `grep` for the key name — checked
> the component import too). `src/lib/modules.ts`'s `AUTONOMY_MODES` comment
> rewritten to describe what the mode actually selects (catalog, board-state
> scope, fleet subset) instead of calling family "reserved." Settings'
> `fieldModeHint.autonomy` and `descriptions.autonomy` rewritten in both
> locales — the hint now says the flip also activates/deactivates agents and
> crons, per the PRP's explicit instruction that an owner flipping this
> switch should know it reaches the daemon, not just the board.
>
> `docs/AUTONOMY-MAP.md` rewritten substantially: "Turning it on" and "The
> model" now present both catalogs (a table replaces the business-only
> counts); a new "The two catalogs" section explains what the mode selects
> and that business progress survives a flip; a new "The fleet's mode"
> subsection under Linkage explains the nullable `mode` column/field and
> *why* the existing fleet is `NULL` (the carry-over rule); the orphan-query
> SQL in Maintenance gained a `catalog` predicate; two more stale
> `daemon/agents.json`-as-source-of-truth mentions found nearby (Linkage,
> the Skills catalog section) were corrected to `agent_fleet_config` while
> already in the file for the larger rewrite — not explicitly named in this
> PRP's design section, but the same defect class the epic's Phase 0
> discovery flagged, directly adjacent to text already being corrected.
>
> `AGENTS.md`'s stale fleet claim is fixed in both places it appeared (the
> multi-agent epic bullet, and "Reusing this repo across installations"),
> plus two smaller surface-list mentions of `/autonomia` that still called
> it business-only. A new epic entry was added to the Known alpha gaps list
> naming what was verified and the honest gap list (see this PRP's own
> Acceptance section — browser click-through, a genuine `member` session,
> Tauri desktop, a live Supabase round-trip, `docker compose up` on a clean
> VPS).
>
> `PRPs/README.md`: the epic's row moved from "Epics in flight" (now empty)
> to the completed-epics table, and the epic folder itself moved via
> `git mv PRPs/epics/autonomy-family-mode PRPs/completed/epics/`. Every
> remaining `PRPs/epics/autonomy-family-mode/...` path reference elsewhere
> in the repo (`daemon/README.md`, `docs/CALENDAR-AND-CRONS.md`, and the
> PRP 06 migration's own `COMMENT ON COLUMN` string — safe to touch, never
> applied to any database in this environment) was updated to the new
> `completed/` path; confirmed by re-grepping after the move rather than
> assuming the first pass caught everything.
>
> **Verified**: `npm run typecheck`, `npm run build`, `npm run i18n:lint`,
> and `npm run validate:autonomy` with `AUTONOMY_REQUIRE_FULL_COVERAGE=1`
> all clean — the last of these is this PRP's explicit acceptance line, not
> a re-run out of caution.
>
> **Out of scope, honored**: no behavior change beyond deleting the
> already-dead `ReservedModeNotice` branch (a deletion, not new logic) — if
> anything here looked wrong, it belonged to the PRP that owns that layer,
> not this one.
>
> **Depends on:** all of 01–06.

## Goal

Retire every artifact and sentence that says family mode is not built, and
correct the documentation defects this epic uncovered along the way.

## Inputs

- `src/features/autonomy/components/ReservedModeNotice.tsx` (22 lines).
- `src/features/autonomy/components/AutonomyPage.tsx` (14 lines).
- `src/lib/modules.ts:28-35` — the `AUTONOMY_MODES` comment block.
- `docs/AUTONOMY-MAP.md`, `AGENTS.md`, `PRPs/README.md`.
- `src/messages/{es,en}.json` — `autonomy.reservedMode.*`,
  `settings.modules.fieldModeHint.autonomy`.

## Design

### Delete the reserved-mode path

`ReservedModeNotice.tsx` is deleted outright. `AutonomyPage.tsx` loses its
branch and becomes:

```tsx
export function AutonomyPage({ mode }: { mode: AutonomyMode }) {
  return (
    <CatalogProvider mode={mode}>
      <AutonomyShell />
    </CatalogProvider>
  )
}
```

Remove `autonomy.reservedMode.title` / `.body` from **both** message catalogs.
`npm run i18n:lint` will not catch an orphaned key, so grep for `reservedMode`
across `src/` and confirm zero references before deleting.

### Correct `src/lib/modules.ts`

The comment at `:28-35` says:

> `business` is built; `family` is a reserved value — same posture finances took
> with `business` before this epic — documented in docs/AUTONOMY-MAP.md, not
> built here.

Rewrite: both modes are built, and describe what the mode actually selects —
the catalog (`buildCatalog`), the board state scope (PRP 05's `catalog` column),
and the active fleet subset (PRP 06's nullable `mode`). Reference this epic.

### Rewrite the Settings hint

`settings.modules.fieldModeHint.autonomy`, both locales, currently:

> "Negocio muestra el tablero completo. Familia está reservado para una versión
> futura con departamentos del hogar."

Replace with an accurate description of the two catalogs and — importantly —
the fact that the flip **also changes which agents and crons are active**
(PRP 06). An owner flipping this switch should know it reaches the daemon, not
just the board.

Also verify `settings.modules.modes.family` / `.business` still read correctly
as labels for this module. They are shared with the finances module (D8 keeps
the axes independent), so they must stay generic enough for both.

### `docs/AUTONOMY-MAP.md`

The largest doc change. Sections needing work:

- **"Turning it on"** — currently says Family "is reserved for a future
  household-departments version (currently displays a 'Reserved' notice)".
  Replace with the real family description: 7 departments, 84 jobs, ~40 skills.
- **"The model"** — currently states business counts as if they were *the*
  counts. Restructure to present both catalogs, with a table per mode.
- **New section: "The two catalogs"** — what the mode selects (catalog, state
  scope, fleet subset), that business progress survives a flip (PRP 05's
  round-trip guarantee), and that the finances module's mode is **independent**
  (D8).
- **New subsection under "Linkage" or its own** — the fleet's `mode` column,
  the `NULL = every mode` rule, and **why the existing fleet is `NULL`** (§0.6
  of the epic README). This is the single most important operational fact for
  whoever next touches `agent_fleet_config`.
- **"Maintenance"** — the orphan-query SQL needs a `catalog` predicate now.
- **Multi-worker cache caveat** from PRP 05.
- **"What this is not"** — drop anything claiming family is unbuilt; keep the
  `?dept=` deep-link gap and the no-custom-jobs statement.

### `AGENTS.md` — the stale fleet claim

**This is a real documentation defect found during discovery (epic README §0.5),
and it is worth fixing regardless of this epic.**

`AGENTS.md` describes `daemon/agents.json` as the fleet's source of truth:

> a declarative agent fleet (`daemon/agents.json`, see `daemon/README.md`)

and, under "Reusing this repo across installations", implies `agents.json` /
`crons.json` are where a client's fleet lives.

Since PRP 13 the fleet is **Supabase-backed** (`agent_fleet_config`), served by
`/api/openclaw/agents-config`, with `daemon/agents.json` demoted to a legacy
fallback in a four-step chain (`daemon/src/agent/registry.ts:80-125`). Anyone
following the current text would edit a file the daemon reads only when the app
is unreachable — and would conclude the daemon was ignoring their changes.

Fix the multi-agent bullet and the reusability section to describe the real
chain. Check `daemon/README.md` for the same claim while in there.

Then add this epic to the known-gaps list, honestly: what was verified, and
what a live session could not verify (see §Acceptance).

### `PRPs/README.md`

Move `autonomy-family-mode` from "Epics in flight" to "Completed", with a row
describing the outcome: both catalogs live, mode-scoped state and fleet, and
the `AGENTS.md` correction as a side finding.

### Move the epic

`git mv PRPs/epics/autonomy-family-mode PRPs/completed/epics/autonomy-family-mode`
once every PRP's status block is filled in.

## Acceptance

- `ReservedModeNotice.tsx` deleted; zero references to `reservedMode` anywhere
  in `src/`.
- `npm run typecheck`, `npm run build`, `npm run i18n:lint`,
  `npm run validate:autonomy` (both catalogs, with
  `AUTONOMY_REQUIRE_FULL_COVERAGE=1`) all clean.
- No doc in the repo states that family mode is unbuilt or reserved.
- `AGENTS.md` describes the Supabase-backed fleet chain correctly, with
  `agents.json` named as the legacy fallback it is.
- Every PRP 01–07 has a filled-in status block naming what was verified and
  what was not — per this repo's convention, deviations documented rather than
  quietly absorbed.
- **Honest gap list.** At minimum, expect these to be unverifiable without the
  owner, and say so rather than implying otherwise:
  - the full browser click-through in both modes, both themes, both locales,
    mobile width;
  - a genuine second `member`-role session against a family board;
  - the Tauri desktop build for these surfaces;
  - `docker compose up` on a clean VPS exercising PRP 06's daemon boot changes.

## Out of scope

- Any behaviour change. If something is wrong, fix it in the PRP that owns it
  and note it there — a cleanup PRP that quietly changes behaviour is how a
  regression gets shipped under a docs commit.
