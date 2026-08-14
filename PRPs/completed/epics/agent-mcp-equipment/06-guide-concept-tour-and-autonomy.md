# PRP 06 — Guide concept, tour, and Autonomy equipment

> **Status:** ✅ Implemented 2026-08-14 — final PRP of the epic.
> **Epic:** [`agent-mcp-equipment`](README.md). Implements decision 8.
> **Depends on:** PRPs 02, 03. Independent of PRP 05 (though it reuses PRP 05's
> `effectiveToolCountByAgentId` where convenient — see below).

## Ground truth from implementation

**A real naming collision, not anticipated in the written plan.** `concepts.ts`
already has a `connection` concept — but it means Connected Actions' single
fixed destination (`mcp-app-connections` epic), a completely different
system from MCP connections. The new concept is `equipment`, not
`connection`-adjacent, and deliberately has **no edge** to the existing
`connection` node — drawing one would visually claim the two systems are the
same thing. `equipment`'s own `notThis` copy (matching every other capability
concept's disambiguation pattern) calls out the collision explicitly instead.
Positioned at column 3/row 1 (between `agent` and the pre-existing
`connection`), which required shifting `connection`(3→4) and `action`(4→5)
one column right — row 2 (`evidence`/`live`) was left alone; `action`'s
existing edge down to `evidence` was never a straight vertical line anyway.

**The tour needed a robustness fix in the picker itself, not just new
copy.** `NewAgentForm.tsx`'s equipment section only rendered at all when
`equipmentCatalog.length > 0` — an installation with zero MCP connections
configured would never render the tour's `agents.equipment-picker` anchor,
and the tour engine has no "skip if this element never mounts" fallback
(checked `step-gating.ts`: only `requiresModule`/`requiresRole`/a single
hardcoded `precondition` exist). Fixed by always rendering the section with
an honest empty state ("no MCP connections configured yet") instead of
hiding it — the same "visible even when empty" pattern this codebase uses
elsewhere (dimmed nodes, `EmptyCatalog`), not a tour-only workaround.

**The tour stops short of a real "Create" click, matching `connect-an-action`'s
own established precedent** — a fresh agent needs a typed name and id the
tour cannot fill in, so ending on a disabled/half-filled submit button would
be a broken final step, not a legitimate one. `equip-an-agent` opens the
real create form and spotlights the real picker, same as `connect-an-action`
opens the real setup form and stops before submission.

**`BlueprintEquipmentSection`'s "provider-neutral, tool-level" widening
turned out to already be half-done by PRP 05, and half-impossible to do
further.** The READ path (`GET /api/autonomy/mcp-equipment` →
`listSafeMcpConnectionsForDeck` → `DeckMcpConnectionInfo`) was already
fully provider-neutral before this PRP touched anything — confirmed the
route itself needed **zero** code changes, since it just forwards whatever
the projection returns and PRP 05 already added
`effectiveToolCountByAgentId` there. What genuinely could not be widened:
the pack-*requirement* mapping (`DAPTA_BLUEPRINT_EQUIPMENT`) is Dapta-only
because no equivalent mapping data exists for any other provider — inventing
one would be fabricated data, exactly what this codebase's honesty rules
exist to prevent (decision 4's own note flags this as known, not a gap to
close). What this PRP actually shipped at the "equipped" state: each named
agent now carries its own effective tool count
(`fromInventory.effectiveToolCountByAgentId`), not just a bare yes/no —
real tool-level information, still never treated as fulfillment evidence,
the same rule this section held before.

**Two pre-existing documentation staleness bugs found and fixed while
updating these exact sections**, unrelated to this epic's own scope but
directly adjacent to what this PRP touched: `docs/GUIDE.md`'s tour-id table
was missing `connect-an-action` entirely (present in `tours.ts` since the
guided-tour epic, never added to this doc), and both
`docs/AUTONOMY-MAP.md` and `docs/CAPABILITIES.md` still referenced
`AgentReviewDaptaEquipment.tsx` by name — deleted in this epic's own PRP 03,
replaced by `AgentReviewEquipment.tsx` + the shared `AgentEquipmentPicker`.

## Why

The owner asked for this to be reflected "everywhere". Three surfaces teach the
system's mental model and none of them know per-agent equipment exists:

- `src/features/guide/data/concepts.ts` has `connection` (col 3, row 1) and
  `action` (col 4, row 1) — nothing for a *per-agent grant*, which is now a
  genuinely distinct idea from either.
- `src/features/guide/data/tours.ts` has `connect-an-action` — nothing for
  equipping an agent.
- `BlueprintEquipmentSection.tsx` shows Dapta **pack** state at **connection**
  level; this epic makes both of those too narrow.

## What ships

### 1. `equipment` concept node

New concept in `concepts.ts`, category `capability`, sitting between `agent`
(col 2, row 1) and `connection` (col 3, row 1) — the layout already reads
left-to-right through the fleet→capability chain, so equipment belongs on that
line, not appended at the end.

Its copy must draw the three-way distinction this epic creates, because nothing
else in the product explains it:
- a **connection** is the workspace's link to a provider,
- its **enabled actions** are what the workspace permits at all,
- an agent's **equipment** is the subset *that* agent may call.

Both locales. `requiresModule: null` — equipment is not autonomy-gated.

### 2. `equip-an-agent` tour

New tour in `tours.ts`, following `connect-an-action`'s shape:
`/capabilities?tab=agents` → agent card → equipment picker → tool selection →
save → where to verify it (`/deck?view=map` if PRP 05 has landed, otherwise the
agent's own detail view).

Every step needs a real `data-tour` anchor rendered by PRP 03's picker.
`src/features/guide/lib/anchors.test.ts` asserts **both** directions — every
step's anchor exists, and every rendered anchor is referenced by a step. PRP 06
of the previous epic broke that test by adding a speculative
`data-tour="blueprints.equipment"` with no step; do not repeat it. Add anchors
and steps in the same commit.

Gate `requiresRole: ['owner', 'admin']` — equipment is an owner/admin action,
and the guide's gating is enforced client-side and live, degrading an ineligible
link to the plain page.

### 3. Widen `BlueprintEquipmentSection`

Two widenings:
- **Provider-neutral** (decision 4): any connection, not only Dapta. Packs
  become a Dapta-only display detail, not the section's structure.
- **Tool-level**: show which agents hold the blueprint's recommended tools, not
  merely whether a connection is granted.

The honesty rule from `dapta-mcp-integration` PRP 06 is unchanged and must not
be weakened: **connected/configured/equipped are facts about grants and never
evidence a Blueprint is filled.** Widening to tool level makes it tempting to
treat "all recommended tools granted" as fulfilment. It is not. That rule
survived a full epic; it survives this one.

Keep the section readable for `member` sessions — `GET /api/autonomy/mcp-equipment`
(PRP 06, any signed-in role) already role-filters, and the section is rendered
outside `canEdit`, unlike `LinkPicker`.

## Files

- `src/features/guide/data/concepts.ts` + copy files, both locales
- `src/features/guide/data/tours.ts`
- `src/features/guide/lib/anchors.test.ts` (will fail until anchors land)
- `src/features/autonomy/components/blueprints/BlueprintEquipmentSection.tsx`
- `src/app/api/autonomy/mcp-equipment/route.ts` — widen to tool level
- `src/messages/{es,en}.json`
- `docs/GUIDE.md`, `docs/AUTONOMY-MAP.md`, `docs/CAPABILITIES.md`

## Acceptance

- `/guide?tour=equip-an-agent` runs end to end for an owner; degrades to the
  plain page for a `member`.
- `anchors.test.ts` passes both directions.
- The concept node renders in both locales and links to the agents tab.
- `BlueprintEquipmentSection` renders a Composio connection (no packs) without
  an empty pack shell.
- A fully-equipped blueprint still does **not** read as filled on that basis
  alone.
- `npm run i18n:lint` clean.

## Cannot verify here

The tour click-through needs a browser (absent). Anchor wiring is verified by
`anchors.test.ts`, which is exactly why that test asserts both directions.
