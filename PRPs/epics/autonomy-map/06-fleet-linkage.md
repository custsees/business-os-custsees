# PRP 06 — Fleet linkage

> **Status: 📝 PROPOSED.** Sixth phase of the autonomy-map epic (see
> `README.md`). This is the phase that makes the board *this installation's*
> board rather than a poster of an industry map.
>
> **Depends on:** 02, 04 (the columns and the evidence rule already exist),
> 05 (the card and drawer this lives in). **Blocks:** 07, 08.

## Goal

Connect a catalog job to the **real** skill, agent or cron in this installation
that implements it — authored by a human, **suggested** by the system, never
applied silently (decision D9). A linked job shows its artifact's actual usage
(invocations, last run, status) on the card, which is what makes `live` a fact
you can click through to rather than a checkbox someone ticked.

The asymmetry this exploits: the source has no concept of whether a job is
actually running. We have `GET /api/deck/overview` returning real invocation
counts and last-run timestamps for every skill, agent and cron in the fleet.

## Verified ground truth

- `GET /api/deck/overview` (`src/app/api/deck/overview/route.ts`) — **session
  auth, owner/admin**, returns `DeckOverview { daemonOffline, inventory, … }`
  where `inventory: DeckInventory | null` carries:
  - `skills[]` → `{ name, description, category, tools, source: 'shipped'|'custom',
    usedByAgents[], invocations, lastInvokedAt }`
  - `agents[]` → `{ id, name, description, model, skills[], tools[], sessions,
    lastActiveAt }`
  - `crons[]` → `{ id, label, schedule, agentId, status, nextRun, lastRun,
    lastStatus, lastResultPreview }`
  (`src/features/deck/types/index.ts:7-77`)
- **`daemonOffline: true` ⇒ `inventory: null`.** The house honesty rule
  (PRP 25/26): render "couldn't ask the daemon", never "nothing there".
- The overview endpoint is **owner/admin only**, but the board is member-
  readable (D8). Members must therefore see linked-artifact *names* without
  calling it — see "The member read path" below.
- `autonomy_job_state.linked_kind` / `linked_ref` / `self_reported` already
  exist (PRP 04). This PRP is additive: UI, suggestions, and the enforcement
  of the evidence rule that PRP 04 stubbed server-side.
- Today's fleet is small: **3 skills** (`finance-analyst`, `local-events-scout`,
  `statement-ingestion`), plus the installation's agents and crons. Plausible
  real overlap with the 165 jobs is 3–5. The suggestion engine is a
  convenience over a 10-minute human task — size it accordingly.

## Design

### The linkage contract

```ts
type LinkedKind = 'skill' | 'agent' | 'cron'
interface JobLink {
  kind: LinkedKind
  ref: string          // skill name | agent id | cron id — the inventory's own identifier
}
```

One artifact per job, not many. A job implemented by a skill *and* the cron
that runs it links to whichever the owner considers the implementation; the
other is discoverable from the Deck. Many-to-many here buys a join table and a
picker nobody finishes filling in.

The reverse is *not* constrained: one skill may implement several jobs
(`finance-analyst` plausibly covers two Back Office jobs), and that is real.
The coverage view surfaces it rather than blocking it.

### Suggestions — proposed, never applied

`src/features/autonomy/lib/suggest-links.ts`, pure:

```ts
function suggestLinks(job: Job, inventory: DeckInventory): LinkSuggestion[]
interface LinkSuggestion { kind: LinkedKind; ref: string; score: number; because: string }
```

Scoring, deliberately simple and deliberately explainable:

| Signal | Weight |
|---|---|
| token overlap between job name/group and artifact name | high |
| token overlap between `job.what_it_does` and artifact description/label | medium |
| `job.skills[]` catalog skill name ≈ artifact name | high |
| department ↔ skill `category` (e.g. Back Office ↔ `finance`) | low |

Every suggestion carries `because` — the human-readable reason, shown in the
picker. A suggestion with no explainable reason is not shown. **Nothing is
auto-applied at any score**, per D9 and reference §4's rule for fuzzy matching:
*report every fuzzy match for human confirmation rather than applying it
silently.* A wrong link between our one finance skill and one of four plausible
Back Office jobs poisons the board's credibility permanently.

Cap at 5 suggestions. Below a floor score, show none and say so ("no
encontramos nada parecido en tu flota") rather than padding the list — a
picker full of bad guesses trains people to ignore it.

### The picker — `LinkPicker.tsx`

Opens from the drawer's `IMPLEMENTADO POR` section (PRP 05 shipped it
disabled). Contents:

1. **Suggested** — up to 5, each with its `because` line and its real stats.
2. **All** — the full inventory, grouped by kind, searchable. This is the
   primary path; suggestions are the shortcut.
3. **Unlink**.

Daemon offline → the picker says the fleet can't be reached and offers only
unlink. It never shows an empty "all" list, which would read as "you have no
skills".

### What a linked job shows

On the **card**: a small artifact chip (kind icon + name) plus a liveness
signal — `invocations` for a skill, `lastRun` + `lastStatus` for a cron,
`sessions` for an agent. On the **drawer**: the full stats, plus a deep link to
`/deck` (Skills/Agents/Crons library) or `/capabilities` for the real object.
Deep-linking out rather than duplicating the object's UI is the PRP 25
boundary: this board is neither the observatory nor the config screen.

### Drift (a signal, not a blocker)

A job marked `live` whose linked cron has `lastStatus: 'error'`, or whose
linked skill has `invocations: 0`, is flagged on the card and listed in the
coverage view: *"marcado como live, pero no ha corrido"*. It is never
auto-demoted — the board reports, the human decides. This is the same posture
the finance epic took with subscription drift: surface the candidate, leave the
judgement.

### The evidence rule, now enforceable

PRP 04 built the server-side contract (422 without `selfReported`). This PRP
completes it in the UI: the confirm `Modal` on marking `live` without a link
now offers **"vincular ahora"** as the primary action and "marcar como live de
todas formas" as the secondary. Linking then setting `live` clears
`self_reported` back to `false` — the row records evidence arriving, and the
coverage counter moves a job from self-reported to evidenced.

### The member read path

Members cannot call `/api/deck/overview`. So `GET /api/autonomy/state`
(PRP 04) returns each row's `linked_kind` + `linked_ref` **plus a denormalized
`linked_label`** written at link time. Members see *what* a job is linked to;
they do not see live fleet stats, and the card says so rather than showing
zeros. Owner/admin get the stats by merging in the Deck overview client-side.

Denormalizing the label is a deliberate, documented staleness: a renamed skill
shows its old label on a member's screen until an owner re-links. The
alternative — widening the Deck endpoint's role gate — changes an existing
surface's security posture, which this epic does not do.

## Files

- `src/features/autonomy/lib/suggest-links.ts` — new (pure).
- `src/features/autonomy/components/board/LinkPicker.tsx` — new.
- `src/features/autonomy/components/board/LinkedArtifact.tsx` — new (chip +
  stats, used by card and drawer).
- `src/features/autonomy/components/board/JobDrawer.tsx` — enable the
  `IMPLEMENTADO POR` section, wire the `live` confirm's "vincular ahora".
- `src/features/autonomy/hooks/useFleetInventory.ts` — new; wraps
  `/api/deck/overview`, owner/admin only, degrades on `daemonOffline`.
- `src/app/api/autonomy/state/route.ts` — accept `link` / `unlink` in PATCH,
  write `linked_label`, append `autonomy_job_events` rows, clear
  `self_reported` when evidence arrives.
- `supabase/migrations/<ts>_autonomy_linked_label.sql` — add `linked_label
  text` (append-only migration; PRP 04's table is already applied by now).
- `src/features/autonomy/components/CoverageView.tsx` — add the unlinked-live
  and drift lists.
- `src/messages/{es,en}.json` — `autonomy.link.*`.

## Acceptance criteria

- [ ] Linking `finance-analyst` to a Back Office job persists, shows on the
      card with that skill's **real** invocation count, and deep-links to it in
      `/deck`.
- [ ] Suggestions appear with a `because` line each; **no link is ever applied
      without an explicit click**, at any score.
- [ ] A job with no plausible match shows "nothing similar in your fleet",
      not five bad guesses.
- [ ] Daemon offline: the picker says the fleet is unreachable; it does **not**
      render an empty inventory, and already-linked jobs still show their
      denormalized labels.
- [ ] Marking `live` without a link offers "link now" first; linking then
      marking live results in `self_reported = false` and the coverage counter
      moving it from self-reported to evidenced.
- [ ] A `live` job whose linked cron last errored is flagged on the card and
      listed in coverage — and is **not** auto-demoted.
- [ ] A **member** sees linked labels and cannot open the picker; the API
      rejects their PATCH with 403.
- [ ] One skill linked from two different jobs is allowed and shown in coverage.
- [ ] Unlinking appends an event and leaves status untouched.
- [ ] `npm run typecheck`, `npm run build`, `npm run i18n:lint` clean.

## Verification

1. Link all three real shipped skills to the jobs they plausibly implement and
   read the resulting coverage view — this is also the first honest answer the
   board gives about this installation.
2. Stop the daemon; reload the board; confirm every degradation above.
3. Sign in as a member and attempt to link (UI hidden, API 403).
4. Rename a skill in the fleet, reload as a member, and confirm the documented
   staleness behaves as described rather than blanking.

## Out of scope

Agent-driven linking (PRP 07 — the API accepts bearer already, the tool is
07's). Auto-linking at any confidence. Many-to-many links. Changing
`/api/deck/overview`'s role gate or any `/deck` behaviour. Building the
implementation for a job (07).
