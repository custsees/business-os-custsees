# PRP 12 — Wire Neuronas to Claude Code's real memory format

> **Status: ✅ Implemented (2026-07-20).** `graph.ts` now auto-detects a second
> "flat" root shape (Claude Code's real memory format) alongside the untouched
> nested/knowledge-compiler mode; frontmatter parsing handles nested
> `metadata.type` + `name`; `[[wiki]]` links resolve via each file's `name:`
> slug before falling back to basename. One bug found and fixed during
> verification: a raw `MEMORY_ROOT` string (not run through `path.normalize`)
> broke the path-traversal guard in `getNodeDetail` whenever the env var used
> forward slashes on Windows — `resolveRoot()` now normalizes once, centrally.
> A second design correction made live: the flat-mode sentinel initially
> required `MEMORY.md` to exist, which incorrectly showed "memory unavailable"
> for a genuinely fresh, zero-memory project (no `MEMORY.md` yet, since it's
> created alongside the first memory) — relaxed to "directory exists" for flat
> mode, since `MEMORY_ROOT` is an explicit opt-in with no ambiguity to resolve.
> Verified against real data: a synthetic flat fixture (filename/name-slug
> mismatch included) resolved correctly; a read-only pass against
> `~/.claude/projects/business-os-custsees/memory` (4 real files) produced 4
> nodes, 3 correctly-resolved wiki edges, 0 broken refs; the existing
> nested-mode fixture was unaffected (one pre-existing, out-of-scope edge case
> confirmed unchanged: a bare `[[x]]` wiki ref from the knowledge layer to the
> memory layer was already unresolved before this change, not a regression).
> This installation's own `MEMORY_ROOT` is now set (`.env.local`, not
> committed) to `~/.claude/projects/business-os-pedrod2g/memory` — confirmed
> live through the actual authenticated `GET /api/cerebro/graph` route
> (temporary `BUSINESS_OS_DESKTOP_EMBED=1` smoke test, reverted immediately
> after) returning `ok: true, fileCount: 0` — correctly wired, honestly empty
> until memories accumulate here. `npm run typecheck`, `npm run i18n:lint`,
> `npm run build` all clean.

## Goal

The Neuronas room (`/segundo-cerebro`, the "KNOWS" room) is documented as reading
`MEMORY_ROOT/.claude/memory/{user,project,feedback,reference}/*.md` — a physical
per-type subfolder layout. That layout does not match how Claude Code's actual,
already-in-use auto-memory feature stores files on disk: a **flat** directory per
project (`~/.claude/projects/<slug>/memory/*.md`), each file's type declared in YAML
**frontmatter** (`metadata.type`), a `MEMORY.md` index that is not itself a memory, and
`[[wiki links]]` between memories that reference each file's frontmatter `name:` slug —
which can differ from its filename. Pointing `MEMORY_ROOT` at this project's real
memory folder today produces nothing, because `graph.ts`'s scanner is looking for
subfolders that were never part of the real format. This PRP teaches the parser to
read the format that's actually there, so Neuronas shows the same curated memory this
assistant has been building up for this project all along — "same as we have been
working," not a parallel, hand-maintained copy of it.

## Why (verified against the real, on-disk memory system + the running parser)

### The documented layout and the real layout are two different things

- `docs/ARTIFICIAL-BRAIN.md:24-28` and `src/features/cerebro/server/graph.ts:1-3,18-20`
  both describe the expected shape: `.claude/memory/{user,project,feedback,reference}/*.md`
  (subfolder = type) plus a separate `.claude/knowledge/{concepts,connections}/*.md`
  layer (frontmatter YAML + `[[wiki]]` links — explicitly commented as "el formato real
  del knowledge-compiler," i.e. a different, coexisting tool, not Claude Code memory).
- `graph.ts:26-33` (`resolveRoot`) requires `MEMORY_ROOT/.claude/memory/MEMORY.md` to
  exist as its detection sentinel, then `graph.ts:369-371` scans
  `MEMORY_ROOT/.claude/memory/{user,project,feedback,reference}/` — four literal
  subdirectories.
- The real, live memory system (the one this assistant has been reading/writing all
  session, per this project's own operating instructions) stores files at
  `~/.claude/projects/<project-slug>/memory/*.md` — confirmed by inspecting three
  populated sibling-project memory folders on this machine
  (`~/.claude/projects/c--repos-business-os/memory/`,
  `.../c--repos-business-os-custsees/memory/`,
  `.../C--repos-dental-mngmt/memory/`): every one is a **flat** directory (no
  `user`/`project`/`feedback`/`reference` subfolders at all), with a `MEMORY.md` index
  at the top and each memory as a sibling `.md` file. There is **no `.claude/knowledge`
  folder anywhere on this machine** — that layer is a separate, optional convention
  this PRP does not touch.
- A real memory file's frontmatter (`.../business-os-custsees/memory/project_multi_deployment_strategy.md`):
  ```yaml
  ---
  name: project-multi-deployment-strategy
  description: Decided strategy for reusing business-os-custsees as a white-label template...
  metadata:
    type: project
    originSessionId: 33f14728-...
  ---
  ```
  Type lives in a **nested** `metadata.type` key, not a bare top-level key and not a
  directory name. `graph.ts:121-150` (`parseFrontmatter`)'s line-by-line regex
  (`/^(\w+):\s*(.*)$/`) only matches unindented top-level keys, so it silently skips
  the indented `type:` line under `metadata:` today — it was written for the
  knowledge-compiler layer's flat frontmatter, not this nested shape.
- **Filenames and `[[wiki]]` targets don't match.** The file above is named
  `project_multi_deployment_strategy.md` (underscores) but is referenced elsewhere as
  `[[project-multi-deployment-strategy]]` (hyphens, from its own `name:` field) —
  confirmed in the same folder's `feedback_git_checkout_caution.md`. `graph.ts:298-345`
  (`resolveRef`) resolves wiki-style refs by basename only; it has no concept of a
  `name:` frontmatter slug, so every real cross-memory link would show as broken.

### This installation's own memory is real, but currently empty — that's expected, not a bug

- `~/.claude/projects/c--repos-business-os-pedrod2g/memory/` (this project's own
  memory folder) currently has **zero files** — this session hasn't saved any memories
  yet for this specific project. Pointing `MEMORY_ROOT` at it will legitimately render
  an empty-but-correctly-wired graph until memories accumulate here, exactly as the
  room is designed to behave ("nothing is inherited" until content exists) — not
  something this PRP needs to seed or fake.

### The `es.json` empty-state copy is also just uncorrected English

- `src/messages/es.json:707-708`'s `emptyStateTitle`/`emptyStateBody` are byte-identical
  to `en.json`'s — missed during the i18n migration. Small, adjacent, worth fixing
  alongside the wording update this PRP already needs to make anyway.

## Fixed decisions

| # | Question | Decision |
|---|---|---|
| 1 | Migrate/copy real memory files into the documented `.claude/memory/{type}/` subfolder shape, or teach the parser to read the real shape? | **Teach the parser.** A copy goes stale the moment this assistant saves its next memory (which lands back in the flat shape) — the code must support the format Claude Code actually produces going forward, not a one-time snapshot. |
| 2 | Replace the existing nested-subfolder scan mode, or add a second mode? | **Add a second, auto-detected mode.** The nested mode is a legitimate, documented, generic "point at any curated markdown corpus" convention for installations that don't use Claude Code's own memory feature (or use a different PKM tool) — it stays exactly as-is. Detection: `MEMORY_ROOT/.claude/memory/MEMORY.md` present → existing nested mode; else the `MEMORY_ROOT` directory itself exists → new flat mode (no `MEMORY.md` requirement — see #8); else unavailable (unchanged honest-empty behavior). |
| 3 | How to resolve `metadata.type` from nested frontmatter? | Extend the existing line-based frontmatter parser to track a `metadata:` block and read its indented `type` line — still not a full YAML parser (consistent with the file's existing "no necesitamos un parser YAML completo" stance), just one more recognized shape. |
| 4 | Unknown/missing `metadata.type`? | Fall back to `'reference'`, documented — mirrors the existing "unknown ids fall back to heuristics" posture already used for cron classification (`cron-taxonomy.ts`) elsewhere in this codebase. |
| 5 | How to resolve `[[wiki]]` links in flat mode? | Build a `name: slug → id` map from every file's own frontmatter first; resolve `[[slug]]` against that map before falling back to basename matching. Necessary because real memory filenames and `name:` slugs can differ (confirmed above), unlike the knowledge-compiler layer where they're conventionally the same. |
| 6 | Where does a node's description come from in flat mode? | The file's own frontmatter `description:` field — it's written by the memory system for exactly this purpose (a one-line, specific summary), so no separate curated index file is needed the way the nested mode relies on `MEMORY.md`'s bullet list. |
| 7 | What does *this* installation's `MEMORY_ROOT` get set to? | `~/.claude/projects/c--repos-business-os-pedrod2g/memory` — this project's own, real, ongoing memory folder (not a sibling project's history, and not a copy). It's currently empty; Neuronas will correctly show nothing until memories accumulate here, same as any fresh installation. |
| 8 | Should the flat-mode sentinel require `MEMORY.md` to exist (mirroring the nested mode's sentinel)? | **No — found live during verification.** This installation's own memory folder had zero files (not even `MEMORY.md`, which is only created alongside the *first* memory). Requiring it would show the broken "memory unavailable" state for exactly the honest-empty case this PRP needs to support. `MEMORY_ROOT` is already an explicit, deliberate opt-in — unlike the nested mode's generic-path detection, there's no ambiguous directory to rule out, so flat mode only needs the directory to exist. |

## Design — `src/features/cerebro/server/graph.ts`

- `resolveRoot()` returns `{ root: string; mode: 'nested' | 'flat' } | null` instead of
  a bare string — checks `.claude/memory/MEMORY.md` (nested) first, then `MEMORY.md`
  directly at the candidate root (flat).
- New `scanFlatMemory(root: string): Promise<ParsedFile[]>` — lists `*.md` directly
  under `root` (excluding `MEMORY.md` itself), for each file:
  - Extends `parseFrontmatter` (or a sibling `parseFrontmatterNested`) to also return
    `name: string | null` and a `metadata.type` value.
  - `id = memory/<filename>` (keeps the existing `memory/…` id namespace so
    `SAFE_ID`/`getNodeDetail`'s path-safety regex needs no change in shape, only in
    how the id maps back to an absolute path for this mode).
  - `type` = mapped `metadata.type` (must be one of `user|project|feedback|reference`,
    else `'reference'`).
  - `description` = frontmatter `description:` (already curated), falling back to
    `firstHeading`/`humanize` only if absent.
  - `excerpt`/`date`/`lines` computed the same way as the existing memory scan (strip
    frontmatter, first real paragraph; `dateFromFilename` → mtime fallback, since these
    files don't carry an explicit `date:` field).
  - `rawRefs` = `[[wiki]]` matches from the body (reuse `extractKnowledgeRefs`'s wiki
    regex), tagged `kind: 'wiki'`.
- `buildGraphUncached()` branches on `mode`: `'nested'` keeps today's per-subdir scan
  loop unchanged; `'flat'` calls `scanFlatMemory` once and skips the knowledge-layer
  scan entirely (no `.claude/knowledge` folder exists in this mode by definition).
- Link resolution: before falling back to `resolveRef`'s existing basename logic, try
  resolving a raw `[[slug]]` ref against a `nameToId: Map<string, string>` built while
  scanning (populated only in flat mode, empty otherwise — zero behavior change for
  nested-mode/knowledge-layer resolution).
- `getNodeDetail(id)`: absolute-path resolution branches on `mode` too — nested mode
  keeps `path.join(root, '.claude', id)`; flat mode strips the `memory/` id prefix and
  reads `path.join(root, filenamePart)` directly (root already *is* the memory folder).
  The existing path-traversal guard is kept, adjusted to check containment under
  `root` for flat mode instead of `root/.claude`.

## Files to create / modify

| File | Change |
|---|---|
| `src/features/cerebro/server/graph.ts` | Flat-mode detection, scan, frontmatter (nested `metadata.type` + `name`), link resolution via `name:` slug map, `getNodeDetail` path branch — as designed above. |
| `docs/ARTIFICIAL-BRAIN.md` | Document both root shapes under Neuronas: the existing generic corpus convention, and the new "point it at your own Claude Code project memory folder" path (with the exact `~/.claude/projects/<slug>/memory` pattern and why the two folders can look different day to day). |
| `.env.example` | Update the `MEMORY_ROOT` comment to mention both supported shapes and give the Claude-Code-memory path as the common case. |
| `src/messages/en.json` / `es.json` | Reword `cerebro.neuronas.emptyStateTitle`/`emptyStateBody` to describe both shapes briefly; fix `es.json`'s copy being byte-identical English. |
| `.env.local` (this installation only, not committed) | Set `MEMORY_ROOT=C:\Users\pedro\.claude\projects\c--repos-business-os-pedrod2g\memory`. |

## Acceptance criteria

- [ ] With `MEMORY_ROOT` pointed at a real Claude Code project memory folder that has
      at least one file (e.g. `~/.claude/projects/c--repos-business-os-custsees/memory`,
      used only for a manual verification pass, not copied into this repo), `GET
      /api/cerebro/graph` returns `ok: true` with nodes for every `.md` file there,
      correct `type` per `metadata.type`, and edges resolving real `[[wiki]]`
      cross-references (verified against `project_multi_deployment_strategy.md` ↔
      `project_i18n_migration_status.md`'s mutual `[[…]]` references).
  - [ ] `MEMORY.md` itself never appears as a node (it's an index, not a memory).
- [ ] With `MEMORY_ROOT` unset, the room still shows the existing honest empty state
      (`reason: 'memory_unavailable'`) — no regression.
- [ ] The existing nested-subfolder mode (`.claude/memory/{type}/*.md` +
      `.claude/knowledge/{concepts,connections}/*.md`) is unaffected — a fixture using
      that shape produces identical output to before this change.
- [ ] `es.json`'s Neuronas empty-state copy is genuinely Spanish, not a duplicate of
      `en.json`.
- [ ] `npm run typecheck`, `npm run i18n:lint`, `npm run build` all clean.

## Verification

1. Point `MEMORY_ROOT` at a real, populated Claude Code project memory folder (a
   read-only check against an existing sibling project's folder on this machine, never
   written to) and hit `GET /api/cerebro/graph` directly; confirm node count, types,
   and at least one resolved wiki edge.
2. Unset `MEMORY_ROOT` and confirm the empty state is unchanged.
3. Set `MEMORY_ROOT` to this project's own memory folder
   (`~/.claude/projects/c--repos-business-os-pedrod2g/memory`) — confirm the graph
   loads with `ok: true` and zero nodes (since nothing has been saved there yet),
   proving the wiring is correct and ready for content as this assistant keeps working
   on this project.
4. Manually add one throwaway memory-shaped `.md` file to a scratch flat-mode
   directory and confirm it round-trips through the graph, then remove it.

## Future phase (explicitly out of scope here)

- Auto-selecting `MEMORY_ROOT` (e.g. deriving the project slug from `cwd` the way
  Claude Code itself does) so an installation never has to hand-set the path — left
  manual for now since the slug derivation rule isn't part of this app's own code and
  would be guessing at an external convention.
- Any write path from Neuronas back into memory files — the room stays strictly
  read-only, unchanged from today.

## Upstream contribution note

The parser change lives in shared code (`src/features/cerebro/server/graph.ts`, docs,
i18n) — every installation of this template that uses Claude Code (which the whole
`AGENTS.md` operating model assumes) hits the same mismatch the moment it points
`MEMORY_ROOT` at its own real memory folder instead of a hand-built fixture. Implement
here, verify, then open a PR to the origin repo, same pattern as PRPs 07-11.
