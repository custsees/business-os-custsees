# Multi-deployment — reusing this repo as a white-label template

This repo is the **framework**, not a live installation. The goal: stand up a
new, fully independent instance for each family or company (own Supabase
project, own daemon, own agent fleet) **without ever touching or committing
anything installation-specific here**. This doc is the strategy for doing that
repeatably, plus the exact commands per target (local machine, fresh VPS).

## The boundary: framework vs. installation

| Lives in this repo (shared, versioned, never client-specific) | Lives only on the installation (never committed here) |
|---|---|
| `src/`, `daemon/src/`, `supabase/migrations/`, `docs/`, `PRPs/`, `daemon/skills/` (product code — see `PRPs/completed/epics/multi-agent/03-tools-skills-delegation.md`'s status note on why skills are committed, unlike cron config) | `.env.local` (app), `daemon/.env` (daemon dev), root `.env` (docker) |
| `.env.example`, `daemon/.env.example` | The Supabase **project** itself — its own URL/keys, its own data, its own copy of the schema (via `db push`), **including** this installation's real agent fleet (PRP 13 — see below) |
| `daemon/crons.example.json` (demo/reference jobs) | `daemon/crons.json` — this installation's real cron jobs (git-ignored) |
| `daemon/agents.example.json` (legacy reference fleet, see below) | `daemon/agents.json` — legacy per-installation fleet file (git-ignored), only relevant if you haven't migrated to PRP 13 |

`crons.json` is git-ignored (`daemon/.gitignore`) — copying it from its
`.example` and editing it can never accidentally get committed back into this
repo, no matter which clone you're standing in.

### Connected Actions isolation

Each installation owns a distinct `CUSTOM_ACTIONS_ENCRYPTION_KEY` in its app
environment. Generate and back it up outside the framework repository; never
copy it from another client, put it in a migration, or give it to the daemon.
The key encrypts that installation's fixed Connection destinations, while the
daemon cache remains public-metadata-only. Losing it requires each Connection
to be entered again, so treat backup/restore as part of installation handoff.

### App Connections (MCP providers) isolation

Same custody rules, one more key per provider — though not always in the
same *place*. `COMPOSIO_API_KEY` (env var, per-installation, never shared
between customers, never committed) powers Capabilities → MCP's app catalog
(Gmail, Slack, Notion, and the rest of the curated shortlist —
`PRPs/epics/mcp-app-connections/`). **Dapta's workspace key is different**
(`PRPs/completed/epics/dapta-mcp-integration/` PRP 02): there is no `DAPTA_API_KEY`
env var at all — the owner pastes it once through the Dapta card's own
in-app modal, and it is validated against the real workspace, encrypted with
`CUSTOM_ACTIONS_ENCRYPTION_KEY` (the same envelope Connected Actions and
Composio sessions use), and stored as one row in `mcp_connections`. That
means Dapta's key rides the *database* backup/restore story, not the env-var
one — losing `CUSTOM_ACTIONS_ENCRYPTION_KEY` breaks it exactly like it
breaks every other encrypted connection, but there is no separate secrets-
manager entry to provision for it the way `COMPOSIO_API_KEY` needs one.
Either way, a provider key (env var or in-app) is a real credential against
a third-party vendor, not just an encryption key for data this app already
owns — treat it accordingly. An absent/never-entered key disables that
provider's card outright (an honest empty state, never a fake list of
connectable apps) without affecting any other provider's card; losing
access to a provider (revoked API key, revoked workspace key) breaks the
fleet's access to those apps until a new one is issued and re-entered. The
daemon holds **no provider credential of its own for any provider** — only
the app talks to Composio/Dapta/etc, and the daemon receives already-
resolved, encrypted-at-rest connection endpoints
over the existing bearer-token app↔daemon channel
(`GET /api/openclaw/mcp-connections`).

**Agent fleet (PRP 13): now Supabase, not a file.** The primary way to declare
a fleet is Capabilities → Agents → "+ Nuevo agente" in the running app, or any
direct write to this installation's own `agent_fleet_config` table — both are
already per-installation by construction (it's *that installation's* Supabase
project), so there's nothing to git-ignore anymore for a fresh setup. The
migration that creates the (empty) table ships in `supabase/migrations/` like
any other schema change — applying it is just `supabase db push`, same as
every other table. `daemon/agents.json` still works exactly as it always did,
as a **fallback** the daemon only consults if it can't reach the app at all
(see `daemon/README.md`'s "Agent fleet" section for the full resolution
order) — keep using it if you'd rather not depend on Supabase for fleet
config, but new installations don't need to touch it.

## Two deployment targets (both already scripted end-to-end)

**Local machine** (dev, testing, or a family running their own hardware) —
follow `AGENTS.md`'s "First-run setup": clone, `npm install`,
`cp .env.example .env.local` (+ `cp daemon/.env.example daemon/.env`), link +
push a **new** Supabase project, `npm run dev` + `npm run dev -w daemon`.

**Fresh VPS** (production) — already a single idempotent script:

```bash
git clone https://github.com/custsees/business-os-custsees.git business-os-<client>
cd business-os-<client>
bash deploy/vps-bootstrap.sh   # asks for Supabase/Anthropic/etc, writes .env, docker compose up
```

`deploy/vps-bootstrap.sh` won't overwrite an existing `.env` (safe to re-run)
and auto-creates `daemon/crons.json` from the example if missing. Once
`supabase db push` has applied the `agent_fleet_config` migration, your agent
fleet needs nothing from this script at all — create it from Capabilities → Agents
in the running app, no rebuild, no restart. `daemon/agents.json` stays
unmentioned by the bootstrap script on purpose (leaving it absent preserves
the "no fleet configured ⇒ one default agent from your `.env`" behavior); it's
only worth touching if you deliberately want the legacy, Supabase-independent
fallback (`cp daemon/agents.example.json daemon/agents.json`, edited **before**
`docker compose up -d --build` — the Dockerfile `COPY`s it at build time;
unlike `crons.json`, it is not bind-mounted, so a later edit needs a rebuild,
not just a restart — see the comment in `docker-compose.yml`).

Both targets are already "one clone = one installation." What was missing
(closed 2026-07-19) was `agents.json` never being git-ignored — anyone who
customized a fleet locally risked committing their real persona/config into
this shared repo on their next broad `git add`.

## The one real decision: config-only, or code-diverging?

Every installation needs its **own config** (above) no matter what. The
question that decides your git topology is whether any installation will ever
need **code** that shouldn't go back into this shared template — a bespoke
feature, custom branding, a one-off tool.

**Start here — config-only (recommended default):** don't create a new repo
at all. Every installation is just a `git clone` (or later, a `git pull`) of
this exact repo, on its own machine/VPS, with its own git-ignored config and
its own Supabase project. Shipping a framework improvement to an existing
installation is `git pull` + restart. Zero repo-management overhead. This
covers the common case — different families/companies mostly differ by data
and agent persona text, not code.

**Graduate only the installation that actually needs it:** the first time a
specific family/company needs a real code change that shouldn't land in the
shared template (custom theming, a bespoke feature, a client-only tool):

```bash
# from a fresh clone of the template, for that ONE client:
git remote rename origin upstream
git remote add origin <new-empty-repo-url-for-this-client>
git push -u origin main
```

That installation now has its own repo + history. Its custom commits live
there. To pull future framework improvements into it later:

```bash
git fetch upstream
git merge upstream/main
```

Don't do this preemptively for every installation — it adds real overhead
(tracking an upstream remote, resolving merge conflicts on every framework
update) for a divergence that may never happen. Graduate one installation at
a time, only when it actually needs custom code.

(Equivalently, GitHub's "Use this template" button does the same thing in one
click — new repo, fresh history — if you'd rather not run the remote
commands by hand. Add `upstream` afterward the same way if you want that
installation to be able to pull framework updates later.)

## Per-installation checklist

1. `git clone` into its own directory / its own VPS — never reuse another
   installation's checkout.
2. New Supabase project (`npx supabase link --project-ref <ref> && npx supabase db push`) — never point two installations at the same project.
3. Local: `.env.local` + `daemon/.env`. VPS: `bash deploy/vps-bootstrap.sh`.
   Either way: this installation's own `OWNER_EMAIL`, own
   `OPENCLAW_GATEWAY_TOKEN`, own `ANTHROPIC_API_KEY`.
4. Optional: create this family/company's own agent fleet and personas from
   Capabilities → Agents in the running app (step 2's `db push` already applied
   the `agent_fleet_config` migration) — nothing to `cp` or git-ignore, it's
   already this installation's own Supabase project. `cp
   daemon/agents.example.json daemon/agents.json` is still there as a legacy,
   Supabase-independent fallback if you'd rather not use it.
5. Optional: `cp daemon/crons.example.json daemon/crons.json` → this
   installation's own scheduled jobs.
6. Never `git push` a real `daemon/agents.json`/`daemon/crons.json` back to `custsees/business-os-custsees`.
7. To pull framework improvements later: `git pull` (config-only path) or
   `git fetch upstream && git merge upstream/main` (graduated path).
8. Optional, local Windows installs: `npm run keepalive:register` so the app
   and daemon survive a reboot on their own — see
   `scripts/keepalive/README.md`. Nothing to configure per-installation
   beyond running it; task names are already suffixed with the checkout's
   folder name (step 1 says never reuse a checkout, so this always resolves
   uniquely). VPS installs already get this for free from Docker's
   `restart: unless-stopped`.

The **Command Deck** (`/deck`, `docs/COMMAND-DECK.md`) needs nothing from
this checklist either — it reads this installation's own daemon and Supabase
project like everything else, so it's correct from the first `npm run dev`
with no extra config.

Because each installation has its own `DATA_DIR`, the daemon's single-instance
lock (PRP 17, `daemon/src/lock.ts`) lets these clones coexist — it only refuses
a **second daemon of the same installation** (same `DATA_DIR`), which is the
footgun that fires crons and Telegram deliveries twice. Never run two
`npm run dev -w daemon` (or two deploys) against the same checkout/`DATA_DIR`;
if you must, `DAEMON_ALLOW_MULTIPLE=1` bypasses the lock (and you own the
consequences). See `daemon/README.md` → "One instance per installation".

## Hard rule for this repo specifically

This repo's own git history should only ever contain framework code and
`.example` configs — never a real `OWNER_EMAIL`, API key, Supabase project
ref, or a specific family/company's actual `agents.json`/`crons.json`. If you
ever need to test something live against this checkout, use disposable/dummy
credentials and don't commit the result.

## Per-installation, never in the template

`installation_modules` is **installation data, not framework data**: which
modules this family or company runs, and the base currency their money is
computed in. It never belongs in the template repo, for the same reason
`agents.json` and `crons.json` don't — a template that ships someone's module
config makes the next installation inherit decisions nobody made for it.

An absent row means "enabled, with defaults", so a fresh clone works with no
seeding at all. See `docs/FINANCES.md` for what the `family` / `business` modes
change.
