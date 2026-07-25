# PRP-03 — Library: Skills, Agents, Crons

> **Status: DONE (2026-07-25).** Shipped on `deck-03-library` → fork main →
> origin PR #20. Deviations: the Agents view reads the deck inventory only
> (daemon registry truth) instead of merging `useAgentFleet()` — one data
> path, same numbers everywhere in the deck. Card+modal live per-view
> (`SkillsView/AgentsView/CronsView.tsx`) with a shared `CatalogToolbar`
> instead of one generic `CatalogGrid`.

## Goal

Three catalog views inside the deck's Library group, all sharing one card-grid
system: **Skills** (searchable, filterable shipped-vs-custom, sortable by
usage/name/last-used, each card opening a detail modal with the full
definition + usage stats), **Agents** (the fleet with persona, model, effort,
tools, skills, delegation), and **Crons** (jobs with schedule, owner agent,
last run/status).

## Why

- The inventory payload (PRP-01) already carries everything: skill
  definitions + invocation counts, per-agent `effectiveAllowedTools` and
  skills, cron ⋈ cron-state. This phase is presentation + interaction.
- Agents/crons already have *management* UIs (Settings → Agents, `/ops`); the
  Library is deliberately **read-oriented insight** (what exists, how it
  connects, how much it's used) with "Manage →" links to those surfaces — no
  duplicate edit forms.
- Detail modals reuse `src/shared/components/Modal.tsx` (PRP 15) — same
  pattern as `CronJobCard`'s edit modal.

## Fixed decisions

| Topic | Decision |
|---|---|
| One grid system | `src/features/deck/components/library/CatalogGrid.tsx` — search box, filter chips, sort select, card grid; each catalog supplies card renderer + filter/sort config. Search is client-side (datasets are small: dozens, not thousands). |
| Skill card | Name, description (SKILL.md first paragraph), shipped/custom badge, tool chips, invocation count + last-used, agents using it. Modal: full SKILL.md rendered (existing markdown renderer used by chat), full tool list, per-agent usage split. |
| Agent card | Name, emoji/color if configured, model + effort, tool count, skill chips, delegation targets. Modal: persona excerpt, resolved tool list (grouped business-os vs built-in), skills, delegates-to / delegated-from, sessions count + last active (from inventory sessions index). "Manage →" links to Settings → Agents. |
| Cron card | id, human-readable schedule, agent, paused badge, lastRun + lastStatus (ok/error coloring), lastResult preview. Modal: full last result, next-fire estimate. "Manage →" links to `/ops`. |
| Categories | Skills get a lightweight `category` (optional field in `skill.json`, defaulting to "general") so "filter by category" and Home's usage-by-category have a real axis. Adding the field is backward-compatible — absent = general. Documented in `daemon/README.md`'s skills section. |
| Deep links | `?view=skills&item=<name>` opens the modal directly — Home's Top Skills (PRP-02) and the Map (PRP-04) link here. |

## Tasks

- [ ] `CatalogGrid.tsx` + `useCatalogFilter()` (search/filter/sort state in the
      URL so links are shareable).
- [ ] `SkillCard.tsx` + `SkillDetailModal.tsx`.
- [ ] `AgentCard.tsx` + `AgentDetailModal.tsx` (fleet from the existing
      `useAgentFleet()` hook merged with inventory usage data).
- [ ] `CronCard.tsx` + `CronDetailModal.tsx` (read-only; reuse schedule
      formatting helpers from `src/features/cron`).
- [ ] Optional `category` field: daemon skill.json schema + inventory
      passthrough + the two shipped skills categorized (`finance`, `family`).
- [ ] Deep-link handling (`item` param) + wire Home's Top Skills links.
- [ ] i18n for all labels/badges/empty states; both themes; mobile layout
      (cards stack, modal full-screen like existing mobile modals).

## Acceptance

- Skills view lists both shipped skills with real usage counts; creating a
  dummy custom skill dir + Re-scan shows it with the "custom" badge —
  then deleting it + Re-scan removes it.
- Filters/sort/search work and survive reload (URL state).
- Agents view matches the live fleet (same agents Settings shows), tool lists
  match `effectiveAllowedTools` for a spot-checked agent (events-scout must
  show `query_local_event_sources`).
- Crons view matches `/ops` (same jobs, same last-run info).
- `npm run typecheck && npm run i18n:lint && npm run build` clean; phase QA
  click-through in both locales/themes.

## Upstream

PR to origin after phase QA.
