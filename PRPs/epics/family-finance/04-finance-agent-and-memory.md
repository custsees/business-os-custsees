# PRP 04 — Finance agent + brain memory

> **Status: ✅ IMPLEMENTED** (2026-07-27). Part of the family-finance epic
> (see `README.md`). Depends on PRP 03 (skill/tools exist to equip).
>
> ### Verified live
>
> - **Memory write path.** `POST /api/cerebro/memory` wrote into the real
>   `MEMORY_ROOT`; frontmatter parses, `MEMORY.md` gained exactly one line (the
>   existing hand-written line untouched), and re-posting the same `name`
>   returned `created: false` with still one index line — idempotent per memory.
> - **The brain renders them.** Building the graph directly against the folder:
>   3 QA nodes with correct `type`/`description`, and the `[[wiki]]` link between
>   consecutive months resolved into a real edge. A link to a not-yet-written
>   month surfaced under `meta.brokenRefs` — the intended dangling thread, not an
>   error. (Note: the graph dedups edges by *unordered* pair, so a mutual link is
>   one edge, not two. Pre-existing behavior.)
> - **Traversal and slug validation.** `../../escape`, `not a slug`,
>   `Upper-Case`, `finanzas/bbva` and `""` all refused; bad `type` refused; empty
>   `description` refused with the reason (it is what recall matches on).
> - **`MEMORY_ROOT` unset → 503** with a message telling the caller to say memory
>   was skipped and carry on.
> - **The `finance` agent** resolved in the daemon with exactly its 12 tools —
>   no board, calendar or canvas tool in the set.
> - **Role gating.** `allowedAgentIds('member', fleet)` → `[]`; a member forging
>   `agentId: 'finance'` resolves to `undefined`, and to the member-visible agent
>   when one exists — never to `finance`.
> - `npm test -w daemon` 85/85, both typechecks, build, `i18n:lint`.
> - All QA memories deleted and `MEMORY.md` restored to its original content.
>
> ### Deviations from the plan above
>
> - **The finance agent gets 12 tools, not the "four PRP 03 doc tools".** The
>   pipeline has six document tools, and it also needs `Read` (to read the PDF at
>   all) and `notify_owner` (the monthly rollup's whole point is telling the owner
>   a close is missing). Still least-privilege — the test asserts no board,
>   calendar or canvas tool can reach it.
> - **`visibleToRoles` in `agents.example.json` is documentation, not
>   enforcement.** Found while writing the test: the daemon's file-based schema
>   doesn't parse that field at all — role gating is app-side
>   (`src/lib/agent-access.ts`) and only exists for Supabase-backed fleets. The
>   example carries it because it describes the row to create; an installation
>   running purely from `agents.json` has no per-agent role filter. Called out
>   in the test rather than left as a false impression.
> - **Memory frontmatter carries `source: agent` / `written_by` / `updated_at`**,
>   beyond the shape the plan specified. Once a folder holds both curated and
>   generated notes, being unable to tell them apart is what would make the brain
>   untrustworthy as a record of what its owner thinks.
> - **`resolveMemoryRoot()` is exported from the reader** rather than the writer
>   re-deriving the layout. Two resolvers that disagree would write files the
>   graph silently never renders.
> - **The seed row was inserted directly** (service-role) plus a daemon reload,
>   rather than through the Settings UI — same table, same shape, and it can be
>   edited from Settings from now on.
>
> ### Not verified here
>
> - Delegation actually firing (`operator` → `finance`) in a live turn, and the
>   monthly rollup cron's real run — both need model turns this pass didn't spend.
> - A real `member` session against `/api/chat/agents` (needs a second user; the
>   policy function itself is verified).
> - The chat agent panel / Settings / Deck rendering the new agent's avatar+color.

## Goal

Two deliverables: (1) the dedicated **`finance` fleet agent** — persona,
scoped tools/skills, delegation, role visibility — created the supported way
(a row in `agent_fleet_config`); (2) the **memory write path**: every
processed statement becomes a markdown memory under `MEMORY_ROOT`, plus a
monthly rollup, so the brain's Neuronas room accumulates financial history
across months and years with zero brain-side changes.

## Verified ground truth

- Fleet rows: `agent_fleet_config` (`id, name, description, persona, model,
  effort, is_default, is_active, tools, skills, can_delegate_to,
  visible_to_roles, avatar, color`) — Settings-editable, daemon hot-reloads
  via `POST /agents/reload` (PRPs 13, 22).
- Delegation: `canDelegateTo` on the **caller** — to let the default
  assistant hand finance questions to the new agent, the *assistant's* row
  gains `finance` in `can_delegate_to` (opt-in, `daemon/README.md`).
- `MEMORY_ROOT` is read by `src/features/cerebro/server/graph.ts`
  (Claude-Code-memory shape, PRP 12: flat dir, frontmatter
  `name`/`description`/`metadata.type`, `MEMORY.md` index, `[[wiki]]` links).
  **Nothing writes it today.** The app can reach the path (it already reads
  it); the daemon may be a different container on the VPS (`DEPLOY.md`) — so
  the write endpoint must live **app-side**, and the daemon calls it like
  every other app API. This follows the AGENTS.md divergence note: "memory
  lives app-side."

## Design

### Memory write endpoint — `POST /api/cerebro/memory`

Bearer or owner-session auth. Body:
`{ name, description, type: 'reference'|'project', content, links?: string[] }`.

- Validates `name` as kebab-case slug; refuses path traversal; writes
  `MEMORY_ROOT/<name>.md` with the exact frontmatter shape Neuronas parses
  (PRP 12), body = `content` with `[[link]]` lines appended.
- Upserts: same `name` overwrites (statement memories are idempotent per
  statement; re-processing shouldn't duplicate nodes).
- Appends/updates the one-line entry in `MEMORY.md` (create the index if
  absent).
- If `MEMORY_ROOT` is unset → `503 { error: 'MEMORY_ROOT not configured' }` —
  the tool reports it honestly; ingestion still succeeds (memory is
  best-effort, the ledger is the source of truth).
- Generic by design (any agent/module can store memories) — not finance-named.

### Daemon tool + skill wiring

- New tool `store_memory` (`daemon/src/agent/tools/memory.ts`) → the endpoint
  above. Added to `DAEMON_ALLOWLIST_IDS`.
- `statement-ingestion`'s `skill.json` gains `store_memory`; its `SKILL.md`
  gains the memory step: after a document is `processed`, write
  `finanzas-<institution>-<yyyy-mm>` — description = one-line summary
  (closing balance, delta, notable events); content = period, balances,
  totals by category, anomalies; links = `[[finanzas-<institution>-<prev-month>]]`
  + `[[finanzas-resumen-<yyyy>]]` so the constellation chains chronologically.

### The `finance` agent (config, not code)

Seed via Settings (this installation) + `daemon/agents.example.json` entry
(template installations). Row:

- `id: finance`, name "Finanzas", description, `avatar: 💰` + a color
  (PRP 22 fields), `visible_to_roles: ['owner','admin']` (matches finance RLS
  posture — members never see finances).
- `tools`: the finance set only (`query_finances`, `add_movement`, the four
  PRP 03 doc tools, `store_memory`, `search_history`) — least privilege: no
  board/calendar/canvas tools.
- `skills`: `finance-analyst`, `statement-ingestion`.
- Persona (es): the family's finance operator — precise with numbers, never
  invents figures, always cites period/source document, proactive about
  anomalies (a subscription that jumped, runway shortening, an interest-rate
  change on a loan statement).
- Default assistant's row: add `finance` to `can_delegate_to`.

### Monthly rollup cron

`daemon/crons.json` job `finance-monthly-memory` (1st of month, `agentId:
finance`): query the closed month (`query_finances` 30d + documents list),
write memory `finanzas-resumen-<yyyy-mm>` (income vs burn, net-worth delta,
per-account closing balances, category movers), and nudge the owner (existing
Telegram delivery config, PRP 14) that a monthly close (`add_snapshot`) is due
if none exists for the month.

## Files

- `src/app/api/cerebro/memory/route.ts` — new.
- `daemon/src/agent/tools/memory.ts` — new; `tools/index.ts` register.
- `daemon/skills/statement-ingestion/` — add tool + memory step.
- `daemon/agents.example.json`, `daemon/crons.example.json` — finance agent +
  rollup cron examples.
- `daemon/test/` — golden: memory tool schema, skill tool-union includes
  `store_memory`.
- `docs/ARTIFICIAL-BRAIN.md` — document the write endpoint (the room is no
  longer strictly read-only; keep the honest framing: curated + agent-written).

## Acceptance criteria

- Processing a statement (PRP 03 flow) also produces
  `MEMORY_ROOT/finanzas-<institution>-<yyyy-mm>.md` with valid frontmatter;
  Neuronas renders the node and its `[[links]]` resolve once neighbors exist;
  `MEMORY.md` gained the pointer line.
- Re-processing overwrites the same memory (no duplicate nodes).
- `finance` agent: appears in the chat agent panel (owner/admin only, avatar
  + color), in Settings → Agentes, and in the Deck's Agents library with its
  two skills — zero deck code touched.
- Delegation: asking the default assistant a finance question can hand off to
  `finance` (run bus shows `agentId: finance`, `delegatedBy: <assistant>`).
- With `MEMORY_ROOT` unset, ingestion still completes; the turn output states
  memory was skipped and why.
- Monthly cron dry-run (`POST /schedule/finance-monthly-memory/run`) writes
  the rollup memory + Telegram nudge.

## Verification

1. End-to-end: upload → process → check ledger + memory + Neuronas render.
2. Role check: a `member` session's `/api/chat/agents` does NOT list
   `finance`.
3. `npm test -w daemon` + typecheck/build/i18n:lint clean.
