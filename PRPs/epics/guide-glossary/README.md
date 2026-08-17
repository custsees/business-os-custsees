# EPIC: Guide Glossary (`guide-glossary`)

> **Status:** Not started. Scoped 2026-08-14 from an owner-supplied
> screenshot + full copy of an external "AI method" course glossary, with
> filtering/scope decisions confirmed via AskUserQuestion (see Fixed
> decisions below).

## Goal

`/guide` today teaches exactly one vocabulary: business-os's own product
nouns (`department → job → blueprint → agent → skill → equipment →
connection → action → project → task → evidence → live`), via a single
un-tabbed page (`src/features/guide/components/GuidePage.tsx`) — an
interactive concept map + `DefinitionPanel` + `JourneyGrid`.

It has no answer for the more basic question underneath that: *what's an
LLM, what's a harness, what's MCP, what's the difference between Claude and
GPT?* That's industry-wide AI/agent vocabulary, not this app's own nouns —
and it's a different teaching mode entirely: a sequential "read once" primer
(10 core ideas) plus a searchable, categorized reference (~50 terms), not an
interactive diagram.

Give `/guide` a second, independent view — **Glossary** — for exactly that,
and give the existing content a real home as its own **Concepts** tab now
that `/guide` has more than one thing to show.

## Scope

1. [01-tab-shell.md](01-tab-shell.md) — `/guide` gains a `?tab=` shell
   (mirroring `CapabilitiesShell`'s pattern exactly). Today's page becomes
   the `concepts` tab, content unchanged. No visible behavior change: with
   only one tab registered, no tab bar renders yet.
2. [02-core-ideas-view.md](02-core-ideas-view.md) — the Glossary tab goes
   live: intro copy + "The 10 core ideas" as ten sequential cards. The tab
   bar appears for the first time (two real, complete tabs).
3. [03-searchable-term-catalog.md](03-searchable-term-catalog.md) — the
   ~50-term categorized, searchable catalog underneath the core ideas
   (mirroring Deck's `CatalogToolbar` search+chip pattern), full bilingual
   content authoring, and a coverage test guaranteeing every term has both
   locales.

Each PRP ships a complete, non-broken increment on its own — this is **not**
one PRP split into three for paperwork; PRP 02 and 03 can land as separate
merged PRs with real time between them without leaving `/guide` in a broken
or half-rendered state.

## Fixed decisions

Confirmed with the owner 2026-08-14:

- **Term filtering policy:** exclude any glossary term that names a tool
  business-os doesn't actually use. Concretely, drop **Notion**, **Work
  mode (ChatGPT in the browser)**, **Agent email**, **Vercel**, **QR
  (code)**, **WhatsApp Business**, and **WhatsApp Business API** — 7 of the
  ~65 pasted terms. Every generic infrastructure term (Server, Database,
  API, Hosting, Repository, ...) and every AI/model term (including GPT,
  Gemini, and "Other models" — kept as landscape context even though
  business-os's own fleet only ever runs Claude, per `daemon/src/agent/
  models.ts`) stays as-is. The **10 core ideas are not filtered** — none of
  them names a mismatched tool as their subject (see "Flagged for sign-off"
  below for two prose-level exceptions).
- **i18n:** full bilingual (`en` + `es`) from the start, authored as
  `guide.glossary.*` i18n keys — the same ids-in-TS / prose-in-i18n split
  `guide.concepts.*` already uses, **not** the autonomy catalog's separate
  `copy.en.json`/`copy.es.json` file pattern. `docs/AUTONOMY-MAP.md`'s
  pattern doesn't apply here; `guide`'s own established pattern does.
- **PRP granularity:** a phased epic (this one), not one PRP — matches how
  every other data-model + UI + bilingual-content feature in this repo has
  shipped (`software-dev-department`, `agent-blueprint-taxonomy`, etc.).
- **Default tab:** `concepts` stays the default landing view for a bare
  `/guide` visit, exactly like today. `glossary` is reached via
  `/guide?tab=glossary`, same URL contract `CapabilitiesShell` already
  uses (bare path for the default tab, `?tab=X` otherwise).

## Flagged for owner sign-off during content authoring (PRP 02/03)

The chosen policy above is term-list filtering, not prose rewriting — but
three places in the *kept* prose itself name a tool business-os doesn't use,
which would ship something factually wrong about this specific product if
left verbatim:

1. Core idea 9, **"The agent that responds (WhatsApp, email, 24/7)"** —
   title and body both say "WhatsApp"; business-os's real always-on channel
   is Telegram (`daemon`'s Telegram bot, per `AGENTS.md`). Proposed:
   swap "WhatsApp" → "Telegram" in the title and body, nothing else.
2. Core idea 6, **"Knowing how to ask (the request)"** — body says "It's
   the school's core skill," a leftover reference to the source course.
   Proposed: reword to "It's the core skill for working with any agent."
3. The **"Stack (your toolbox)"** intro paragraph (renders above the
   category filters) says "the services where you publish (e.g. Vercel or
   Notion)." Proposed: reword the parenthetical to something
   deployment-neutral, e.g. "(where your product actually runs)," since
   business-os deploys via VPS + Docker + Caddy (`DEPLOY.md`), not Vercel.

None of these are implemented until PRP 02/03's content-authoring step,
and the owner should confirm or override each one at that point — this
README just makes sure they aren't silently baked in.

## Known hazards, named up front

- **Two "agent" vocabularies on the same page.** The Glossary's `Agent`
  term (industry-101: "a program that... runs steps and uses tools") and
  the Concepts tab's `agent` node (business-os's own fleet-config row) are
  both real, both correct, and answer different questions. The same
  overlap exists for `skill`/`Skills (recipes)` and `connection`/`MCP (the
  plugs)`. Mitigate with clear, distinct tab framing — Concepts explains
  *this app's* model, Glossary explains *the industry's* vocabulary — not
  by merging or deduping the two.
- **Intentional internal duplication.** The pasted source itself repeats
  core vocabulary — "The harness" is both a 10-core-ideas essay AND a
  Tools-category glossary term (same for `Prompt`, `Memory`, `Agent`, `MCP`,
  `Skills`). This is normal for a "primer + quick-lookup index" pair, not a
  content bug — do not deduplicate it away.
- **Content volume.** ~50 surviving terms + 10 core ideas × 2 locales is a
  lot of prose. Author it the way `software-dev-department` authored its
  24-job × 2-locale content: a throwaway generation pass, verified against
  a coverage test, not ~120 hand-written edits.

## Out of scope

- Any change to the existing Concepts tab's own content (the
  department→job→...→live flow) beyond relocating it into a tab — untouched
  otherwise.
- A single search that spans both tabs at once. Each tab keeps its own
  independent search/filter scope in this epic.
- A real "missing a term? write to us" feedback mechanism. The footer CTA
  either stays static text or points at something that already exists
  (e.g. "ask your agent in Chat") — no new support-ticket surface gets
  built for this.
- Any change to `/guide`'s role/module gating — inherited as-is
  (`owner`/`admin`/`member`, `guide` module enabled by default, per
  `src/lib/permissions.ts` and `src/lib/modules.ts`).
