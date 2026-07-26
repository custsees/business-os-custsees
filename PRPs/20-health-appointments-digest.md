# PRP 20 — Upcoming doctor-visit digest + reminders (per kid)

> **Status: PROPOSED — not started.** Written 2026-07-26 from the owner's ask:
> "something similar [to events discovery] for my other kid — gets me all the
> information about upcoming visits to the doctor." One owner input decides the
> shape (see "The source question"); track A below works with zero new schema
> regardless of the answer.

## Goal

The family never gets surprised by a medical appointment: a recurring digest of
**upcoming doctor/dentist/vaccine visits** for a kid (or the whole family),
delivered to a specific Telegram group/topic, plus a day-before reminder. Same
spirit as the events scout — proactive push, nothing to remember to check — but
the source of truth for appointments is different from "a public webpage", which
is why this is its own PRP and not just a PRP 19 scout instance.

## The source question (owner input)

Where does appointment info actually originate?

- **A. The family calendar** (appointments are booked by phone/in person and
  someone records them) → track A alone is the whole feature, and it needs **no
  new tables, tools, or Settings UI** — only a skill, an agent entry, and cron
  jobs.
- **B. A clinic/insurer portal with a publicly readable page** → track A + a
  PRP 19 scout instance pointed at it (track B).
- **C. A login-gated portal** → same limitation as PRP 19's login-gated school
  platforms: WebFetch can't read it. Track A alone, with appointments entered
  via chat/Telegram ("agenda cita con el pediatra el martes 10am") — one
  sentence to the agent is the capture cost.

Most likely answer is A or C, which is why track A is the core and track B is
optional.

## Track A (core) — calendar-based digest, zero new schema

### Why the framework already has everything (verified)

- The daemon's calendar tool (`daemon/src/agent/tools/calendar.ts`) already
  exposes event querying and creation against `/api/calendar/agent`; the
  Google Calendar mirror is the single source of truth for family scheduling
  (`docs/CALENDAR-AND-CRONS.md`).
- Capture already works today: telling the agent (web chat or Telegram) to book
  "cita con el pediatra" creates the event through the one calendar pen; a
  self-service OAuth reconnect flow for the underlying Google account was
  planned separately (see the google-calendar-oauth plan) and doesn't block
  this.
- Per-job Telegram group/topic delivery: PRP 14 (`telegram: {chatId, threadId}`).
- Least-privilege agent + skill mechanics: PRP 09.

### Design

- **Convention, not schema**: medical appointments are recognized in the
  calendar by keyword match (pediatra, doctor, dentista, vacuna, ortodoncia,
  laboratorio, cita médica…) and/or an agreed title prefix like `[Salud]` /
  `[Salud:Kid2]`. The skill documents the convention; the capture prompt (chat)
  naturally produces it. A dedicated "Salud" Google calendar is a valid
  alternative the skill can also honor — decide with the owner at
  implementation, both are pure convention.
- **New skill** `daemon/skills/health-appointments/`: grants `query_events`
  only. Instructions: query the next 14 days, filter to medical appointments
  per the convention (optionally scoped to one kid by name/prefix given in the
  cron prompt), format: date+time, who, where, with any prep notes from the
  event description; explicitly say "Sin citas próximas" when empty rather
  than staying silent (a silent digest is indistinguishable from a broken one).
- **New agent** `health-aide`: `tools: []`, `skills: ["health-appointments"]`,
  `claude-sonnet-5`, `effort: medium`. Separate from `scout` because its tool
  surface (calendar read) is disjoint from the scout's (WebFetch + scout
  tools) — least privilege per agent, and its own Cron History trail.
- **Two cron jobs** per audience in `crons.json` (git-ignored,
  per-installation), both `agentId: "health-aide"`, `silent: true`,
  `telegram: {chatId, threadId?}` → the kid-2 family group:
  - `health-kid2-weekly` (e.g. `0 8 * * 0`): 14-day lookahead digest.
  - `health-kid2-tomorrow` (e.g. `0 19 * * *`): tomorrow's appointments only;
    **must send nothing at all when there are none** (this job is the exception
    to the say-when-empty rule — a daily "no appointments tomorrow" is noise;
    the weekly digest is the liveness signal).

### Files

```
daemon/skills/health-appointments/skill.json    # new
daemon/skills/health-appointments/SKILL.md      # new
daemon/agents.example.json                      # modified — health-aide
daemon/crons.example.json                       # modified — the 2 example jobs (placeholder chatId)
docs/CALENDAR-AND-CRONS.md                      # modified — short "health digest" section + the title convention
AGENTS.md                                       # modified — mention in optional wiring
PRPs/README.md                                  # modified — this row
```

No app code, no migration, no i18n strings (no UI surface).

## Track B (optional) — portal scout

If the clinic/insurer exposes a publicly readable appointments or announcements
page: create a `health-kid2` scout via PRP 19's Settings card, sources = the
portal URL(s), context = "upcoming medical appointments and clinic notices for
<kid>", and one more cron pinned to the shared `scout` agent delivering to the
same group. **Zero code beyond PRP 19** — this track is literally configuration,
which is the payoff of making PRP 19 generic. Depends on PRP 19 having landed.

## Acceptance criteria (track A)

- With 2+ medical events and 1 non-medical event in the next 14 days, the
  weekly job's Telegram message lists exactly the medical ones, to the
  configured group/topic, no DMs.
- With a medical event tomorrow, the daily job sends the reminder; with none,
  it sends nothing (verify no message, not an empty message).
- `health-aide`'s `effectiveAllowedTools` is exactly `query_events` (+ nothing
  from the no-`tools`-key default leak).
- Capture round-trip: ask the agent in chat to book a pediatric appointment
  with the agreed convention → it appears in the next digest run.
- Daemon typecheck + tests clean (registry tests updated for the new
  agent/skill).

## Future phase (out of scope)

- Vaccination-schedule tracking against age (needs per-kid birthdate config —
  a natural PRP 21 discovery item).
- Post-visit notes into Segundo Cerebro ("what the doctor said") — capture via
  chat already works informally; a structured health log is a deliberate
  future decision.
- Email ingestion of appointment confirmations (shared future phase with
  PRP 19's login-gated platforms).
