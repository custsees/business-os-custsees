# PRP 04 — Finance agent + brain memory

> **Status: PROPOSED.** Part of the family-finance epic (see `README.md`).
> Depends on PRP 03 (skill/tools exist to equip).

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
