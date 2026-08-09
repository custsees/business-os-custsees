# PRP 03: Chat-Native Creation Tools (`create_skill`, `create_cron`)

> **Epic:** Fleet Self-Service Authoring (`fleet-self-service-authoring`)
> **Status:** Proposed, not started.
> **Dependencies:** PRP 01 for `create_skill` (needs `daemon_skills`).
> `create_cron` has no dependency on PRP 01 or 02 and could ship standalone
> if sequencing pressure demands it.
> **Branch:** `feat/chat-native-creation-tools`, off `main`. Commit by
> phase (tool files → registration in `tools/index.ts` → app action route
> → `NewCronJobModal` UI fix → docs), PR to `main` when done — see the
> epic README's "Implementation workflow" section for the full process.

---

## Goal

Give agents two new, narrowly-scoped MCP tools — `create_skill` and
`create_cron` — so a non-technical user can ask for either conversationally
("make a skill that summarizes local news," "add a finance check-in every
payday") instead of needing to open a settings screen, and so a coding-agent
session asked to do this kind of work (like the real incident that motivated
this epic — see the epic README) has a real, safe tool instead of falling
back to raw filesystem access it correctly doesn't have. Also fixes a real,
adjacent UI gap found while researching this PRP: `NewCronJobModal.tsx`
can't set `agentId` or `telegram`, even though the underlying API already
supports both.

## Ground truth

- `daemon/src/agent/tools/tasks.ts` — the exact pattern every existing
  business-os tool follows: `tool(id, description, zodShape, async (args) =>
  action({ action: id, ...args }))`, where `action()` is a thin
  `mcFetch('/api/openclaw/action', { body: payload })` wrapper. New tools
  should follow this shape exactly for anything that talks to the app.
- `src/app/api/openclaw/action/route.ts` — `baseSchema.extend({ action:
  z.literal('create_task'), ...fields })` per action, a `switch
  (payload.action)` dispatch (`route.ts:801+`), each case calling a
  `handleX(supabase, payload)` function. `create_skill` slots in here as one
  more case, reusing the same bearer-token auth every other action already
  has — **no session/role check inside this route**, matching every
  existing action; the trust boundary is "which agent has this tool in its
  `effectiveAllowedTools`," enforced one level up in the daemon (see below),
  exactly how `create_task`/`add_movement`/etc. already work today.
- `daemon/src/agent/tools/delegate.ts` — **the exact pattern for avoiding a
  circular import.** `registry.ts` imports `tools/index.ts` (for
  `BUSINESS_OS_TOOL_NAMES`/`qualifyToolId`/etc.), which imports every tool
  file including whichever new file defines `create_skill`/`create_cron` —
  so a **static** top-level `import { registry } from '../registry.js'` (or
  `import { scheduler } from '../../scheduler/scheduler.js'`, which itself
  imports `registry.js`) inside a new tool file would be circular, exactly
  the problem `delegate.ts`'s own comment documents. Use the same fix:
  `const { registry } = await import('../registry.js')` **inside the tool
  handler function**, not at module top level. `create_cron` needs the same
  treatment for `scheduler.js`.
- `daemon/src/scheduler/scheduler.ts`'s `create(input: unknown):
  MutationResult` — already does exactly what `create_cron` needs:
  zod-validates via `cronJobSchema`, checks for a duplicate id, validates
  the cron expression, persists via `writeCronConfig()`, and — critically —
  calls `this.schedule(job)` immediately if `shouldScheduleJob` allows it,
  so the cron is **live in-process the instant this returns**, no restart,
  no reload signal needed (unlike agents/skills, which go through Supabase
  and need the reload signal).
- `daemon/src/scheduler/types.ts`'s `cronJobSchema` — confirms the safe
  defaults already built in: `silent` defaults `false`, `enabled` defaults
  `true`, **`telegram` defaults `false`** (no delivery unless explicitly
  requested). `create_cron`'s tool schema should mirror these defaults
  exactly, so an agent that doesn't think to specify `telegram` doesn't
  accidentally get it anyway — it already can't, by construction.
- `daemon/src/agent/tools/autonomy.ts`'s `linkJobTool` (`link_job`) already
  exists and is used by `dev-lead`/`code-agent` — PRP 04 will have the new
  tools call this after building something for a specific autonomy job, but
  that wiring belongs in PRP 04, not here; this PRP only needs to know the
  tool already exists so it doesn't reinvent it.
- **The UI gap**: `src/features/cron/components/NewCronJobModal.tsx` only
  has `label`/`schedule`/`prompt` fields. `useCronJobs.ts`'s `CronJobInput`
  type (and everything downstream of it) already accepts `agentId` and
  `telegram` — the daemon and the API happily take them, the **form**
  simply never asks. Fixed here because `create_cron`'s tool schema needs
  to define validation for exactly these same fields, and leaving the human
  UI unable to do what the chat tool can (or vice versa) would be an
  obviously inconsistent product to ship.
- `AGENTS.md`'s "How YOU operate each module (API, not UI)" table — the
  reference table this file's own header says a coding agent should consult
  first. It currently has no row for creating skills or crons; both new
  tools deserve one, matching the table's existing style (`| You want to |
  Do this |`).

## Tool design

### `create_skill`

```ts
tool(
  'create_skill',
  'Crea un skill nuevo: un paquete de guía + herramientas que un agente puede equipar. ' +
    'Úsalo cuando el usuario pida una capacidad nueva y reutilizable, no una tarea puntual.',
  {
    id: z.string().min(1).regex(/^[a-z0-9-]+$/, 'usa minúsculas, números y guiones'),
    name: z.string().min(1),
    description: z.string().optional(),
    category: z.string().optional(),
    tools: z.array(z.string()).default([]),
    prompt: z.string().min(1).describe('Guía en lenguaje natural — qué hace este skill y cuándo usarlo'),
  },
  async (args) => action({ action: 'create_skill', ...args }),
  { annotations: { title: 'Crear skill' } },
)
```

Handler on the app side (`handleCreateSkill` in `route.ts`, called from the
new `case 'create_skill'`): validate `tools` against the same
`fetchToolAllowlist()`/`unknownTools()` used by `/api/settings/skills`
(PRP 02) — **reuse that validation function, don't duplicate it** — insert
into `daemon_skills`, return `{ok: true, id}`. On success, the daemon tool
handler calls `registry.reload()` directly (in-process, via the dynamic
import above) rather than round-tripping through
`POST /agents/reload` over HTTP to itself.

### `create_cron`

```ts
tool(
  'create_cron',
  'Crea un cron: un prompt que corre en un horario fijo, opcionalmente entregado por Telegram. ' +
    'Úsalo cuando el usuario pida algo recurrente ("cada lunes", "el día 8 de cada mes").',
  {
    id: z.string().min(1).regex(/^[a-z0-9-]+$/, 'usa minúsculas, números y guiones'),
    label: z.string().optional(),
    schedule: z.string().min(1).describe('Expresión cron de 5 campos'),
    prompt: z.string().min(1),
    agentId: z.string().optional().describe('Agente que corre este job — ausente usa el agente por defecto'),
    telegram: z.boolean().optional().describe('true = enviar el resultado por Telegram a los destinatarios configurados por defecto'),
    silent: z.boolean().optional(),
  },
  async (args) => {
    const { scheduler } = await import('../../scheduler/scheduler.js')
    const result = scheduler.create({
      id: args.id, label: args.label, schedule: args.schedule, prompt: args.prompt,
      agentId: args.agentId, telegram: args.telegram, silent: args.silent,
    })
    return result.ok
      ? { content: [{ type: 'text', text: JSON.stringify({ ok: true, id: args.id }) }] }
      : { content: [{ type: 'text', text: JSON.stringify({ ok: false, error: result.error }) }] }
  },
  { annotations: { title: 'Crear cron' } },
)
```

Note the tool's `telegram` param is a plain `boolean` (simpler surface for
an LLM to fill in reliably), translated to the richer
`telegramConfigSchema` union (`true` → broadcast to the allowlist) rather
than exposing the full `TelegramTarget`/array shape to the model — a
specific chat/topic target is still UI-only (via `NewCronJobModal`'s fix
below), matching how much configuration surface is reasonable to ask an LLM
to fill in blind versus what a human should pick from a list.

### `NewCronJobModal.tsx` fix (agent + Telegram fields)

Add:
- An agent picker (`<select>` populated from `capabilities.agentIds`,
  already fetched — check whether `useCronJobs` needs to also fetch
  `GET /agents` for the id→name display, or whether plain ids are
  acceptable in a picker; prefer names if cheaply available).
- A Telegram toggle (`checkbox`, boolean — mirrors the tool's own
  simplified surface above; the richer per-chat/topic target stays an
  edit-after-create action via the existing detail modal, not part of the
  creation form, to keep this PRP's UI surface change small).

## Fixed decisions

| # | Question | Decision |
|---|---|---|
| 1 | Should `create_cron` accept a full `TelegramTarget` (specific chat/topic)? | **No — boolean only** (broadcast-to-allowlist or nothing). A specific group/topic id is not something a user would know to say out loud in chat, and guessing wrong silently misdirects a notification. Editing to a specific target after creation, via the UI, is the safe path for that case. |
| 2 | Does `create_skill` trigger a reload the same way the UI's create does? | **Yes, but in-process** — `registry.reload()` called directly from the tool handler after a successful write, not via an HTTP call to `POST /agents/reload` (the tool is already running inside the daemon process that route exists to notify). |
| 3 | Any additional validation beyond tool-allowlist checking? | **`id` uniqueness** — both `create_skill` and `create_cron` must surface a clear "already exists" error (not a generic 500) if the id collides, since an LLM picking an id has no live uniqueness check before calling the tool the way a UI form's client-side check might have. |

## Files to create / modify

| File | Change |
|---|---|
| `daemon/src/agent/tools/skills-admin.ts` | New — `create_skill` tool, per design above |
| `daemon/src/agent/tools/cron-admin.ts` | New — `create_cron` tool, per design above |
| `daemon/src/agent/tools/index.ts` | Register both in `businessOsServer`'s `tools` array and `BUSINESS_OS_TOOL_IDS` |
| `src/app/api/openclaw/action/route.ts` | New `createSkillSchema`, `handleCreateSkill`, `case 'create_skill'` in the dispatch switch |
| `src/features/cron/components/NewCronJobModal.tsx` | Add agent picker + Telegram toggle, per design above |
| `src/features/cron/hooks/useCronJobs.ts` | If an agent-name lookup is added for the picker, extend `createJob`'s call site accordingly — otherwise unchanged (the type already supports these fields) |
| `AGENTS.md` | New rows in "How YOU operate each module": creating a skill (`create_skill` via `/api/openclaw/action`) and creating a cron (mention it's daemon-native, not app-routed) |
| `daemon/README.md` | Note the two new tools alongside the existing "Tool scoping, skills, delegation" section |

## Verification Plan

### Automated

```bash
cd daemon && npm run typecheck && npm test
npm run typecheck   # app
npm run i18n:lint
npm run build
```

Add a `daemon/test/tools-skills-admin.test.ts` (or similar) exercising the
dynamic-import pattern doesn't throw at module load (a regression test for
the exact circular-import trap this PRP works around — import
`tools/index.js` in isolation and confirm it doesn't blow up, which would
be the symptom of getting the dynamic-import fix wrong).

### Manual (needs `ANTHROPIC_API_KEY`/subscription credential + reachable
Supabase — not available in this authoring environment)

1. Ask `operator` in chat, in plain language, to create a skill. Confirm a
   real `daemon_skills` row appears and the agent's next turn can
   reference it (e.g., equip it on itself if `update_agent`-equivalent
   tooling exists, or confirm via `GET /agents/config`).
2. Ask `operator` to create a cron ("remind me every Monday at 9am to
   review the board"). Confirm `GET /schedule` shows it immediately, no
   restart, and it actually fires at its next scheduled time.
3. Confirm `assistant` (the member-facing, tool-restricted persona) cannot
   call either tool — its `effectiveAllowedTools` doesn't include them,
   verified via `GET /agents/config`.
4. Create a cron via chat with `telegram: true`, confirm it delivers to the
   allowlist on its next run, same as a UI-created one with the equivalent
   toggle.
5. Confirm `NewCronJobModal`'s new fields round-trip correctly — create a
   cron with a non-default agent via the UI, confirm `GET /schedule` shows
   the right `agentId`.
