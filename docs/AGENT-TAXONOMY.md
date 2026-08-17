# Agent taxonomy — Blueprints, Jobs, Actions, and the Fleet

**Status: decided (2026-08-05).** Vocabulary is locked — see the decision log
in §10. Nothing is implemented yet; this document is promoted from proposal
to reference, and an epic can now be written against it instead of
re-litigating vocabulary in every PRP.

It came out of a plain observation: the autonomy catalog's "skills" are not
skills. `Billing Manager`, `Carpool coordinator`, `Executive Assistant`,
`QA Engineer` — those are **job titles**. They read like people you'd hire, and
the catalog already treats them that way.

That observation is correct, and the data backs it harder than expected.

---

## 1. The problem, stated precisely

Right now this product uses the word **"agent"** for three different things and
**"skill"** for two. Two of each collision are visible to the end user, in
adjacent navigation items.

| Term | Thing #1 | Thing #2 | Thing #3 |
|---|---|---|---|
| **"Agent"** | `agent_fleet_config` — the runtime fleet you chat with (3 live: `operator`, `assistant`, `events-scout`) | `public.agents` — the Kanban board's AI-teammate roster (uuid PK, live in 5 files) | The Agent Blueprint entries in the autonomy catalog (78 business / 41 family) |
| **"Skill"** | `daemon/skills/<name>/{skill.json, SKILL.md}` — a prompt fragment + tool allowlist an agent equips (4 exist) | The autonomy catalog's `skills[]` — 78/41 job titles | — |

This is not a theoretical concern. Two pieces of evidence from the repo itself:

- `supabase/migrations/20260721000000_agent_fleet_config.sql` opens with a
  comment explaining the table is *deliberately not* named `agents` because
  `public.agents` already exists — and that **confusing the two was already a
  real bug once** (`PRPs/11-brain-cron-ingestion-bug.md`).
- A user can open `/capabilities` → **Skills** (4 filesystem capability packs)
  and `/autonomia?view=skills` (78 job titles) in the same session. Same word,
  unrelated meanings, no signpost between them.

There is also a structural symptom: `src/features/autonomy/lib/match-skill-coverage.ts`
exists solely to **guess**, by token overlap, whether a catalog "skill" is
fulfilled by anything in the real fleet. It is a fuzzy string matcher standing
in for a foreign key. Its own source comments apologise for this — the fuzzy
path was downgraded from `deployed` to `planned` precisely because an unverified
guess was being presented as fact. That function is not a bad implementation;
it is the correct implementation of a **missing relationship**.

---

## 2. What the catalog data actually says

Before proposing names, I measured the shape of both catalogs. The numbers are
unambiguous:

| Measurement | Business | Family |
|---|---|---|
| Departments | 7 | 7 |
| Jobs | 165 | 84 |
| "Skills" | 78 | 41 |
| Jobs with **exactly one** skill | 134 | 52 |
| Jobs with two skills | 3 | 4 |
| Jobs with **zero** skills | 28 | 28 |
| Skills referenced by zero jobs | **0** | **0** |
| Avg jobs per skill | 1.79 | 1.46 |
| Skills spanning >1 department | 4 of 78 | 2 of 41 |

And the finding that settles it — **all 28 zero-skill jobs, in both catalogs,
are exactly the `always_on` + `manual` jobs.** Not approximately. Exactly.

Read that table again as an org chart and it snaps into focus:

- Every job meant to be automated is owned by **one** named specialist (97% of
  skilled jobs have exactly one).
- Every specialist owns at least one job — no dead entries.
- Specialists are almost entirely **department-scoped** (94–95% live in one
  department), so they nest cleanly under departments.
- The jobs with **no** owner are precisely the work the catalog says stays
  human forever.

**The autonomy catalog is already an org chart. It simply doesn't say so.** The
`skills[]` array is a roster of positions; `jobs[]` is each position's
responsibilities; the always-on jobs are what the human keeps. The only thing
missing is the vocabulary, and an explicit link to who has actually been hired.

---

## 3. How the industry names these layers

Roughly, as of early 2026 — worth re-verifying before locking anything in, since
this space renames itself often.

| Platform | Top layer | Middle layer | Atomic layer |
|---|---|---|---|
| **Salesforce Agentforce** | Agent (with a role) | **Topic** — a job-to-be-done, with scope + instructions | **Action** — Flow, Apex, prompt template, API |
| **Microsoft Copilot Studio** | Agent | Topic + Knowledge | Action / connector |
| **Anthropic Claude Agent SDK** | Agent (prompt + model + tools) | — | **Skill** (SKILL.md + scripts), Tool / MCP server |
| **CrewAI** | Agent (`role`, `goal`, `backstory`) | **Task** | Tool |
| **OpenAI Agents SDK** | Agent (instructions) | Handoff | Tool |

Two things stand out.

**First, there is real convergence on a three-layer shape:** a named identity at
the top, a mid-tier grouping of responsibilities, and atomic invocable
capabilities at the bottom. The middle layer is where vendors differ most in
naming (Topic / Task) but agree in function: *a coherent unit of work with an
outcome, which the agent knows when to engage.*

**Second — and this is the important one — nobody except Anthropic uses "skill"
to mean a role.** In the SDK this product is actually built on, a Skill is a
reusable capability pack: a prompt fragment plus a tool allowlist, equipped by
an agent. That is exactly what `daemon/skills/` already is. The autonomy
catalog is the outlier, and it is the one squatting on a word the runtime
already owns.

Notably, CrewAI's `Agent(role=…)` is the closest existing analogue to what the
catalog entries are: a named role, with a goal, that owns tasks. The instinct
that these are agent-shaped is well-founded.

**A category this scan missed the first time:** the 2025–2026 wave of "AI
employee" / digital-workforce products (Lindy, Artisan, Sierra, and similar)
skip the Topic/Task middle layer entirely and market the top layer directly in
HR language — you *hire* a named AI employee with a job title, you don't
*configure an agent with a role*. That's a closer cultural match to this
product's own hiring metaphor (§4) than any of the five platforms above, and
it ended up being the deciding input for §4's final call: **Agent Blueprint**,
not Role.

---

## 4. Decision

### The model

```
Department  →  Agent Blueprint  →  Job  →  Action
                     ▲                ▲
                built from        executed
                     │                by
                     │                │
                   Agent ─────────────┘   (the runtime fleet)
```

| Layer | Definition | Plane | Where it lives today |
|---|---|---|---|
| **Department** | An area of the business or household | Design-time | `catalog*.json` → `departments[]` |
| **Agent Blueprint** | A named specialist position — "Billing Manager" | Design-time | `catalog*.json` → `skills[]` *(renamed to `blueprints[]`)* |
| **Job** | A discrete outcome that blueprint owns | Design-time | `catalog*.json` → `jobs[]` *(unchanged)* |
| **Action** | An atomic invocable thing: a daemon skill, a cron, an MCP tool, an API route | Runtime | `daemon/skills/`, `crons.json`, MCP tools |
| **Agent** | A deployed worker **built from** one or more Blueprints | Runtime | `agent_fleet_config` |

The sentence that has to make sense to a non-technical user is:

> **"Billing Manager is an Agent Blueprint. It owns 3 jobs. Your `operator`
> agent is currently built from it."**

That sentence works, and it lands better than the earlier "fills a role"
phrasing — construction is a more universal, more literal metaphor than
employment for a many-to-many relationship: **the same blueprint can be built
from more than once** (tract housing, not just custom homes), and **one build
can draw on more than one blueprint**. It maps 1:1 onto Salesforce's Agent →
Topic → Action, with one extra layer above (the org chart) that Salesforce
doesn't have and that this product genuinely needs — because `/autonomia`'s
entire premise is showing the *whole* org, including the parts nobody has
automated yet.

### The metaphor: hiring, from a blueprint

Agent Blueprints are **position templates**. Agents are the **hires built from
them**. The catalog is the org chart; the fleet is the payroll. Coverage stops
being an abstract status badge and becomes a hiring report:

> *Back office: 11 positions. 2 filled, 3 in progress, 6 open.*

This is worth adopting for reasons beyond tidiness. It gives the product its
single most valuable action: **click an open Agent Blueprint → hire it**,
which scaffolds an `agent_fleet_config` row pre-filled from the blueprint —
persona from its description, suggested skills, the tools its jobs already
declare. That turns `/autonomia` from a poster you look at into a control
surface you operate, and it is a natural fit for a product whose stated design
rule is "the UI is a mirror, the agent is the operator." *(Deferred to a
follow-on epic — see §9.)*

### Why "Agent Blueprint," not "Role," not bare "Agent"

Two separate rejections, for two separate reasons.

**Not bare "Agent."** The instinct to call these entries agents is right about
their *nature* and wrong about their *lifecycle stage*. A job posting and an
employee are the same kind of thing at different stages, and every functioning
organisation still gives them different words — because you constantly need to
say which one you mean. Calling the catalog entries "agents" would put 78
aspirational agents next to 3 real ones in adjacent nav items. That is the
exact failure this repo has already shipped a bug from (§1), and it would make
the most important question in the product — *does this actually exist?* —
unanswerable from the noun alone.

**Not "Role" either**, despite being the original recommendation in this
document (see the decision log, §10, for how that changed). Two reasons it
lost:

1. **It collides with the permissions system.** This repo already uses "role"
   for `owner` / `admin` / `member` (`src/lib/permissions.ts`,
   `visible_to_roles`) — a real, adjacent-surface collision, milder than the
   "agent" one but avoidable outright by picking a different word. "Agent
   Blueprint" has zero overlap with it.
2. **"Agent Blueprint" is now closer to how this exact category talks about
   itself.** The original jargon objection to "blueprint" assumed a
   Salesforce/Copilot-Studio register. But the 2025–2026 wave of "AI employee"
   products (Lindy, Artisan, Sierra, and similar — see §3) already normalized
   hiring language for exactly this concept, for a mainstream, non-developer
   audience. "Agent Blueprint" reads as *"the template you hire an AI employee
   from,"* which is not jargon to that audience anymore — it's the category
   default.

The one real objection on record against "blueprint" — that a template implies
strict 1:1 instantiation, while reality is many-to-many (`operator` already
spans many blueprints, and one blueprint may eventually be filled by several
specialised agents) — is solved by the relationship verb, not the noun: say an
agent is **"built from"** a blueprint, never that it "instantiates" one.
Construction supports the many-to-many reading naturally (one house plan,
built many times; one custom build, drawing on several reference plans) in a
way "instantiated from a template" does not.

### The payoff nobody should undersell

Renaming catalog `skills[]` → `blueprints[]` **frees the word "skill" to mean
exactly one thing**: the Anthropic-SDK capability pack in `daemon/skills/`,
which is what `/capabilities` → Skills already shows. One of the two
user-visible collisions disappears entirely, for free, as a side effect.

### The one thing that must NOT happen

**Do not merge the catalog into `agent_fleet_config`.** They are different planes
with different lifecycles:

| | Catalog (Blueprints/Jobs) | Fleet (Agents) |
|---|---|---|
| Ownership | Framework — git-versioned, shipped with the repo | Per-installation — Supabase, owner-edited |
| Mutability | Curated, reviewed, bilingual | Changes whenever the owner wants |
| Scope | Identical for every family/company | Unique to one installation |
| Validated by | `npm run validate:autonomy` in CI | Runtime schema + API guards |

`docs/MULTI-DEPLOYMENT.md`'s entire strategy rests on that split. Collapsing the
two would mean every installation forks the catalog and framework updates stop
being pullable. **The relationship between the planes is a link, never a merge.**

---

## 5. Direct answers to the three questions asked

### Q1 — "Should the skills catalog become an agent catalog?"

**Yes in substance, with a naming correction.** The entries are position
definitions and should be called **Agent Blueprints**, presented as an org
chart, and explicitly linked to the fleet agents built from them. They should
not be renamed "agents" outright, for the lifecycle-collision reason above —
and not "roles" either, for the permissions-collision reason above.

### Q2 — "How do we differentiate these from the agents already in Settings?"

By **plane and by lifecycle**, made visible in the vocabulary and the UI:

- **Agent Blueprints** (`/autonomia`) — *what your organisation needs done.*
  Aspirational, catalog-defined, same for everyone, 78 of them.
- **Agents** (`/capabilities` → Agents) — *who you have actually hired.* Real,
  per-installation, chattable, 3 of them.

The link between them is a new explicit field —
`agent_fleet_config.blueprint_ids text[]` — replacing today's token-overlap
guess. Once that exists:

- Coverage becomes **derived fact, not inference**. `match-skill-coverage.ts`
  demotes to a *suggestion* engine ("this looks like it might be built from
  the Billing Manager blueprint — confirm?"), which is an honest use of fuzzy
  matching.
- Every fleet agent's detail page can answer "what is this thing *for*?" by
  listing the blueprints it's built from and the jobs those blueprints own.
- The third collision — `public.agents`, the Kanban roster — should be renamed
  too, but **not in this epic**. Flagged in §8.

### Q3 — "Is 'agents with jobs, jobs pulled from actions/skills/crons/agents' the right approach?"

**Nearly — with one correction that matters.**

The proposal conflates *what a job is* with *how it is implemented*. A Job is a
unit of work with an outcome ("generate the invoice"). It is not "pulled from" a
cron; it may be **implemented by** one. Keeping those separate is what lets a
job survive its implementation changing — swapping a cron for an agent turn
shouldn't redefine the job.

So the correct shape is:

```
Job  ── spec ──────────→  catalog (immutable, git, bilingual)
     ── state ─────────→  autonomy_job_state (manual | in_development | live)
     ── implementation →  binding to one or more Actions
```

**The good news: this plumbing already exists.** `autonomy_job_state` already
carries `linked_kind text check (linked_kind in ('skill','agent','cron'))` plus
`linked_ref`, and the board already enforces an evidence rule (a job only reaches
`live` via an explicit link, with a `selfReported: true` flag if unverified).
The daemon already exposes `query_jobs` / `update_job_status` / `link_job`.

What is missing is not the mechanism — it is:

1. the **Agent Blueprint** layer above Job (currently mis-named "skill"),
2. `blueprint_ids` on the fleet side, and
3. widening `linked_kind` to cover the Action kinds that exist but can't be
   linked today (`tool`, `api`, `integration`).

That is a far smaller change than the framing suggests, and it is a strong
argument for doing this: **most of the hard part is already built and named
wrong.**

---

## 6. What changes

### Schema

| Change | Migration |
|---|---|
| `agent_fleet_config.blueprint_ids text[]` — explicit Blueprint→Agent link | new, additive, nullable |
| `autonomy_job_state.linked_kind` — widen enum to add `tool`, `api` | new, `check` constraint replacement |

Both additive. No backfill required for `blueprint_ids` (NULL/empty = "built
from no declared blueprint," honest for the 3 pre-existing agents until
someone declares it) — same carry-over idiom as `agent_fleet_config.mode`.

### Catalog (mechanical rename, prose untouched)

- `catalog.json`, `catalog.family.json` — `skills[]` → `blueprints[]`;
  `jobs[].skills[]` → `jobs[].blueprint` (single-valued — all 7 previously
  two-skill jobs get a nominated single owner; see §10 decision log).
  **Bump `schema_version`.**
- `copy.{es,en}.json`, `copy.family.{es,en}.json` — `skills{}` → `blueprints{}`.
  The ~119 name/description/requires values are **unchanged**; only the
  container key moves. This is not a re-authoring job.

### Code

- `src/features/autonomy/data/index.ts` — `Skill` → `Blueprint`, `getJobsBySkill` →
  `getJobsByBlueprint`
- `src/features/autonomy/lib/match-skill-coverage.ts` → `suggest-blueprint-coverage.ts`,
  demoted to suggestions; explicit `blueprint_ids` becomes the source of truth
- `src/features/autonomy/components/skills/` → `blueprints/` (4 components)
- `src/features/autonomy/components/CoverageView.tsx` — reframe as hiring report
- `scripts/validate-autonomy-catalog.mjs` — updated keys; the
  `AUTONOMY_REQUIRE_FULL_COVERAGE` gate carries over unchanged
- `daemon/src/agent/tools/autonomy.ts` — `query_jobs` gains blueprint fields;
  likely a new `query_blueprints`
- `src/messages/{es,en}.json` — `autonomy.skills.*` → `autonomy.blueprints.*`,
  plus new hiring-flow strings, both locales (hiring-flow strings only needed
  once §9's follow-on epic starts)

Prose/UI note: **"Agent Blueprint"** is the full user-facing term;
**`Blueprint`** (bare) is fine as the TypeScript type/identifier name, the same
way `Role` was used bare in code in the original proposal. Don't stutter
`AgentBlueprint` in code — the `autonomy` feature namespace already
disambiguates it.

### Docs

`docs/AUTONOMY-MAP.md` and `AGENTS.md` get a short pointer to this decision now
(PRP 01, done as part of recording this decision — see §10). Their full
terminology sweep, plus `docs/CAPABILITIES.md` and `daemon/README.md`, waits
for the PRPs that actually ship the rename in code (02–03).

### What does NOT change

- `daemon/skills/` — untouched. It was right all along; it just gets its word back.
- The catalogs' actual prose — 165+84 jobs of bilingual content is safe.
- `agent_fleet_config`'s existing columns, including `mode`.
- `public.agents` (Kanban) — deliberately deferred, see §8.
- The two-plane split, the mode/catalog scoping, and the evidence rule for
  `live`. All of it survives intact.

---

## 7. Risks and honest costs

1. **Broad but shallow rename.** It touches ~15 files plus 4 catalog JSONs and 2
   message catalogs. Every individual change is mechanical; the risk is a missed
   reference, not a hard problem. `npm run typecheck`, `npm run i18n:lint`, and
   `npm run validate:autonomy` between them catch nearly all of it — the seam
   that stays uncovered is the browser, which this environment has never been
   able to exercise (a standing gap across every autonomy epic to date).
2. ~~The 7 two-skill jobs need a human decision.~~ **Resolved (§10):** nominate
   a single owning blueprint for all 7. None of them turned out to need real
   co-ownership.
3. **`schema_version` bump on a catalog with live board state.** `autonomy_job_state`
   keys on `job_id`, and job ids are **not** changing — so existing board state
   survives. Worth an explicit verification step in the epic rather than an
   assumption.
4. **Bilingual surface.** Two locales × two catalogs. The rename is key-level,
   not prose-level. New hiring-flow UI strings are deferred along with the
   hiring flow itself (§9), so this epic adds no new bilingual content.
5. ~~"Role" is now overloaded against `owner`/`admin`/`member`.~~ **Resolved by
   the vocabulary choice itself:** "Agent Blueprint" has no overlap with the
   permissions `role` at all. This was one of the two reasons Blueprint won
   over Role (§4) — no mitigation needed because the collision no longer
   exists.

---

## 8. Deliberately out of scope

- **Renaming `public.agents`** (the Kanban AI-teammate roster). It is the third
  "agent" and it should eventually become `board_teammates` or similar. But it
  is live in 5 files across tasks/search/openclaw routes, it has its own uuid
  identity, and bundling it here doubles the blast radius for an unrelated
  cleanup. **Separate epic.** Noted in `AGENTS.md`'s "Known alpha gaps" so it
  isn't forgotten.
- **Making the catalog user-editable.** Tempting once it looks like an org chart,
  and it directly contradicts §4's plane split. If it is ever wanted, it needs
  its own design — probably per-installation *overlays* on top of the framework
  catalog, never a fork of it.
- **Auto-hiring.** The "hire this blueprint" flow should scaffold an agent and
  open it for review. It should not create and activate a live agent
  unattended. (Also see §9 — the whole hiring flow is deferred to a follow-on
  epic, not just auto-hiring within it.)

---

## 9. Epic shape

This epic covers **vocabulary and the explicit link only** — PRPs 01–05 below.
The hiring flow (open blueprint → scaffold agent → review → activate) and the
coverage view's reframe as a hiring report are real, but deliberately **not**
bundled in: they're higher-risk, more novel UI built on words that haven't
been used in anger yet. They become their own follow-on epic once this one has
shipped and the vocabulary has settled in real use (decision log, §10, item 4).

| PRP | Scope | Depends on |
|---|---|---|
| 01 | Vocabulary decision recorded (**Agent Blueprint**); this doc promoted to reference; `AGENTS.md` + `docs/AUTONOMY-MAP.md` get a pointer | — |
| 02 | Catalog schema rename (`skills[]`→`blueprints[]`, `jobs[].blueprint`), `schema_version` bump, validator updated, the 7 two-skill jobs resolved by nominating single owners | 01 |
| 03 | App-side rename: types, components, i18n keys, coverage lib → suggestions | 02 |
| 04 | `agent_fleet_config.blueprint_ids` migration + Settings UI to declare it; coverage switches to explicit-link-first | 03 |
| 05 | Widen `linked_kind` to `tool`/`api`; daemon `query_blueprints` tool; `query_jobs` returns blueprint context | 04 |

PRPs 01–03 are the de-risking half: they fix the user-visible collision and the
fuzzy-match dishonesty and are shippable on their own. **04–05 are the
payoff's foundation** — the explicit link that makes a future hiring flow
honest instead of guessed. If the epic has to be cut short, cutting after 04
leaves the product coherent.

**Follow-on epic (not started, not scoped in detail here):** the hiring flow
itself — open blueprint → scaffold an `agent_fleet_config` row pre-filled from
it → review → activate — plus reframing `CoverageView` as a hiring report.
Depends on 05.

---

## 10. Decision log

Resolved 2026-08-05. This section used to be titled "decisions needed before
an epic can be written" — kept here as a record of what was decided and why,
not as an open question.

1. **Vocabulary: Department → Agent Blueprint → Job → Action, with Agent as
   the runtime filler.** Accepted. "Role" was the original recommendation in
   this document but was dropped — it collides with the permissions system
   (`owner`/`admin`/`member`) and reads as more developer/framework-flavored
   (CrewAI's `role=` parameter) than the current "AI employee" product
   category this concept actually belongs to.
2. **Agent Blueprint, not "Position," not "Job Title," not "Persona."**
   Position was the fallback if Role's permissions collision proved
   unacceptable — moot once Blueprint was on the table, since Blueprint has the
   same zero-collision property. Job Title was considered (closest to the
   literal data, matches the "AI employee" marketing category directly) but
   lost to Blueprint on one point: "job title" describes only the *name*, not
   the *template-you-build-from* relationship to a real agent, which is the
   more useful property to encode in the noun. Persona was rejected — it
   implies an identity that's already been brought to life, a poor fit for a
   catalog where most entries are still unfilled.
3. **The 7 two-skill jobs: nominate a single owning blueprint each.** Applies
   to all 7 (3 business: `marketing--competitor-analysis`,
   `customer--faq-self-serve`, `marketing--image-generation`; 4 family:
   `money--spend-categorization`, `food--grocery-budget-tracking`,
   `time--trip-budgeting`, `records--subscription-renewal-reminders`). None of
   the 7 present a genuine co-ownership case — each is nominally split across
   two specialists (e.g. one analyst per short-video platform) but has a clear
   primary owner. The array fallback is not needed. Exact per-job nominations
   happen in PRP 02, not here.
4. **The hiring flow is split into a follow-on epic**, not bundled into this
   one. Reasoning: it's the more novel, higher-risk piece of UI, and building
   it on vocabulary that hasn't shipped yet compounds risk for no reason. Ship
   the rename, let "Agent Blueprint" settle in real use across a release, then
   build hiring on solid ground. See §9.
5. **Deferring the `public.agents` rename is accepted.** One "agent" collision
   (the Kanban roster) stays alive, out of the user's way, tracked in
   `AGENTS.md`'s "Known alpha gaps" rather than forgotten. Separate future
   epic, per §8.

## Connected Action vocabulary

These names stay deliberately separate:

- **Connection** — a write-only, encrypted provider destination reviewed in
  Capabilities → Integrations. It is not a tool, Skill, Agent, or Blueprint.
- **Action** — one bounded named effect backed by a fixed Connection. It can
  be granted directly to an Agent or through an active Skill.
- **Skill** — reusable guidance plus capabilities an Agent equips; it may
  refer to an active Action but never contains a Connection or creates one.
- **Tool** — the daemon-facing callable surface. Each active Action appears as
  one strict dynamic internal tool, not as an external MCP server.
- **Agent Blueprint** — a catalogued role that may be hired into a real Agent;
  it is unrelated to an Action grant and must not be used as a synonym for an
  Agent, Skill, or Kanban board teammate.
- **Equipment** (`dapta-mcp-integration` PRP 06) — a small, code-owned mapping
  from an Agent Blueprint to the remote MCP capability packs (Dapta today)
  that role benefits from. Distinct from all five states above: Connected,
  Configured, and Equipped are facts about a Connection/grant, never
  evidence that a Blueprint is "Filled" — that stays `BlueprintCoverageBadge`
  and the hiring report's job, untouched by equipment state. See
  `docs/AUTONOMY-MAP.md`'s "Dapta equipment" section.
