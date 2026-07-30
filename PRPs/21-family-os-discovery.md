# PRP 21 — Family OS discovery: map the framework onto family management

> **Status: PROPOSED — not started.** Written 2026-07-26 from the owner's ask:
> "discover what are the benefits of what we have in this framework — agents,
> cron jobs, skills — for managing my family; suggest the different areas."
> This is a **discovery/docs PRP**: its deliverable is a playbook + prioritized
> backlog, not code.

## Goal

A deliberate answer to "what should this installation's agent fleet do for a
family," instead of accreting one-off crons reactively. Deliverables:

1. **`docs/FAMILY-PLAYBOOK.md`** — for each family area: what the framework
   already provides, what's one config away, what needs a small PRP, and what's
   deliberately out of scope. Written generically (white-label template rule —
   any family installation can use it), with this installation as the worked
   example only where it clarifies.
2. **A prioritized candidate backlog** (a section of the playbook): each
   candidate scored on owner-value vs. build cost, so the next 3–5 PRPs are a
   pick-from-list, not a brainstorm.
3. **Example fleet config**: additions to `daemon/agents.example.json` /
   `daemon/crons.example.json` for anything that turns out to be pure config.

## The primitives being mapped (what "the framework" means here)

| Primitive | What it gives a family |
|---|---|
| **Agents** (registry, per-agent tools/skills/model, delegation) | Scoped specialists with least privilege + their own audit trail (`events-scout`, PRP 19's `scout`, PRP 20's `health-aide`), and member-scoped chat access (multi-agent epic PRP-04) — each family member can have an agent that sees only what they should |
| **Crons** (declarative jobs, per-job agent + Telegram group/topic delivery) | Proactive rhythm: daily briefings, weekly digests, deadline reminders — pushed where the family already talks (PRPs 08, 14) |
| **Skills** | Reusable "how to do X" capability bundles equippable onto any agent |
| **Board/tasks + projects + Todoist sync** | Shared chores/errands with phone sync (`docs/TODOIST.md`, `docs/PROJECTS.md`) |
| **Calendar (one pen, mirrored)** | The family's shared time source of truth |
| **Finances** | Household money capture + monthly closes (`docs/FINANCES.md`) |
| **Segundo Cerebro / MEMORY_ROOT** | Curated family knowledge the agent can read and synthesize |
| **Notifications + Telegram groups/topics** | Per-audience delivery: whole-family group, per-kid topics, parent-only DMs |
| **Command Deck** | The observability layer: is the fleet actually running, what did each agent do |

## Candidate areas (starting inventory — the PRP's job is to score and cut)

1. **School & education (per kid)** — school comms scout (PRP 19), homework /
   permission-slip deadlines → board tasks with Todoist sync, school-year
   calendar import.
2. **Health** — appointment digest + reminders (PRP 20), vaccination schedule
   vs. age, medication courses, insurance/checkup renewals.
3. **Activities & enrichment** — local events (shipped, PRP 09), sports team
   schedule scouts, registration-window watchers ("summer camp signup opens
   Monday").
4. **Household logistics** — chore rotation → board project, maintenance
   reminders (car service, filters, gas refills) as long-period crons, grocery/
   meal-planning capture via chat.
5. **Family finances layer** — school-fee due dates, subscription audit cron,
   per-kid allowance tracking on top of existing movements.
6. **Coordination & communication** — the existing daily briefing tuned per
   audience (parents vs. family group), week-ahead Sunday digest, conflict
   detection ("both kids have something Saturday 10am").
7. **Memory & records** — birthdays/gifts with lead-time reminders, document
   renewals (passports, IDs, school enrollment) as year-scale crons, per-kid
   Segundo Cerebro sections (milestones, sizes, doctor notes).
8. **Travel & breaks** — school-holiday tracking, trip prep checklists
   (template → board project), packing-list skill.
9. **Safety & admin** — emergency-info sheet the agent can recite, home
   inventory of critical docs/locations in MEMORY_ROOT.

## Method (execution steps)

1. **Inventory pass** — re-verify each primitive's current capability against
   the code/docs (don't trust this PRP's table blindly; it ages).
2. **Owner interview** — a short structured question set: family rhythm (who
   needs to know what, when), which Telegram groups/topics exist per audience,
   the recurring pain points ("what got forgotten in the last 3 months"), and
   per-kid specifics (school platform, activities, clinics). The answers to
   PRP 19/20's open inputs fold into this same interview.
3. **Write the playbook** — area by area: *works today / config away / needs a
   PRP / out of scope*, each "needs a PRP" entry with a 2–3 line sketch and a
   cost tag (S/M/L).
4. **Prioritize with the owner** — pick the next 3–5; open them as standalone
   PRPs (continuing this numbering) or config changes.
5. **Land example config** — anything that proved to be pure config goes into
   the `*.example.json` files so future installations inherit it.

## Fixed decisions

| Decision | Choice |
|---|---|
| Deliverable form | A doc + backlog + example config. No feature code in this PRP — building starts only after prioritization, in follow-up PRPs. |
| Genericity | Playbook is written for the template (any family installation); installation-specific facts (chat ids, school names, clinics) stay in Supabase config / `crons.json` / MEMORY_ROOT, never in the doc. |
| Relationship to PRPs 19/20 | They are the first two backlog items, already specced — the playbook references rather than re-specs them, and their open inputs are gathered in this PRP's interview step. |

## Acceptance criteria

- `docs/FAMILY-PLAYBOOK.md` exists, covers at least the 9 areas above with an
  honest works-today / config-away / needs-PRP / out-of-scope verdict each,
  and every "works today" claim cites the doc or code that backs it.
- The backlog section has S/M/L costs and an owner-agreed top 3–5.
- Example-config additions (if any) pass daemon schema validation
  (`npm test -w daemon`).
- `AGENTS.md` gains a one-line pointer to the playbook.
