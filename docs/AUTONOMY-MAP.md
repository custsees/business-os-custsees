# Autonomy Map (`/autonomia`)

The Autonomy Map is a white-label module designed for businesses to track and manage their migration from manual processes to AI-assisted and autonomous systems. It answers questions that the `/deck` and `/capabilities` modules don't: *what processes do we have, and which ones are currently running on their own?* 

This module provides a bird's-eye view of your entire organization's workflow automation progress, acting as a live status board for AI adoption rather than just a list of technical agents.

## Turning it on

The Autonomy Map is disabled by default to keep the interface clean for installations that don't need it. 

To enable it, navigate to **Settings → Módulos**. There you will find an option to enable the `business` module. 
- **Business**: Shows the full organizational board (7 departments, 165 jobs).
- **Family**: This mode is reserved for a future household-departments version (currently displays a "Reserved" notice).

## The model

The catalog is built around a rigorous taxonomy:
- **Departments (7):** Sales, Deals, Marketing, Operations, Intelligence, Customer, Back Office.
- **Jobs (165 total):** Represent specific responsibilities. 
  - **Staged (137):** Discrete processes that are migrated across a maturity ladder (e.g. from manual → assisted → autonomous).
  - **Always-on (28):** Continuous flows (like background reporting or cron jobs). These skip the stage column entirely and are displayed in a distinct `AlwaysOnBand` component at the bottom of each department.
- **Autonomy Levels (3):**
  - Manual (94)
  - Assisted (35)
  - Autonomous (36)
- **Skills (78):** Component blocks that can be assigned to jobs to grant them the abilities they need.

*Note: Whenever counts are displayed on the screen, they explicitly state what they include to ensure you don't confuse staged vs. always-on metrics.*

## Status, notes and the evidence rule

Jobs go through a lifecycle from `not_started` → `in_development` → `live`.

The system strictly enforces an **evidence rule** when marking a job as `live`:
- A job marked `live` **must** be linked to a concrete artifact (an agent, skill, or cron) using the `LinkPicker`.
- If an agent or human attempts to push a job to `live` without a link, they will receive a `422 Unprocessable Entity` error from the API (`PATCH /api/autonomy/state`), *unless* they explicitly supply the `selfReported: true` flag. 
- A `selfReported` live job indicates that the process is running autonomously outside of the platform, and will display a warning hint in the UI. 

This ensures that the progress counters reflect genuine, provable automation.

## Linkage

A job connects to a real skill, agent, or cron via the `LinkPicker` component on the job's drawer. 
- Suggestions are never auto-applied; they are explicit bindings.
- Once linked, the `linkedLabel` is denormalized and saved on the state row so that members (who cannot load the full Deck inventory due to RLS) can still see what artifact is powering the job. 
- Note that if an artifact is renamed in `daemon/agents.json` or `skills/`, the `linkedLabel` can go stale. The `CoverageView` includes a drift signal to detect missing references.

## Operating it as an agent

The daemon exposes three powerful MCP tools via `/api/openclaw/action` to interact with the catalog:

| You want to | Do this |
|---|---|
| Query the catalog | Use the `query_jobs` tool with `{ department?, autonomy?, status?, presentation? }`. If the user wants to see what to migrate, filter by `presentation: "staged"`. For background tasks, use `presentation: "always_on"`. |
| Update a job's progress | Use the `update_job_status` tool with `{ jobId, status, notes, selfReported }`. To push a job to `live` without a linked artifact, you **must** pass `selfReported: true`. |
| Link a job | Use the `link_job` tool with `{ jobId, link: { kind: "agent"\|"skill"\|"cron", ref, label } }`. The server validates that the artifact exists in the `/deck` inventory before persisting the link. |

*If the module is turned off in Settings, all tools correctly return a soft "Module disabled" response (`404`) instead of a `403 Forbidden` error, so the agent can report its absence naturally.*

## The catalog

The job definitions are stored entirely in code, not in the database. The single source of truth is:
- `src/features/autonomy/data/catalog.json` (Structure)
- `src/features/autonomy/data/copy.{en,es}.json` (Prose & Translations)

**Modifying the catalog:**
To change a description, edit the `copy.*.json` files, run `npm run validate:autonomy` to ensure structure matches translations, and open a PR. 

**Changing an ID:**
Changing a job `id` is a breaking change because the database (`autonomy_job_state`) tracks progress by `jobId`. If you rename an ID, the old state row will be orphaned and the job will reset to `not_started`. 

## Maintenance

If job IDs are removed or renamed in the catalog, their corresponding state in the database becomes an orphan. You can query for orphans using:
```sql
SELECT state.job_id
FROM autonomy_job_state state
WHERE state.job_id NOT IN (/* list of all current catalog IDs */);
```
Progress events are tracked immutably in `autonomy_job_events`. The `actor_id` allows distinguishing human actions from agent actions (if `null`, it was updated by an agent). 

If a linked artifact is renamed in the fleet, the `linkedRef` pointer becomes invalid. The `CoverageView` highlights broken links, and they can be cleared via the UI or the `link_job` tool (passing `unlink: true`).

## What this is not

- **No MAP view yet**: The third core tab (MAP) is reserved for a future epic.
- **No custom jobs**: The catalog is static and curated; users cannot create their own job definitions via the UI.
- **Licensing**: The structural inspiration stems from a public reference, but **all shipped prose is completely original**. The `docs/skilltree-reference/` directory contains build-time briefs used during drafting and must **not** be deployed to a client installation.
