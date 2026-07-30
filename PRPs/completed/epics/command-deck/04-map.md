# PRP-04 — Map: the operation as an org chart

> **Status: DONE (2026-07-25).** Shipped on `deck-04-map` → fork main →
> origin PR #21. Took the PRP's sanctioned fallback: the deck has its own
> `ForceGraph` (theme-aware, directed animated edges, HTML tooltips) built on
> the cerebro engine's proven patterns — `/segundo-cerebro` untouched.
> Unifying both engines stays a Future item. Projects-mode data comes from a
> new `GET /api/deck/map` (projects + tasks, capped 400).

## Goal

A visual **Map** view: the fleet and its capabilities drawn as a graph — agents
as primary nodes, their skills grouped by domain/category around them,
delegation relationships as directed edges. A toggle switches the same canvas
to **Projects mode**: board projects as hubs with their open tasks and
activity. Click any node → the matching Library card / project.

## Why

- This is the "org-chart of my operation" ask. The data is already a graph:
  `agent → delegates_to → agent`, `agent → uses → skill`, `skill → grants →
  tools`, `project → contains → tasks` — all present in the PRP-01 inventory +
  `/api/projects`.
- The repo already renders a force-directed graph: the Artificial Brain's
  `src/features/cerebro/components/GraphCanvas.tsx` (d3-force + canvas/SVG,
  theme-aware). The Map reuses that approach (extract the reusable simulation
  hook rather than copy-pasting) — no new dependency, consistent feel.

## Fixed decisions

| Topic | Decision |
|---|---|
| Rendering | Extract a generic `useForceGraph()` hook + `ForceGraph` component into `src/shared/components/graph/` from the cerebro implementation; cerebro migrates to it (behavior-identical) so there is one graph engine. If extraction proves riskier than expected, fallback: deck gets its own copy and a `Future` note — do NOT destabilize the brain view for this. |
| Agents mode layout | Agents as large nodes (color = agent color, size ∝ session count); skills as medium nodes clustered by category; edges: delegation (directed, animated dash), agent→skill (thin). Orphan skills (no agent) cluster in a "unassigned" group — honesty about drift. |
| Projects mode | Projects as hubs (color = project color from `src/features/projects/palette.ts`, size ∝ open tasks), tasks as small nodes (done = dimmed), unassigned tasks around a "no project" hub. |
| Interaction | Pan/zoom/drag (already in GraphCanvas), hover tooltip with key stats, click → Library deep link (`?view=skills&item=…`) or `/board` project. Legend + mode toggle top-right. |
| Performance | Node cap with "top N by activity + search to pin" if counts ever exceed ~200 nodes; fine for current scale (≤10 agents, ≤10 skills, tasks bounded by board). |

## Tasks

- [ ] Extract `src/shared/components/graph/{ForceGraph.tsx,useForceGraph.ts}`
      from cerebro's GraphCanvas; migrate cerebro to it; visual regression
      check on `/segundo-cerebro`.
- [ ] `src/features/deck/lib/graph-model.ts` — pure builders:
      `buildAgentsGraph(inventory, fleet)` / `buildProjectsGraph(projects,
      tasks)` → `{nodes, links}` (unit-testable).
- [ ] `MapView.tsx` — mode toggle, legend, tooltips, click-through wiring.
- [ ] Empty states (no fleet configured / no projects yet).
- [ ] i18n + themes + mobile (graph gets full-bleed height, controls overlay).

## Acceptance

- Agents mode shows the real fleet: every agent, its skills, delegation edges
  matching `agent_fleet_config`; events-scout ↔ local-events-scout edge
  visible.
- Projects mode mirrors `/board`: same projects, colors, open-task counts.
- `/segundo-cerebro` graph is pixel-equivalent after the extraction (manual
  before/after check).
- Clicks land on the right Library card / board project.
- Typecheck/i18n-lint/build clean + phase QA in both themes.

## Upstream

PR to origin after phase QA (call out the cerebro refactor explicitly for review).
