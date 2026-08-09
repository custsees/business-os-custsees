# PRP 06: Custom Tool Creation — Webhook Tools

> **Epic:** Fleet Self-Service Authoring (`fleet-self-service-authoring`)
> **Status:** ✅ **Approved (2026-08-08).** The recommended defaults in
> "Locked decisions" below are confirmed, not just proposed — this PRP is
> now implementation-ready, same bar as 01–05. Scope stays exactly what was
> approved: URL-embedded-auth webhooks only, owner/admin UI-only, no
> chat-tool creation path. Anything under "What this PRP is NOT building"
> is out of scope until a separate, future decision reopens it.
> **Dependencies:** none technically, but should land after 01–03, so
> `create_skill`'s validation/reload/dynamic-import patterns exist to
> mirror rather than being invented twice.
> **Branch:** `feat/custom-tool-webhooks`, off `main`. Commit by phase
> (migration + `custom-tools.ts` → `registry.ts`/`engine.ts` wiring →
> app CRUD routes → UI tab → `McpTab` copy update), PR to `main` when
> done — see the epic README's "Implementation workflow" section.

---

## The question this PRP answers

The owner asked whether users can create new **tools** the same self-service
way this epic lets them create skills and crons. The honest answer is
**not the same way** — and this document explains why, then proposes the
one shape that *can* be done safely, with the scope deliberately cut down
once a second gap surfaced while designing it.

## Why a "tool" is not a "skill"

Every existing tool (`daemon/src/agent/tools/*.ts`, e.g. `create_task` in
`tasks.ts`) is `tool(id, description, zodSchema, async handler)` where
`handler` is real TypeScript that runs inside the daemon process — usually
an `mcFetch()` call to a specific, hardcoded app API route
(`daemon/src/agent/tools/index.ts`'s own comment: *"Cada herramienta
business-os es una llamada HTTP fina a las rutas de la app"*). A **skill**
(this epic's PRP 01/02) never defines new behavior — it only *bundles*
tools that already exist, plus a prompt fragment. A **cron** (PRP 03) never
defines new behavior either — it schedules an *existing* agent to run an
*existing* prompt. Neither can, even in principle, do something the fleet
couldn't already do; they only compose and schedule.

A genuinely new **tool** is different in kind: it has to *do* something the
daemon doesn't already do. There are exactly two ways to make that
data-driven (no new TypeScript file, no restart) instead of code:

1. **Let the tool's "handler" be a code string, executed at runtime** —
   this is arbitrary code execution. Rejected outright: it's the identical
   risk class `ALLOW_CODING_TOOLS` gates, which this repo hardened the same
   day this epic was scoped (see the epic README's "Live incident"), and
   letting a *skill/tool definition* smuggle in what a *daemon-wide flag*
   was just locked down to prevent would undo that work.
2. **Let the tool's "handler" be a declarative HTTP call** — a URL, method,
   and (optionally) a request template, executed generically by one shared
   TypeScript function the daemon already has. This is buildable, bounded,
   and has real, safe precedent elsewhere in this codebase (see next
   section). **This PRP proposes only this option.**

## The primitive: a webhook tool

`daemon_custom_tools` — named to avoid the same "skills" collision
`docs/AGENT-TAXONOMY.md` §1 already fixed once, mirroring `daemon_skills`'s
own naming rationale:

```sql
-- fleet-self-service-authoring epic PRP 06 — user-defined webhook tools.
-- Each active row becomes a real, individually-named MCP tool, constructed
-- fresh per turn (see "Daemon execution" below) alongside daemon_skills'
-- remote skills — never a static import, since these are genuinely
-- per-installation, runtime-defined tools.
--
-- URL-embedded auth ONLY (v1, locked decision 2): no header/token column
-- exists on this table on purpose. This app has no secret-storage
-- primitive today (CredentialsTab.tsx is explicitly status-only) — adding
-- one is real infrastructure work that deserves its own review, not a
-- rushed side effect of this table. A long, unguessable webhook URL is the
-- only auth shape v1 supports, same as Slack/Discord/Zapier incoming
-- webhooks.
create table if not exists public.daemon_custom_tools (
  id             text primary key,
  name           text not null,
  description    text not null,          -- what the LLM reads to decide when to call it
  method         text not null default 'POST' check (method in ('GET', 'POST', 'PUT', 'PATCH')),
  url_template   text not null,           -- MAY contain {paramName} placeholders
  body_template  text,                    -- JSON text, same placeholder substitution; null for GET
  input_params   jsonb not null default '[]',
    -- [{name, type: 'string'|'number'|'boolean', description, required}]
  is_active      boolean not null default true,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

drop trigger if exists set_updated_at on public.daemon_custom_tools;
create trigger set_updated_at before update on public.daemon_custom_tools
  for each row execute function public.set_updated_at();

alter table public.daemon_custom_tools enable row level security;
-- Same posture as daemon_skills/agent_fleet_config: service-role only, via
-- owner/admin-gated Settings routes and the daemon's gateway-token route.
```

- `id` is the tool's own MCP name (`^[a-z0-9_]+$`, matching the SDK's tool-
  name constraints, not just this app's usual `[a-z0-9-]+` slug charset —
  validate this explicitly at create time, it's stricter than the
  `daemon_skills`/`agent_fleet_config` id pattern).
- `description` is exactly what the LLM sees to decide when to call it —
  same role `create_task`'s description string plays today. Require it
  non-empty; an undescribed tool is unusable by an agent.
- `input_params` becomes the tool's zod object at construction time (see
  "Daemon execution" below) — a flat parameter list, not a full JSON Schema
  editor; this is the simplest shape that still lets the LLM pass typed
  arguments.
- `url_template`/`body_template` support `{paramName}` substitution from
  the input args at call time.

### The gap this design surfaced: there is no secret-storage primitive in this app today

`src/features/capabilities/components/tabs/CredentialsTab.tsx`'s own
comment is explicit: *"status only, NEVER a value"* — every credential this
app knows about today is an environment variable, set at deploy time,
never entered through the UI. **There is no existing flow anywhere in this
codebase for a user to type in a new secret (an API key, a bearer token)
and have the app store it safely.** Building one — encryption at rest, a
write-only input field, a plan for rotation/revocation — is real,
security-sensitive infrastructure work in its own right, and doing it
*implicitly*, as a side effect of "let users add webhook tools," would bury
a decision that deserves its own explicit review.

**Recommended v1 scope, to avoid needing that infrastructure at all:**
support only webhooks whose auth is embedded in the URL itself — the same
shape Slack/Discord/Zapier "incoming webhook" integrations already use
(a long, unguessable URL *is* the secret; no separate header/token field).
`daemon/src/security.ts`'s existing `validateUrl()` (anti-SSRF: blocks
private/internal ranges and non-http(s) schemes, already used for
attachment image downloads in `engine.ts`) is reused unchanged to validate
the stored URL both at creation time and at call time. **Explicitly
deferred, not built here:** a separate header/bearer-token field, which
would require the secret-storage decision above to be made first, by
product/security, outside this PRP's scope.

### Daemon execution

Mirrors the exact pattern this same session already established for PRP 29
(`createBusinessOsServer()`, built fresh per turn rather than a shared
singleton — see `daemon/src/agent/engine.ts`): custom tools are constructed
into the SDK's `mcpServers` option at the start of each turn, from whatever
`daemon_custom_tools` rows are currently active — fetched the same way PRP
01's remote skills are (one more call alongside `fetchRemoteSkills()` in
`registry.ts`'s `initialLoad()`/`refresh()`, cached the same way). Never a
static import: these are genuinely per-installation, runtime-defined tools,
built fresh from whatever is active right now.

```ts
// daemon/src/agent/custom-tools.ts
function buildCustomTool(row: CustomToolRow) {
  const shape: Record<string, z.ZodTypeAny> = {}
  for (const p of row.inputParams) {
    let field: z.ZodTypeAny = p.type === 'number' ? z.number() : p.type === 'boolean' ? z.boolean() : z.string()
    if (p.description) field = field.describe(p.description)
    shape[p.name] = p.required ? field : field.optional()
  }
  return tool(row.id, row.description, shape, async (args) => {
    const url = substitute(row.urlTemplate, args)
    const blocked = validateUrl(url)
    if (blocked) return { content: [{ type: 'text', text: JSON.stringify({ ok: false, error: blocked }) }] }
    const body = row.bodyTemplate ? substitute(row.bodyTemplate, args) : undefined
    const res = await fetch(url, {
      method: row.method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body,
      signal: AbortSignal.timeout(30_000),
    })
    const text = (await res.text()).slice(0, MAX_CUSTOM_TOOL_RESPONSE_CHARS) // mirror engine.ts's existing size-cap discipline
    return { content: [{ type: 'text', text: JSON.stringify({ ok: res.ok, status: res.status, body: text }) }] }
  })
}
```

Each active row becomes its own distinctly-named, distinctly-described MCP
tool — **not** one generic `call_webhook(toolId, args)` indirection. This
matters for usability: an LLM reasons about `send_daily_standup_to_slack`
with a real description far better than an opaque dispatcher tool it has
to look up a target id for first, and it matches how skill-granted tools
already work (real, individually named tools, never a dispatcher).
`validateUrl()` runs on **every call**, not just at creation time — the
template's placeholders are filled with LLM-supplied argument values, so
the final URL isn't fully known until call time and must be re-checked
then, even though the base template was already validated when the row was
saved.

## Locked decisions (confirmed with the owner 2026-08-08)

| # | Question | Decision |
|---|---|---|
| 1 | Build this at all in v1, or defer until real demand shows up? | **Build the URL-only-auth version.** Genuinely useful (many real integrations are "incoming webhook" shaped) and bounded in risk. |
| 2 | URL-only auth (no header/token field) for v1? | **Yes.** Avoids needing to design secret storage as a rushed side effect — see `daemon_custom_tools`' own schema comment above; no header/token column exists in this table at all. |
| 3 | Who can create a custom tool? | **Owner/admin only, UI-only** (matches the epic's decision 9) — no chat-tool creation path in v1. |
| 4 | Rate limiting / abuse guard on outbound calls? | **Not blocking v1.** Reuse the timeout/size discipline already in the design above (`AbortSignal.timeout(30_000)`, response-body cap); a per-tool call-rate cap is a v1.1 follow-up, filed under Future phase below, not a launch blocker. |
| 5 | Should this replace or coexist with the dormant `mcpServers[]` field / the `McpTab.tsx` "coming soon" placeholder? | **Coexist, as a smaller, faster-to-ship alternative.** Real external MCP server connections are a bigger, protocol-level undertaking — `McpTab.tsx`'s copy must say so explicitly once this ships, so the two don't read as duplicates or as this PRP being a stepping stone toward that one. |

## What this PRP is NOT building

- Header/bearer-token authenticated webhooks (decision 2 — needs a future,
  separate secret-storage decision to reopen).
- A chat-callable `create_custom_tool` tool (decision 3 / epic decision 9).
- Any code-defined/code-string tool creation (rejected outright above —
  not reopenable without undoing the `ALLOW_CODING_TOOLS` hardening this
  epic's README documents).
- Real external MCP server connections (`McpTab.tsx`'s actual placeholder
  promise — a separate, larger effort, decision 5).
- Per-tool rate limiting (decision 4 — filed under Future phase below).

## Design decisions

- **One MCP tool per active row, not a dispatcher.** See "Daemon
  execution" above — an LLM works far better with a real, named,
  well-described tool than an indirection it has to pass a target id
  through.
- **`validateUrl()` at both save time and call time, never just once.**
  Placeholders make the final URL only fully known at call time.
- **Response body is text, size-capped, never parsed/executed.** The
  daemon does not attempt to interpret the response as anything beyond a
  string handed back to the model — no JSON-schema-driven response
  parsing in v1, keeping the trust boundary simple (arbitrary response
  content is just text the model reads, same as any other tool's JSON
  string result).
- **`is_active` soft-disable, not hard-delete by default** — same pattern
  as `agent_fleet_config`/`daemon_skills`, for the same reason (an agent
  mid-turn referencing a tool that vanished mid-flight is worse than one
  that cleanly reports "not found").

## Files to create / modify

| File | Change |
|---|---|
| `supabase/migrations/<ts>_daemon_custom_tools.sql` | New table, per schema above |
| `daemon/src/agent/custom-tools.ts` (new) | `fetchRemoteCustomTools()`/cache (mirrors `skills-config.ts`, PRP 01), `buildCustomTool()` per the code above |
| `daemon/src/agent/registry.ts` | `initialLoad()`/`refresh()` also fetch+cache active custom tools, same cycle as remote skills |
| `daemon/src/agent/engine.ts` | `runTurnForAgent`'s `mcpServers` construction includes the currently-active custom tools alongside `createBusinessOsServer()`'s output |
| `daemon/src/security.ts` | No change — `validateUrl()` reused as-is; confirm its current signature still matches (`(url: string) => string \| null`) before wiring |
| `src/app/api/openclaw/custom-tools-config/route.ts` (new) | `GET`, bearer `OPENCLAW_GATEWAY_TOKEN`, mirrors `skills-config/route.ts` (PRP 01) exactly |
| `src/app/api/settings/custom-tools/route.ts` + `[id]/route.ts` (new) | Owner/admin CRUD, mirrors `settings/skills` (PRP 02) — validation includes the stricter MCP-name-charset check on `id` and a `validateUrl()` call server-side on `url_template` before insert/update |
| `src/features/capabilities/components/tabs/` | New "Custom Tools" sub-view — exact placement (own tab vs. a section within an existing one) decided at implementation time, after PRP 05's organization pass has landed and reshaped this area |
| `src/features/capabilities/components/tabs/McpTab.tsx` | Copy update: note the relationship to real MCP servers per decision 5 |
| `src/messages/es.json` / `en.json` | New keys for the create/edit form, param-list editor, and the `McpTab.tsx` copy update |

## Future phase (explicitly out of scope here)

- Header/bearer-token auth, gated on a future, separate secret-storage
  design decision (decision 2).
- Per-tool call-rate limiting (decision 4).
- A chat-callable creation tool, once the UI-only version has real usage
  to learn from (decision 3).
- Real external MCP server connections (decision 5) — a different,
  larger effort this PRP is deliberately not a stepping stone toward.

## Verification Plan

### Automated

```bash
cd daemon && npm run typecheck && npm test
npm run typecheck   # app
npm run i18n:lint
npm run build
```

Add daemon tests for `buildCustomTool()`'s placeholder substitution
(including the case where a required param is missing, and where a
placeholder appears in both URL and body), and for the id charset
validation. Add an app-side test asserting the create route rejects a
`url_template` that `validateUrl()` blocks (e.g. a private-IP-range URL).

### Manual (needs a reachable Supabase project + `ANTHROPIC_API_KEY`/
subscription credential — not available in this authoring environment)

1. Create a custom tool pointing at a real, harmless webhook endpoint
   (e.g. a request-bin style URL) with one required string parameter.
   Confirm `GET /agents/config`'s effective tool set reflects it for an
   agent with unrestricted tools, with no restart.
2. Ask that agent, in chat, to use the new tool — confirm the request
   actually lands at the webhook with the parameter correctly substituted
   into the URL/body.
3. Attempt to create a custom tool whose `url_template` resolves to a
   private/internal address — confirm the create route rejects it via
   `validateUrl()`, not just the daemon-side call-time check.
4. Disable the tool (`is_active: false`), confirm it disappears from the
   next turn's tool set without a daemon restart.
5. Confirm a `member`-role session cannot reach any of the new routes
   (403), matching every other fleet-mutation surface in this app.
