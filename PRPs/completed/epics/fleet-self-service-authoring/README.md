# EPIC: Fleet Self-Service Authoring (`fleet-self-service-authoring`)

> **Status:** Completed and archived (2026-08-10). PRPs 01-05 are completed
> and verified; PRP 06 is implemented and merged with the environment-bound
> live-provider, browser/accessibility, and multi-user acceptance checks
> explicitly recorded as unverified or deferred below.
> the product's whole premise is that a non-technical person operates the
> fleet through the app, never Claude Code — so how does that person actually
> **create** a new agent, cron, skill, or blueprint-driven automation? Traced
> against the real code, not the pitch. **Extended same day** with two more
> PRPs from a follow-up owner question: once Agents/Skills/Crons are
> self-service, how do they stay *organized* as the fleet grows past a
> handful of entries, and can users define brand-new **tools** the same
> self-service way — not just skills that bundle existing tools?
> **Prerequisites:** PRP 04 only depends on `epics/autonomy-build-job-handoff/`
> (all 3 sub-PRPs) having shipped first — see that PRP's own header. PRPs
> 01–03 and 05 have no dependency on it and can ship in any order relative
> to it. **PRP 06 was product-revised and re-approved 2026-08-09 after a
> cross-app audit.** It keeps the safe URL-auth webhook primitive but no
> longer exposes a technical custom-tool form: Capabilities → Integrations
> now owns a Connection → Action draft/test/review/activate flow, with
> app-side encrypted secret execution, explicit per-agent grants, and
> reflection through Skills, Build this job, Autonomy evidence, Guide, and
> Deck. A post-plan consistency analysis was approved and incorporated the same
> day: cached schemas are discovery-only, runtime actor context is explicit
> (app user / allowlisted Telegram channel / cron system), Deck Recall receives
> no Action tools, recognized secrets are rejected from public metadata, the
> existing daemon scheduler store is a narrow constitutional exception, and
> percentage-based usability claims require a real 20-person protocol. There is
> still no chat-tool creation path.
> **Out of scope:** anything not explicitly decided below — see "Deliberately
> out of scope."

---

## Goal

Close the one real gap in this product's "the agent is the operator, the UI
is a mirror" promise (`AGENTS.md`'s own words): **Agents** and **Crons** are
already fully self-service — create/edit/delete from the app, no file access,
no daemon restart (verified below). **Skills are not.** A new skill only
exists today as a hand-authored `skill.json` + `SKILL.md` file pair on the
daemon's disk, which is exactly the kind of filesystem access an in-app chat
agent does not have and a non-technical owner cannot use. That gap is also
why a Business OS chat agent, asked to do real repo-level work in this same
session, could only hand back a text patch instead of doing it — see the
"Live incident that motivated this epic" section below.

This epic closes it three ways, matching the three options already discussed
with the owner:

1. **Move Skills into Supabase**, mirroring the exact pattern
   `13-agent-fleet-supabase-config.md` already proved out for Agents — a
   real database table, an owner/admin UI with full CRUD, no daemon restart.
2. **Give chat agents narrow, purpose-built tools** (`create_skill`,
   `create_cron`) instead of raw filesystem/process access — so a
   non-technical user can just ask for what they want in plain language,
   inside the chat UI they already use.
3. **Make "Build this job" actually build the job**, not just file a
   tracking task — once `autonomy-build-job-handoff` lands a working
   editable-brief handoff to chat, that brief can now tell the agent to use
   its new tools from (2) and really construct the skill+cron, not just
   describe what a human should build later.

## Live incident that motivated this epic (2026-08-08, this same day)

A prompt was handed to the `operator` agent (persona "Aria") via the app's
`/chat` asking it to append two cron jobs to `daemon/crons.json` and restart
the daemon process. Aria correctly recognized it had no `Write`/`Edit`/`Bash`
tools available (`ALLOW_CODING_TOOLS=false` in this installation — see the
side note below) and degraded gracefully: it handed back the exact JSON
patch as text instead of pretending to have applied it. That specific task
(reusing an *existing* agent and *existing* tools) turned out to already have
a working self-service path — `Capabilities → Automations → New Cron Job`
— the friction was self-inflicted by a prompt that (for defensible
git-diff-hygiene reasons) chose to route around the UI. But it surfaced the
real, generalizable gap this epic exists to close: **there is no equivalent
path for anything that needs a brand-new Skill**, and no way to do *any* of
this — cron included — conversationally, from inside the chat a
non-technical user actually uses.

**Side note, not this epic's scope but worth recording:** `ALLOW_CODING_TOOLS`
being `false` today is itself a very recent, correct state — until a few
hours before this epic was scoped, `daemon/src/config.ts` used
`z.coerce.boolean()` for that flag, which coerces *any* non-empty string
(including the literal `"false"`) to `true`. That bug (fixed same-day, see
git history around `31490fc`) meant agents had unintended `Bash`/`Edit`/
`Write` access for an unknown prior period. This epic does **not** propose
re-enabling `ALLOW_CODING_TOOLS` to solve the self-service problem — even
with it on, an in-process chat turn cannot cleanly kill-and-relaunch its own
host process (the daemon-restart half of that original ask), and it would be
a broad, standing security grant for problems options 1–3 solve more safely
and more narrowly.

## Verified ground truth (read the code, not assumptions)

### Agents are already fully self-service — the model to mirror

- Schema: `supabase/migrations/20260721000000_agent_fleet_config.sql` — a
  Supabase table (`id text primary key`, not a generated uuid — plain slugs
  like `"operator"` match every reference to it throughout the daemon/app),
  RLS enabled with **no client policies** (service-role only, via
  owner/admin-gated Settings routes and the daemon's gateway-token route).
- App write path: `src/app/api/settings/agents/route.ts` (`GET`/`POST`),
  `src/app/api/settings/agents/[id]/route.ts` (`PATCH`/`DELETE`) —
  `isOwnerOrAdmin()` gated, validates against the daemon's live tool
  allowlist (`src/lib/agent-fleet-validation.ts`'s `fetchToolAllowlist`/
  `unknownTools`/`invalidDelegateTargets`/`unknownBlueprints`), then calls
  `forwardToDaemon('/agents/reload', { method: 'POST' })` — best-effort
  immediate reload, with the periodic `AGENTS_CONFIG_REFRESH_MS` (5 min) as
  the safety net if that signal is missed.
- Daemon read path: `daemon/src/agent/agents-config.ts`'s `fetchRemoteFleet()`
  calls `GET /api/openclaw/agents-config` (bearer `OPENCLAW_GATEWAY_TOKEN`),
  caches the result to `daemon/data/agents-fleet-cache.json`
  (`writeCachedFleet`/`readCachedFleet`), and `registry.ts`'s `init()`/
  `refresh()` (every `AGENTS_CONFIG_REFRESH_MS`, or on-demand via
  `POST /agents/reload`) rebuild the in-memory fleet from it. Falls back to
  the cache, then to legacy `daemon/agents.json`, then to a synthesized
  single default agent — never crashes on a transient app outage.
- UI: `src/features/agents-admin/components/AgentsTab.tsx` +
  `NewAgentForm.tsx` (create), `AgentDetailModal.tsx` (edit), plus the
  richer `agent-blueprint-hiring-flow` epic's "Hire from blueprint" →
  `AgentReviewScreen.tsx` flow (`src/features/agents-admin/lib/hire.ts`,
  `POST /api/settings/agents/hire`).
- **No daemon restart required for any of this.** Confirmed by design (the
  reload signal + periodic refresh) and by this session's own live testing
  of the identical pattern for PRP 29's daemon fix earlier today.

### Crons are already self-service too, with one real UI gap

- `daemon/src/scheduler/scheduler.ts`'s `create()`/`update()`/`remove()`
  mutate the **in-memory** `Cron` instances immediately (no restart) and
  persist to `crons.json` via `writeCronConfig()` (`daemon/src/scheduler/
  config.ts`) — atomic tmp-then-rename write.
- App path: `src/app/api/cron/route.ts` (`POST`) → daemon `POST /schedule`
  (`daemon/src/http/routes/schedule.ts`), same pattern for `PUT`/`DELETE`/
  `run`/`pause`/`resume` on `/api/cron/[id]` and `/api/cron/[id]/[action]`.
- UI: `Capabilities → Automations` tab renders `CronJobList` →
  `NewCronJobModal.tsx`, wired through `useCronJobs.ts`'s `createJob`.
- **The gap**: `NewCronJobModal.tsx` only has fields for `label`/`schedule`/
  `prompt`. `CronJobInput` (the type `createJob` sends) already supports
  `agentId`/`telegram`/`silent`/`enabled` — the daemon and the API accept
  them fine — but the **form** never exposes them. A user creating a cron
  for anything but the default agent, or wanting Telegram delivery, cannot
  do it from this modal today. PRP 03 below fixes this while it's in the
  neighborhood building `create_cron`'s tool schema against the same fields.
- **Known caveat, not a blocker**: `writeCronConfig()` re-serializes *every*
  job in the file through `cronJobSchema`'s zod-parsed (defaulted) shape on
  every single mutation — a real, if cosmetic, git-diff-hygiene wrinkle for
  installations that track `crons.json` in version control. Not addressed
  here; noted so nobody re-discovers it as a surprise.

### Skills are not self-service — the actual gap

- `daemon/src/agent/skills.ts`: `loadSkill()` reads
  `daemon/skills/<name>/skill.json` (`{name, description?, category?,
  tools[], mcpServers?}`, zod-validated, `name` required) + `SKILL.md` (raw
  prompt text) via `fs.readFileSync` — **no remote/database path exists at
  all**. `resolveSkills()` and `listSkillNames()` are the only consumers,
  both purely local-disk.
- `Capabilities → Skills` (`src/features/capabilities/components/tabs/
  SkillsTab.tsx`) is **explicitly documented as read-only in its own
  comment**: *"Still READ ONLY, and says so: skills are files on the
  daemon's disk... no write path exists, and this PRP doesn't build one."*
  `docs/CAPABILITIES.md`'s own table confirms: `| Skills | ... | Real,
  **read-only** |`.
- `daemon/README.md`'s "Tool scoping, skills, delegation" section states,
  as a design fact to preserve or deliberately change: *"skills ship
  committed (unlike `agents.json`/`crons.json`, which are per-deployment)"*
  — this epic is the first thing that makes that no longer universally true,
  and `daemon/README.md` needs to say so once it ships (see PRP 01).
- Only 4 skills exist today: `finance-analyst`, `local-events-scout`,
  `statement-ingestion`, `autonomy-map`. Two data bugs found while verifying
  this ground truth, both folded into PRP 01's migration/seed step rather
  than filed separately:
  - `daemon/skills/autonomy-map/skill.json` has **no `name` field**
    (`{"tools": [...]}` only) — `loadSkill()`'s schema requires it
    (`z.string().min(1)`), so this skill would fail to load for any agent
    that actually equipped it. No agent currently does (verified against
    the live `agent_fleet_config` table), which is the only reason this
    hasn't broken anything yet. Separately, `daemon/src/deck/inventory.ts`'s
    own `buildSkills()` tries to load *every* skill on disk regardless of
    whether an agent uses it, catches the failure, and logs `deck: skill
    ilegible — se lista sin detalle` — confirmed live in this installation's
    own daemon log today.
  - `daemon/src/deck/inventory.ts:31`'s `SHIPPED_SKILLS` hardcoded `Set` —
    used to badge a skill "shipped" vs. "custom" in the Deck/Capabilities
    UI — reads `{'finance-analyst', 'local-events-scout', 'autonomy-map'}`.
    It is missing `statement-ingestion`, a real shipped skill from the
    `family-finance` epic, which today mis-displays as "custom." The
    comment above it (*"Actualizar al committear un skill nuevo"* — "update
    when committing a new skill") names exactly the kind of manual step
    that reliably goes stale, which is precisely what happened.

### The organization gap (found 2026-08-08, same day as the rest)

- `src/features/agents-admin/components/NewAgentForm.tsx` (`/capabilities?
  tab=agents&action=new` — confirmed this is a real, working deep link:
  `AgentsTab.tsx:27`'s `isCreating = params.get('action') === 'new'`, opened
  by a button at `AgentsTab.tsx:89`) renders its tools picker as
  `capabilities.tools.map((tool) => <label>...)`) — **a single flat
  two-column grid of every raw tool id** (`create_task`, `update_task`,
  `query_tasks`, … 29 entries today, growing to 31 once PRP 03 adds
  `create_skill`/`create_cron`), alphabetical-ish array order, no grouping,
  no search. The skills picker directly below it (`capabilities.skills.map`)
  is the same shape — a flat list of bare names, which only gets worse once
  PRP 02 lets users create arbitrarily many custom skills. Confirmed by
  reading the component in full, not inferred from a screenshot.
- `daemon/src/agent/tools/index.ts`'s `BUSINESS_OS_TOOL_IDS` array is
  already informally grouped by blank-line-separated clusters in the source
  (tasks, projects, calendar, finance movements, finance documents, notify,
  local events, search, memory, autonomy jobs) — this is real, existing
  structure that was simply never exposed to the UI. PRP 05 formalizes it.
- Skills already have a `category` field (`skillManifestSchema.category`,
  optional, free-text, purely cosmetic) and `SkillsTab.tsx` already filters
  by it via a real, generic, reusable component:
  `src/features/deck/components/library/CatalogToolbar.tsx` (search +
  arbitrary chip-filter groups + sort, fully presentational, state lives in
  the URL via `useCapabilitiesParams`/`useDeckParams`). **Agents and crons
  have no equivalent field at all** — `agent_fleet_config` and
  `cronJobSchema` carry nothing like it today. PRP 05 adds it to both and
  reuses this exact toolbar component for all three tabs, rather than
  inventing a second filtering UI.
- Small, separately-fixable staleness bug found in the same area:
  `src/features/capabilities/components/tabs/McpTab.tsx`'s placeholder
  copy hardcodes `count: 25` for "how many internal tools this daemon
  exposes" (its own comment admits this: *"Not fetched live... update if
  that list changes"*) — already wrong today (29), and this epic adds two
  more. PRP 05 derives it from `capabilities.tools.length` instead while
  it's already touching this exact response shape.

### Can users create brand-new tools, not just skills that bundle existing ones?

Checked directly against the code, because "skill" (a bundle of *existing*
tools + a prompt) and "tool" (a TypeScript function that actually does the
HTTP call) are genuinely different things, and the owner's question named
both. Short answer: **not the same way, and not safely without a different
primitive than code.** Every existing tool
(`daemon/src/agent/tools/*.ts`) is a `tool(id, description, zodSchema,
async handler)` call where the handler is real TypeScript executing inside
the daemon process — defining a *new* one today means writing a new file,
registering it in `tools/index.ts`'s static `tools` array and
`BUSINESS_OS_TOOL_IDS`, and restarting the daemon (`tools/index.ts` is
statically imported at module load — there is no dynamic tool-loading path
today, unlike skills/crons which already have data-driven equivalents).
Letting a non-technical user (or a chat agent) inject that kind of handler
code would functionally be arbitrary code execution — the exact class of
risk `ALLOW_CODING_TOOLS` gates today, which this repo just finished
hardening the same day this epic was scoped (see "Live incident" above).
**PRP 06 proposes the correct, safer primitive instead**: a declarative
webhook Action, not code. Its public model-facing name/schema is loaded by
the daemon, but its fixed secret endpoint stays AES-GCM encrypted in the app
and execution goes back through a gateway-token app route — the same thin-
daemon/app-owned-effect boundary every built-in business-os tool already
uses. The customer sees Connection → Action, chooses a provider recipe,
tests an inactive draft, reviews who can use it, and activates explicitly;
method/JSON/MCP details stay under Advanced. This is deliberately smaller
than "connect a real external MCP server" (the dormant `mcpServers[]` field
and `McpTab.tsx` placeholder) — see PRP 06's 2026-08-09 rewrite for the full
security, lifecycle, and cross-product reasoning.

### The naming collision this epic must not reintroduce

`docs/AGENT-TAXONOMY.md` §1 documents that this product used **"skill"** for
two unrelated things, and deliberately resolved it by renaming *one* of
them: the autonomy catalog's `skills[]` (job titles like "Billing Manager")
became **`blueprints[]`** — specifically to stop colliding with *this*
concept, `daemon/skills/<name>/{skill.json, SKILL.md}`, a prompt fragment +
tool allowlist an agent equips, which the same document's own comparison
table lists as the "Thing #1" that keeps the name "skill." **This epic is
entirely about that surviving concept.** It never touches
`src/features/autonomy/data/*` (the blueprint catalog) except in PRP 04,
which reads blueprint job data but writes nothing to it. Anyone implementing
this should re-read `docs/AGENT-TAXONOMY.md` §1 before naming anything, to
avoid re-introducing the exact ambiguity that document resolved.

### Adjacent, unstarted epics this one must not collide with

Two other scoped-but-not-started epics sit in overlapping territory
(`PRPs/epics/`, both written 2026-08-07, both from owner questions about the
autonomy board's "Build this job" flow):

- **`autonomy-build-job-handoff`** — fixes a **currently broken** feature:
  "Build this job" navigates to `/chat?prefill=<brief>`, but nothing reads
  `?prefill=` — the brief is silently discarded and the user lands on an
  empty composer. The fix routes through the existing `useAskAgent()` hook
  (already used by `SearchDialog.tsx`) instead, and makes the brief
  instruct the agent to file real tasks under a real project. **This
  epic's PRP 04 depends on that fix having shipped** — see PRP 04's own
  header for exactly why, and do not attempt to fix or touch
  `BuildJobButton.tsx` here; that epic owns it, including a planned full
  rewrite.
- **`autonomy-task-loop-closure`** — richer per-task handoff once tasks
  exist, plus a "completion nudge" toward marking a job `live` with a real
  evidence link. Not a hard dependency for this epic, but directly
  complementary: PRP 04 below has the new `create_skill`/`create_cron`
  tools call the existing `link_job` MCP tool
  (`daemon/src/agent/tools/autonomy.ts`) once they build something for a
  specific autonomy job, which is exactly the "evidence link" that epic's
  nudge is trying to get a human to supply. Coordinate, don't duplicate,
  if both are in flight at once.

## Fixed decisions

| # | Question | Decision |
|---|---|---|
| 1 | New Supabase table name for skills? | **`daemon_skills`**, mirroring `agent_fleet_config`'s own naming rationale (a bare `skills` name risks exactly the ambiguity `docs/AGENT-TAXONOMY.md` §1 just resolved once, and other tables in this schema already avoid bare collision-prone names on purpose). |
| 2 | Do existing file-based skills migrate into the table? | **No — they coexist, permanently.** File-based skills stay "shipped" (product code, code-reviewed, committed to git, deployed with the app). New skills created via UI or chat are "custom" (per-installation, DB-backed). `resolveSkills()` checks the DB-backed map first, falls back to the on-disk file — see PRP 01. This also fixes the shipped/custom badge bug found above, for free: the badge becomes *derived* (file-based ⇒ shipped, DB row ⇒ custom) instead of the hand-maintained `SHIPPED_SKILLS` Set. |
| 3 | Who can create a skill or cron, via UI or chat? | **Owner/admin only**, matching every other fleet-mutation surface in this app. UI: `isOwnerOrAdmin()` gate, same as `/api/settings/agents`. Chat: the new tools land in `BUSINESS_OS_TOOL_IDS` (the daemon-wide ceiling) same as every other business-os tool — an agent only gets them if its own `tools` scope includes them or is `null` (unrestricted). `operator` (full access, owner/admin-only persona per `src/lib/agent-access.ts`) gets them "for free," same as it already gets `create_task`/`add_movement`/etc. today. `assistant` (the `member`-facing, explicitly read-mostly persona) does not, because its `tools` array is an explicit finite list that doesn't include them — no new gating axis needed; the two existing gates (per-agent tools scoping + role-based agent-access) already compose correctly. |
| 4 | Does `create_cron` talk to the app/Supabase, like `create_skill`? | **No.** Crons are daemon-native state (`crons.json`, in-process `Cron` instances) — the tool calls `scheduler.create()` **directly, in-process**, the same function `POST /schedule`'s HTTP handler already calls. No network round-trip to itself. `create_skill` genuinely needs the app round-trip because skills become Supabase-backed (decision 1). |
| 5 | Does this epic build a new "wizard" UI for Option 3? | **No — reframed after checking `autonomy-build-job-handoff`'s ground truth.** That epic is about to make the job-brief handoff to chat *actually work* (editable, unsent, in the real composer). Once it does, and once PRP 03 gives the agent real `create_skill`/`create_cron`/`link_job` tools, the existing brief mechanism already **is** the wizard — a human reviews an AI-drafted brief and sends it, the agent builds the real thing instead of just filing a tracking task. PRP 04 extends `buildJobBrief()`'s generated text to tell the agent about its new capabilities; it does not add a new screen, modal, or entry point. |
| 6 | Should `create_skill`/`create_cron` support update/delete too? | **Not in this epic.** The user's ask was specifically about *creating* things conversationally; editing/deleting already has a working UI path (Agents tab, Automations tab, and PRP 02's new Skills tab). Filed under "deliberately out of scope" below. |
| 7 | Shared field name for the new agent/cron category, matching skills'? | **`category`**, everywhere — same name skills already use, so `CatalogToolbar`'s filter groups and any shared "group by category" logic work identically across all three tabs with zero per-type special-casing. |
| 8 | Fixed enum or free-text for `category`? | **Free-text, same as skills today** — a fixed enum would need product to pre-decide every possible topic across three very different resource types up front, and skills already proved free-text plus "group by whatever values actually exist" works fine at small scale. Revisit only if real installations end up with messy, near-duplicate category names in practice. |
| 9 | Can a chat agent create a custom Action the way it can create a skill or cron (PRP 03's pattern)? | **No mutation and no secret in chat.** An agent may identify the missing external capability and link the owner/admin to a prefilled, non-secret Connection setup under Capabilities → Integrations. The Action begins inactive; the human supplies the write-only endpoint, tests the current definition, reviews data/destination/agent/schedule, and activates. No `create_custom_tool`/`create_action` MCP tool ships. |

## Scope

| Area | What changes | PRP |
|---|---|---|
| Schema + daemon | `daemon_skills` table, daemon remote-fetch/cache/fallback for skills (mirrors `agents-config.ts`), fixes the two data bugs found above | [01](01-skills-supabase-backbone.md) |
| App + UI | `/api/settings/skills` CRUD routes, `Capabilities → Skills` gains create/edit/delete, `docs/CAPABILITIES.md` + `daemon/README.md` updated | [02](02-skills-authoring-ui.md) |
| Daemon tools | `create_skill` + `create_cron` MCP tools, `NewCronJobModal.tsx` gains agent+Telegram fields, `AGENTS.md` operator table updated | [03](03-chat-native-creation-tools.md) |
| Autonomy integration | `buildJobBrief()` extended to route a job's brief through the new tools + `link_job`, once `autonomy-build-job-handoff` ships | [04](04-job-brief-real-build.md) |
| Organization | Static tool-category grouping for the tools picker, `category` field on agents + crons, `CatalogToolbar` reused on Agents/Automations tabs, `NewAgentForm`'s pickers reorganized (grouped + searchable) | [05](05-topic-organization-and-picker-ux.md) |
| Connections + Actions | Recipe-led webhook Actions under Integrations; encrypted write-only URL auth, inactive draft/test/review/activate, explicit agent/Skill grants, optional Cron/job assembly, Guide/Deck/Autonomy reflection | [06](06-custom-tool-creation-feasibility.md) |

## Sequencing

**01 → 02 and 01 → 03 (02 and 03 can run in parallel once 01 lands) → 05
once 01–03 have settled their file surfaces → 04 last (needs
`autonomy-build-job-handoff` too). PRP 06 is revised/approved and
implementation-ready, but now deliberately lands after 01–05 because it
extends their dynamic Skills, creation tools, Build handoff, categorized
pickers, and shared scheduling surfaces across the product.**

1. **[01-skills-supabase-backbone.md](01-skills-supabase-backbone.md)** — the
   data model and daemon-side read path everything else depends on.
2. **[02-skills-authoring-ui.md](02-skills-authoring-ui.md)** — the UI
   write path (Option 1). Needs 01's table and validation contract.
3. **[03-chat-native-creation-tools.md](03-chat-native-creation-tools.md)** —
   the chat-native write path (Option 2). Needs 01 for `create_skill`;
   `create_cron` has no dependency on 01 and could ship before it if
   sequencing pressure demands it, but is written here as following 01 for
   one PR's worth of shared review context.
4. **[05-topic-organization-and-picker-ux.md](05-topic-organization-and-picker-ux.md)** —
   organization pass across all three surfaces. Sequenced after 01–03
   rather than in parallel with them because it touches the same files
   (`NewAgentForm.tsx`, `NewCronJobModal.tsx`, `capabilities.tools`'
   response shape) those PRPs are already editing — landing it after avoids
   two PRPs racing on the same diff.
5. **[04-job-brief-real-build.md](04-job-brief-real-build.md)** — Option 3,
   reframed. Needs 01–03 (the tools it references must exist) **and**
   `autonomy-build-job-handoff` (the handoff mechanism it writes text for
   must actually work). The last thing to land in the original three-option
   scope.
6. **[06-custom-tool-creation-feasibility.md](06-custom-tool-creation-feasibility.md)** —
   revised/approved 2026-08-09 and implemented last. Its own ten-phase
   sequence covers security/data first, then runtime, UX, composition,
   Autonomy, Guide, Deck, and docs.

## Implementation workflow (every PRP in this epic, no exceptions)

One branch per PRP, off `main`, PR'd back to `main` in **this** repo
(`origin` = `pedrod2g/business-os-pedrod2g` — confirmed via `git remote -v`,
not a separate upstream fork) — matching how every recent epic in this
repo's history has actually shipped (`git log`'s merge commits, e.g. PR
#80; branch names like `feat/autonomy-build-job-handoff`,
`feat/capabilities-hub`). This supersedes an older, stale note in this
assistant's own memory describing a local `git merge --ff-only` + a PR to
a separate upstream repo — that pattern predates the more recent epics and
does not match what actually happens now.

1. **Branch per PRP**, cut from `main`, named `feat/<slug>`:

   | PRP | Branch |
   |---|---|
   | 01 | `feat/skills-supabase-backbone` |
   | 02 | `feat/skills-authoring-ui` |
   | 03 | `feat/chat-native-creation-tools` |
   | 04 | `feat/job-brief-real-build` |
   | 05 | `feat/topic-organization-picker-ux` |
   | 06 | `feat/custom-tool-webhooks` |

2. **Commit by phase, not one giant commit at the end.** Each PRP's own
   "Files to create / modify" table is already ordered roughly by layer
   (schema/migration → daemon → app API → UI → docs/i18n). Commit once per
   completed, independently-typecheck-clean layer — e.g. for PRP 01: one
   commit for the migration + daemon-side skills resolution changes, one
   for the `GET /agents/config`/`deck/inventory.ts` read-path changes, one
   for the new app route, one for the `daemon/README.md`/`skill.json` fix.
   Exact boundaries vary per PRP (some, like 04, are small enough to be
   1-2 commits total) — the rule is "each commit is a coherent, buildable
   step," not "N commits exactly." Never bundle unrelated layers (e.g. a
   UI change and an unrelated docs fix) into one commit.
3. **Run the PRP's own Verification Plan's automated commands after every
   phase commit**, not just at the end — `npm run typecheck`
   (app + daemon), `npm test`/`npm test -w daemon` when the phase touches
   tested code, `npm run i18n:lint` once any UI/copy phase lands,
   `npm run build` before the final commit at minimum.
4. **At the end of the PRP**: final commit, `git push -u origin <branch>`,
   then `gh pr create --base main --head <branch>` with a summary + test
   plan (standard format — see this session's own git/PR instructions).
   Update the PRP's own status blockquote (`> **Status: ✅ Implemented
   (date).**`, per this repo's established convention — see e.g. PRP 11's
   or PRP 29's status blocks) in the **same PR**, not a follow-up.
5. **One PRP, one PR.** Do not stack a second PRP's work on a first PRP's
   still-open branch — land 01 before starting 02/03's branch, per the
   Sequencing section above, so each PR reviews and merges independently
   (matching how `agent-blueprint-hiring-flow`'s 01-03 shipped as 3
   separate PRs specifically to avoid this).

## Deliberately out of scope

- Migrating the 4 existing file-based skills into the database (decision 2).
- `update_skill`/`delete_skill`/`update_cron` as chat tools (decision 6) —
  UI already covers all three.
- Re-enabling `ALLOW_CODING_TOOLS` or granting any agent `Bash`/`Edit`/
  `Write` — see "Live incident" above for why that doesn't actually solve
  this problem.
- A new wizard screen/modal for Option 3 (decision 5) — reframed into PRP 04.
- Fixing `writeCronConfig()`'s defaults-rewrite-on-every-mutation
  git-diff-hygiene wrinkle (noted under "Crons are already self-service").
- Anything inside `autonomy-build-job-handoff` or `autonomy-task-loop-closure`
  themselves — this epic depends on the former, coordinates with the
  latter, and modifies neither.
- MCP servers for *external* tools (per-skill `mcpServers[]` already exists
  in the schema today but has never been implemented against a real
  external MCP connection — out of scope here, unchanged; PRP 06 is a
  deliberately smaller, safer alternative to this, not a step toward it).
- Any form of user-supplied executable code as a tool definition (decision
  9's reasoning) — PRP 06's webhook-tool primitive is the only shape this
  epic proposes for user-defined tools.
- A fixed/enum category taxonomy (decision 8) — free-text only.
- `create_custom_tool`/`create_action` as a chat-callable MCP mutation
  (decision 9). Chat may hand off non-secret intent to the owner/admin UI;
  it never receives a webhook URL or performs Test/Activate.

## Verification & acceptance criteria (whole epic)

- [ ] `npm run typecheck` (app + daemon), `npm run test` (vitest) `npm test -w daemon` (node:test), `npm run i18n:lint`, `npm run build` all pass after every PRP
- [ ] A new skill created via `Capabilities → Skills` is usable by an agent
      (add its id to that agent's `skills[]`) within one `AGENTS_CONFIG_REFRESH_MS`
      cycle or immediately after `POST /agents/reload`, with no daemon restart
- [ ] The 4 existing file-based skills keep working exactly as before —
      `daemon_skills` being empty must not change any existing agent's
      resolved persona or tools
- [ ] Asking `operator` in chat, in plain language, to create a skill that
      does X, results in a real, usable `daemon_skills` row — verified via
      a live model turn if `ANTHROPIC_API_KEY`/`CLAUDE_CODE_OAUTH_TOKEN` is
      available in the implementing environment; otherwise verified by
      calling the tool's underlying handler directly plus a live look at
      the resulting row
- [ ] The Deck/Capabilities Skills view shows `statement-ingestion` as
      shipped, not custom, and `autonomy-map`'s skill loads without the
      `deck: skill ilegible` warning
- [ ] `NewCronJobModal` can create a cron with a non-default `agentId` and a
      Telegram target, matching what the finance-checkin-style crons in
      this same session's real incident needed
- [ ] `grep -rn "SHIPPED_SKILLS" daemon/src/` returns nothing (replaced by
      the derived shipped/custom logic) — or, if kept, is provably in sync
      with reality via a test, not hand-maintenance
- [ ] `docs/CAPABILITIES.md`'s Skills row no longer says "read-only";
      `daemon/README.md`'s skills section documents the two-tier
      shipped/custom model
- [ ] `NewAgentForm`'s tools picker renders as labeled, collapsible groups
      (not one flat list) with a working search box; the skills picker
      groups by `category` the same way
- [ ] `Capabilities → Agents` and `Capabilities → Automations` both filter
      by `category` using the same `CatalogToolbar` component Skills
      already uses — verified by the component being reused, not
      reimplemented, in a diff review
- [ ] `McpTab.tsx`'s internal-tool count is derived, not hardcoded — grep
      confirms no literal tool count remains in that file
- [ ] A Connection created via PRP 06 exposes one real, individually named
      Action as an MCP tool with no daemon restart, but only to agents granted
      it directly or through a Skill — `tools: null` does not silently grant
      custom external side effects
- [ ] Its endpoint is encrypted/write-only in the app and never reaches chat,
      daemon config/cache, Deck, transcripts, logs, errors, or browser reads;
      app-owned execution enforces current grants, hardened public-network
      validation, safe redirects, timeout, streaming response cap, dedupe,
      and a default rate limit
- [ ] Capabilities → Integrations, Agent/Skill pickers, Build this job,
      Autonomy evidence, Guide concepts/tour, Deck inventory/map/usage,
      Credentials, MCP copy, bilingual catalogs, and deployment docs all use
      the same Connection → Action model defined by PRP 06

## What this epic cannot verify from this environment

Same standing gaps every epic in this repo's history has flagged: no
reachable Supabase project for a live migration round-trip, no browser for
a click-through (both themes, both locales, a genuine `member` session
seeing no create/edit affordances), and no `ANTHROPIC_API_KEY`/subscription
credential guaranteed available for a live model turn exercising the new
tools end-to-end. Each sub-PRP's own Verification section says exactly what
substitutes for each (unit tests against the real validation logic, code
reading against the exact patterns already proven for Agents/Crons).
