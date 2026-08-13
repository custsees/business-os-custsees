# PRP 06: Autonomy and Agent Blueprint Equipment

> **Epic:** Dapta MCP Integration (`dapta-mcp-integration`)
> **Status:** Not started.
> **Dependencies:** PRP 05.
> **Branch:** `feat/dapta-autonomy-equipment`, off `main` after PRP 05 merges.

---

## Goal

Expose the working Dapta connection as reusable equipment in Agent Blueprints,
the hire/review flow, Deck inventory, and Autonomy evidence—without confusing
“connected” with “staffed” or “live.”

This PRP is the product payoff beyond the Capabilities page: the customer can
see which roles benefit from Dapta, equip a hired agent deliberately, and link
a proven Dapta tool to the business job it actually performs.

## Honesty rules

These states remain separate:

1. **Connected:** Business OS holds a valid Dapta credential.
2. **Configured:** selected Dapta tools/packs and at least one grant exist.
3. **Equipped:** a particular agent has the Dapta connection grant and the
   required tools for a Blueprint recommendation.
4. **Blueprint filled:** existing coverage rules—an active agent explicitly
   declares the Blueprint or existing job evidence qualifies it.
5. **Job live:** existing explicit Autonomy status plus linked evidence/self-
   reported distinction.

This PRP never automatically changes states 4 or 5 from states 1-3. A green
connection badge is not evidence that a workflow runs autonomously.

## Equipment mapping, separate from catalog prose

Do not add Dapta fields to all 91 business and 41 family Blueprint records or
their bilingual copy files. Create a small code-owned mapping:

`src/features/autonomy/data/equipment/dapta.ts`

```ts
interface BlueprintMcpRequirement {
  blueprintId: string
  provider: 'dapta'
  requiredPackIds: DaptaPackId[]
  optionalPackIds?: DaptaPackId[]
  suggestedJobToolEvidence?: Record<jobId, string[]>
}
```

Initial business mappings, validated against real catalog ids:

| Blueprint | Required/recommended Dapta equipment |
|---|---|
| `support-answerer` | text overview; text management optional |
| `customer-success-manager` | text overview; conversation content optional |
| `support-operations-manager` | text overview + flow overview; management optional |
| `campaign-operations-manager` | flow overview; flow management optional |
| `follow-up-coordinator` | flow overview + meetings optional |
| `meeting-intelligence-engineer` | meetings |
| `deal-debrief-analyst` | meetings + voice overview |
| `call-prep-researcher` | meetings + voice overview |
| `meeting-booking-coordinator` | voice overview + flow overview; management optional |
| `outbound-scriptwriter` | voice overview |
| `lead-scoring-analyst` | voice overview |
| `company-knowledge-base` | guidance + text overview |

Family mode initially has no automatic Blueprint recommendation. The Dapta
card remains connectable there, but inventing family-role mappings without a
real use case would make the board less honest. The mapping can add validated
family ids later without schema work.

Tests fail if a mapped Blueprint/job id or pack id does not exist. The mapping
contains ids only; all displayed labels use the existing localized catalog
and pack translations.

## Safe Deck inventory projection

Extend Deck inventory with connection/tool metadata from the generic runtime
registry or app overlay:

```ts
interface DeckMcpConnectionInfo {
  id: string
  provider: string
  displayName: string
  state: 'active' | 'warning'
  packIds: string[]
  allowedTools: Array<{
    qualifiedName: string
    bareName: string
    policy: McpToolPolicy
    invocations: number
    lastUsedAt: string | null
  }>
  directAgentIds: string[]
  usedBySkills: string[]
}
```

No URL, header, ciphertext, provider metadata, preview token, input, or output.
Members get only connections/tools reachable through an agent visible to their
role; owner/admin receives full installation inventory.

This closes the shipped mismatch where `buildInventory()` explicitly knows
nothing about Connections even though the original PRP anticipated reflection.

## Blueprint drawer

For a mapped Blueprint, add an Equipment section after prerequisites:

- Dapta provider and required/optional packs;
- state per requirement: `Not connected`, `Connected - configure`,
  `Configured - not granted`, `Equipped`, `Needs policy review`;
- safe agent names already equipped;
- `Connect or configure` link to
  `/capabilities?tab=mcp&provider=dapta&return=blueprint:<id>`;
- no key/tool internals for member sessions;
- no status effect on `BlueprintCoverageBadge` or the hiring report.

The drawer may say “Ready to equip” but never “Filled” based only on Dapta.

## Hire and review flow

`POST /api/settings/agents/hire` remains credential-agnostic and creates the
same inactive draft. `AgentReviewScreen` fetches Blueprint equipment context
alongside the existing Blueprint context.

Behavior:

- Dapta absent: show recommendation + Connect CTA; do nothing automatically.
- Dapta connected but missing packs: Configure CTA deep-links with the
  required pack ids preselected as a suggestion, not an unsaved mutation.
- Dapta configured: show an explicit `Equip this agent` action.
- Equip uses one shared server mutation that adds `dapta` to this agent's
  `mcp_connection_ids` without replacing other agents' grants or changing the
  connection's selected tools. It requires owner/admin, an active connection,
  current `definitionVersion`, and member-exposure acknowledgement when
  relevant.
- Equip may grant an inactive hire draft; the daemon ignores inactive agents.
  Once the owner activates the draft, the existing fleet reload makes the
  connection effective.
- Discarding an inactive hire draft deletes the row, so its array grant
  disappears with it; no connection cleanup is required.

Because grants can now be added from two surfaces, both must call the same
repository/RPC functions. The connection modal remains the full-replace view;
the Blueprint action is add-one only. Tests must prove concurrent optimistic
updates cannot erase another grant.

Hiring never connects Dapta, selects packs, acknowledges sensitive access, or
activates the agent on the customer's behalf.

## Autonomy tool evidence

Reuse `AutonomyLinkedKind = 'tool'`; no migration and no new kind.

Extend `LinkPicker`:

- add a Remote MCP Tools section sourced from safe Deck inventory;
- show only active, allowed, non-restricted tools;
- search provider/display/bare tool names;
- suggested tools come from the Blueprint equipment mapping for the selected
  job, then existing fuzzy logic as a lower-confidence fallback;
- selecting stores the qualified name as `linked_ref`, for example
  `mcp__dapta__get_call_analytics`, and a localized safe label as
  `linked_label`;
- link state can show invocation count/last-used metadata without payloads.

The normal Job drawer workflow remains authoritative:

- linking a tool alone does not set `live`;
- marking live with that link makes it evidenced rather than self-reported;
- drift/inactive connection is surfaced as evidence drift, not silently
  unlinked and not automatically demoted;
- the owner decides whether to rebuild/demote.

Add connection/tool drift to `CoverageView` alongside existing skill/cron/
Connected Action drift. A Dapta tool with zero invocations may still be valid
configured evidence, but the UI labels it “not observed yet” rather than
claiming runtime proof.

## Deep-link contract

Extend Capabilities query parameters without breaking current `mq`/`mcat`:

- `provider=dapta` scrolls/focuses the Dapta card;
- `configure=dapta` opens its configuration modal if connected;
- repeated `pack=<id>` suggestions preselect only in unsaved UI state;
- `agent=<id>` highlights the agent to equip;
- `return=blueprint:<id>` returns to the exact Blueprint drawer after save;
- unknown/unauthorized params degrade to the ordinary MCP tab.

Do not put credential material or tool inputs in deep links.

## Files to create / modify

| Area | Files |
|---|---|
| Equipment data | `src/features/autonomy/data/equipment/{types,dapta}.ts` + validation tests |
| Deck | daemon/app Deck inventory types, API, safe role filtering, usage overlay |
| Blueprint UI | `BlueprintDrawer.tsx`, equipment components/selectors |
| Hire review | Blueprint-context route, `AgentReviewScreen.tsx`, add-one grant API/RPC |
| Autonomy | `LinkPicker.tsx`, Job/Coverage drift rendering and tests |
| Capabilities | deep-link parsing/configuration modal suggestions/return handling |
| i18n/docs | `src/messages/{en,es}.json`, `docs/AUTONOMY-MAP.md`, `docs/CAPABILITIES.md`, `docs/AGENT-TAXONOMY.md`, `AGENTS.md` |

## Verification

Automated:

- Every mapped Blueprint/job/pack id resolves in the real business catalog.
- Family catalog has no accidental mapping and still renders normally.
- Equipment selector covers all connection/config/grant/drift combinations.
- Equipment never changes `suggestBlueprintCoverage()` or a job state.
- Equip endpoint rejects member, inactive/missing connection, stale version,
  and missing member acknowledgement; successful add preserves all other
  grants.
- Concurrent connection-modal full replace versus add-one equip is protected
  by version conflict rather than last-write data loss.
- Deck response contains no secret-bearing fields and role-filters members.
- LinkPicker stores qualified Dapta tool refs and excludes restricted/inactive
  tools.
- Evidence drift marks warning without auto-unlink/demotion.
- Deep links round-trip and unknown params degrade safely.
- Existing Blueprint hire/discard, coverage, catalog, and Connected Action
  LinkPicker tests remain green.
- `npm run typecheck`, `npm test`, `npm test -w daemon`,
  `npm run i18n:lint`, `npm run build`.

Manual/browser:

- Blueprint -> Configure Dapta -> return to same Blueprint.
- Hire -> review missing equipment -> configure/equip -> activate -> granted
  agent uses a safe Dapta tool.
- Job -> LinkPicker suggestion -> qualified tool evidence -> explicit live
  transition -> drift warning after local disconnect.
- Owner/admin/member, both locales/themes, mobile width, and keyboard/focus.

## Cannot verify here

The browser CLI is unavailable and there is no real member account or live
Supabase installation. The full cross-surface flow therefore requires the
same human browser and role QA the preceding Autonomy epics record. Those gaps
must be written into this PRP's status block if still unavailable; they do not
justify weakening the automated state/permission tests.
