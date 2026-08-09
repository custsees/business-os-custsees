# PRP 02: Skills Authoring UI

> **Epic:** Fleet Self-Service Authoring (`fleet-self-service-authoring`)
> **Status:** Completed & Verified (2026-08-09). All phases implemented and tested.
> **Dependencies:** PRP 01 (needs `daemon_skills` table + the daemon's
> disk-∪-database resolution).
> **Branch:** `feat/skills-authoring-ui`, off `main` (after PRP 01 has
> merged). Commit by phase (app routes → hook → form/modal components →
> tab wiring → i18n/docs), PR to `main` when done — see the epic README's
> "Implementation workflow" section for the full process.

---

## Goal

`Capabilities → Skills` stops being read-only. An owner/admin can create,
edit, and disable a custom skill from the UI — name, description, category,
which `business-os` tools it grants, and its guidance prompt — with no file
access, no daemon restart, exactly matching what `Capabilities → Agents`
already does for agents. File-based shipped skills stay read-only exactly as
today (there is genuinely no write path for those — they're code, reviewed
via PR, not this feature's job to change).

## Ground truth

- `src/features/capabilities/components/tabs/SkillsTab.tsx` — the file this
  PRP rewrites. Its current data source is `useDeckOverview()` →
  `overview.inventory.skills` (`GET /api/deck/overview` → daemon
  `GET /deck/inventory`) — that stays the **read** path for the catalog grid
  (both shipped and custom skills render there, post-PRP-01). This PRP adds
  a **write** path alongside it, mirroring how `AgentsTab.tsx` layers
  create/edit on top of its own read model.
- `src/app/api/settings/agents/route.ts` / `[id]/route.ts` — the exact
  pattern to mirror: `isOwnerOrAdmin()` gate, `createServiceClient()`,
  zod-validated body, tool-allowlist validation via
  `src/lib/agent-fleet-validation.ts`, best-effort
  `forwardToDaemon('/agents/reload', { method: 'POST' })` after a
  successful write.
- `src/features/agents-admin/hooks/useAgentFleet.ts` — the exact hook shape
  to mirror, including its `authedFetch()` helper (bearer = the Supabase
  session's own access token, not a service key — this is a **browser**
  fetch from an authenticated owner/admin session, distinct from the
  daemon's server-to-server `OPENCLAW_GATEWAY_TOKEN` calls).
- `src/features/agents-admin/components/NewAgentForm.tsx` /
  `AgentDetailModal.tsx` — the exact component shapes to mirror for
  `NewSkillForm.tsx` / a skill edit modal. Read both in full before writing
  this PRP's components; do not reinvent the interaction pattern.
- `daemon/src/agent/tools/index.ts`'s `BUSINESS_OS_TOOL_IDS` (via
  `GET /agents/config`'s `capabilities.tools`, already fetched by
  `useAgentFleet`) is the tool checklist source — reuse it, don't
  hand-maintain a second list.

## Design decisions

- **Same tab, not a new one.** `Capabilities → Skills` already exists as a
  navigation destination; this PRP changes what's inside it, not where it
  lives. `docs/CAPABILITIES.md`'s existing routing table needs no new rows,
  only its "read-only" claims corrected.
- **Category is a free-text field with autocomplete from existing
  categories**, not a fixed enum — matches today's schema
  (`category?: string`, purely cosmetic grouping) and avoids a migration if
  a new category is ever needed.
- **Tools picker is a checkbox list against `capabilities.tools`
  (`BUSINESS_OS_TOOL_IDS`)**, same interaction as `AgentDetailModal`'s tools
  picker — reuse that component if it's already generic enough, don't
  duplicate the checkbox-grid markup.
- **No "used by" write-time warning beyond what's shown read-only.** Editing
  a skill that's currently equipped by an agent takes effect for that agent
  on the next reload/refresh, same as editing the skill's on-disk file would
  (if that were possible) — no extra confirmation step, matching how
  `AgentDetailModal`'s tool/skill edits work today.
- **Disabling, not hard-deleting, by default** — `is_active: false`, mirrors
  `agent_fleet_config`'s soft-disable pattern exactly (`DELETE
  /api/settings/agents/:id` today soft-deletes; `?hard=true` is the
  separate, guarded hard-delete path). A skill still referenced by an
  active agent's `skills[]` should be disable-able but flagged in the UI —
  `resolveSkills()` (PRP 01) still needs to decide what happens when an
  agent references a disabled skill id: **treat it as "not found," same
  fail-fast behavior as a name that resolves nowhere.** State this
  explicitly in the disable confirmation copy ("N agent(s) currently use
  this skill — disabling it will break their next reload unless you remove
  it from their skills list first"), computed from `usedByAgents` (already
  present in the read model, `DeckSkillInfo.usedByAgents`).

## Files to create / modify

| File | Change |
|---|---|
| `src/app/api/settings/skills/route.ts` | New. `GET` (list, owner/admin) + `POST` (create) — mirrors `settings/agents/route.ts`'s structure exactly, validated against `daemon_skills`' schema and `fetchToolAllowlist()`/`unknownTools()` |
| `src/app/api/settings/skills/[id]/route.ts` | New. `PATCH` (edit) + `DELETE` (soft-disable; `?hard=true` for real delete, guarded the same way agents' hard-delete is — only if `usedByAgents` is empty) |
| `src/features/skills-admin/hooks/useSkillsFleet.ts` | New — mirrors `useAgentFleet.ts`'s shape (`skills`, `capabilities.tools`, `refresh`, `createSkill`, `updateSkill`, `disableSkill`) |
| `src/features/skills-admin/components/NewSkillForm.tsx` | New — mirrors `NewAgentForm.tsx` |
| `src/features/skills-admin/components/SkillEditModal.tsx` | New — mirrors `AgentDetailModal.tsx`'s edit affordances, replaces (or extends) the existing read-only `SkillDetailModal` inside `SkillsTab.tsx` |
| `src/features/capabilities/components/tabs/SkillsTab.tsx` | Add a "New Skill" action, wire the edit modal in place of (or alongside) the read-only detail modal, remove the `readOnlyNote` copy and its rendering |
| `src/messages/es.json` / `en.json` | New keys under `capabilities.skills.*` (form fields, validation errors, disable-confirmation copy) — remove `readOnlyNote` if it becomes unused elsewhere (check `capabilities.skills.readOnlyNote` isn't referenced by anything else first) |
| `docs/CAPABILITIES.md` | Skills row: `Real, **read-only**` → `Real, full CRUD` (mirroring the Agents/Automations rows' wording); rewrite the "## Skills — still read-only, and says so" section to describe the new create/edit flow, matching the tone of whatever section documents Agents/Automations today |

## Verification Plan

### Automated

```bash
npm run typecheck
npm run test          # vitest — add a suite for any new pure logic (id slugging if create needs one, disable-guard predicate)
npm run i18n:lint
npm run build
```

### Manual (needs a reachable Supabase project + browser — not available in
this authoring environment)

1. Create a skill with 2 tools and a short prompt via the UI. Confirm it
   appears in the Skills grid immediately (optimistic or refetch-on-success,
   matching `AgentsTab`'s pattern) with `source: 'custom'`.
2. Add the new skill's id to an existing agent's `skills[]`
   (`AgentDetailModal`), save, `POST /agents/reload` fires automatically —
   confirm that agent's `effectiveAllowedTools` now includes the new
   skill's tools (via `GET /agents/config` or a live chat turn).
3. Edit the skill's prompt, confirm the change is reflected in that same
   agent's composed system prompt after the next reload.
4. Attempt to disable a skill currently referenced by an active agent —
   confirm the "N agents use this" warning appears with an accurate count.
5. Confirm a `member`-role session gets 403 from every new route and sees
   no create/edit affordance in the tab (same gate as Agents/Automations).
6. Confirm the 4 shipped skills still render read-only (no edit/disable
   button) in the same grid, correctly distinguished by `source: 'shipped'`.
