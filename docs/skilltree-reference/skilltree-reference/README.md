# SkillTree reference pack

Drop this whole folder into the repo (suggested: `docs/skilltree-reference/`).

**Start here → [`CLAUDE_CODE_BUILD_REFERENCE.md`](./CLAUDE_CODE_BUILD_REFERENCE.md)**

That document is the entry point for Claude Code. It sequences the work:
Phase 0 discovery → EPICs → PRPs → build. It instructs Claude Code **not** to
write application code until discovery is complete and approved.

## Contents

| Path | What it is |
|---|---|
| `CLAUDE_CODE_BUILD_REFERENCE.md` | **Read first.** Discovery plan, canonical schema, EPICs, PRP template, risks, definition of done |
| `skilltree_jobs_canonical.json` | **Primary data input.** All 165 jobs + 78 skills, one normalised schema, stable ids |
| `skilltree_chart_rebuild_spec.md` | CHART view spec — layout math, tokens, DOM anatomy, interactions |
| `screenshots/` | 20 images — every CHART component and state |
| `skilltree_map_rebuild_spec.md` | MAP view spec — polar layout, state machine, node encoding, constants |
| `screenshots-map/` | 17 images — every MAP state |
| `source-extracts/` | Per-lane extracts the canonical file was built from. Human-readable `.md` + raw `.json`. Reference only — build against the canonical file |

Keep `screenshots/` and `screenshots-map/` as siblings of the two spec files;
the images are referenced by relative path and will stop rendering if moved.

## Data at a glance

7 departments · 165 jobs · 78 skills

| Autonomy | Count | | Presentation | Count |
|---|---|---|---|---|
| `autonomous` | 94 | | `staged` (has wave) | 137 |
| `assisted` | 35 | | `always_on` (no wave) | 28 |
| `manual` | 36 | | | |

Per department: Sales 26 · Deals 28 · Marketing 27 · Operations 23 ·
Intelligence 21 · Customer 18 · Back Office 22.

Use these numbers as test fixtures — they are verified against the live source.

## Two things to know before building

1. **The two source views disagreed.** MAP used `manual` where CHART used
   `human-led`, and MAP omits 28 jobs entirely (they have no wave, so no tree
   position). The canonical file resolves this with a `presentation`
   discriminator. Any filter must decide explicitly whether it includes
   `always_on` jobs.

2. **The job content is SkillTree's copy.** Whether we ship it verbatim,
   paraphrase, or use only the structure is unresolved — see §9 of the build
   reference. Settle it before EPIC E1.
   **Update (PRP 08):** This folder is a build-time brief ONLY. The deployed 
   autonomy module (`/autonomia`, see `docs/AUTONOMY-MAP.md`) ships 100% 
   original prose (D3). This reference material must never be deployed 
   to a client installation. MAP view is a deferred epic that will use the 
   `skilltree_map_rebuild_spec.md` when built.

Extracted from skilltree.altari.ai on 2026-07-31.
