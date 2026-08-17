# Capabilities

**The whole idea in two lines:**

1. `/capabilities` is the one place to configure what your fleet can do —
   Integrations, Skills, Agents, MCP, Automations, Credentials.
2. `/deck` is its sibling for the opposite question — what already happened.
   See [`COMMAND-DECK.md`](COMMAND-DECK.md) for that side.

Owner/admin only (`src/lib/permissions.ts`) — this exposes the whole
installation, same posture as `/deck`.

## Why this exists (PRP 25)

Before this shipped, the same three things lived in three different places:
`/deck` showed Skills/Agents/Crons **read-only**, `/settings` let you edit
Agents, `/ops` let you edit Crons. Two of those were real editors, one was a
dead-end mirror, and nothing told you which was which. This page is mostly a
**move, not a build** — six tabs, most of them wiring existing, working
components into one address instead of three.

## Navigation model

Start with **Automations → Agents → Skills**: an Automation triggers work, an
Agent performs it, and a Skill provides reusable guidance and approved
capabilities. Integrations, MCP, and Credentials remain in the separately
labelled **Infrastructure** group: setup/access capabilities, not work-flow
surfaces on the right of the same navigation bar.

The bare `/capabilities` URL opens **Automations**; all explicit `?tab=` links
remain stable. The primary pointer may play once per browser session to explain
the relationship. It never changes a tab or performs configuration. With
reduced motion it stays static while the same explanation remains visible as
text.

| Group | Display order |
|---|---|
| How work gets done | Automations → Agents → Skills |
| Infrastructure (setup & access) | Integrations → MCP → Credentials |

## Tab reference (not display order)

| Tab | What it is | Real or placeholder? |
|---|---|---|
| **Integrations** | Channel/app integrations — Google Calendar, Web Push, Local Events, Telegram, Todoist, Connected Actions | Real, full CRUD |
| **Skills** | Catalog of shipped and custom skills, create/edit custom skills, grant tools, and edit prompt guidance | Real, full CRUD |
| **Agents** | Your fleet — create/edit/disable, persona, model, effort, skills-first access, advanced direct capabilities, delegation | Real, full CRUD |
| **MCP** | The internal `business-os` server, plus a curated catalog of third-party apps (Gmail, Slack, Notion, ...) via Composio — browse/search/filter, connect/disconnect, and choose enabled actions + granted agents | Real catalog, connect flow, and action/grant modal; agents actually calling a connected app is `mcp-app-connections` epic PRP 05 |
| **Automations** | Every cron job — create/edit/pause/resume/run-now | Real, full CRUD |
| **Credentials** | Every env var that turns a feature on, and whether it's set — never the value | Real, read-only |

### The rule every tab follows

**A card with an action button must do something today.** The MCP tab's app
catalog (`mcp-app-connections` epic) shipped in two steps for exactly this
reason: PRP 02 rendered every card with live Composio data and deliberately
**no** `+ Connect` button, because clicking it wouldn't have done anything
yet. PRP 03 is what earned the button — `+ Connect` now genuinely walks
through the hosted Composio auth flow and the card really does say
`Connected` afterward. A grey "Connect" that silently does nothing reads as
broken, not unbuilt; shipping the card before the button worked at all was
the safer order. The old Integrations "backlog" grid (dimmed cards for
Gmail, Slack, WhatsApp, Drive, Notion, Shopify with a "coming soon" badge and
no button) followed the same rule and is now retired — that promise is the
MCP tab's real catalog instead.

## Skills — custom skill authoring & management

Shipped file-based skills (`daemon/skills/<name>/`) remain read-only code artifacts.
Custom skills stored in `daemon_skills` can be created, edited, soft-disabled, or hard-deleted by system owners and admins via the UI (`+ New Skill` button and edit modal). Custom skill edits immediately notify the daemon (`POST /agents/reload`) to re-sync agent system prompts. Soft-disabling warns when a skill is currently equipped by active agents, and hard-deletion is safely blocked while active agent references exist.

## Agents — the model catalog stays current on its own (PRP 26)

## Agents — skills first, direct access second

An agent's **Skills** are the normal way to say what it can do. A skill combines
plain-language guidance with the system capabilities it needs, so an owner can
configure an agent around outcomes rather than internal tool names.

The daemon still supports direct tool grants. They are useful when an agent
needs a one-off capability outside its Skills, or when an administrator needs
to impose an intentionally narrow technical boundary. In the Agent editor this
appears only under **Advanced: extra system capabilities**, where it is clearly
separate from Skills. The broad “all standard capabilities” option is also
advanced and is off by default for newly created agents. It grants built-in
capabilities only; Connected Actions remain explicit grants.

The agent detail view shows three distinct facts: equipped Skills, direct
system access, and the resulting effective system access. This prevents the
same capability from appearing as two competing setup choices while retaining
least-privilege control for administrators.

The model picker in an agent's edit form used to be a hand-written array
(`daemon/src/agent/commands.ts`) that only updated when someone edited code and
redeployed — it had already drifted from the app's own display-name list, and
neither one knew about a model released after the array was last touched.

Now the daemon merges that curated list with a cached, live lookup against
Anthropic's `/v1/models` (`daemon/src/agent/model-catalog.ts` +
`model-discovery.ts`, 6h cache). A newly-released model can be picked by typing
its id in the chat's `/model` command the same day it ships. In Capabilities →
Agents, a small summary line above the grid says how many models are in the
catalog and whether anything new turned up — or, if the daemon couldn't reach
Anthropic (no `ANTHROPIC_API_KEY`, or a failed request), says exactly that
instead of just showing fewer models with no explanation. A "Buscar modelos
nuevos" button forces an immediate re-check without waiting for the cache.

**Discovery only ever ADDS.** A model the API reports is only appended to the
catalog if it's newer than the newest curated model the API recognizes —
otherwise the picker would slowly fill up with every retired model the account
can still technically address. Curated entries are never hidden by a failed or
partial discovery; the safe list is always there.

**Nothing switches on its own.** If an agent isn't already on the catalog's
recommended model, its card shows a quiet "`<model>` available" chip — a hint,
not an action. Changing an agent's model is always one deliberate edit in its
form, never something the system decides for you; a model change is a cost and
behavior change that belongs to a human choice, not a background job.

A stored model id that has since fallen out of the catalog (discovery hasn't
run yet, or it was never curated) still shows correctly in the edit form,
marked "(not in the catalog)" — rather than a `<select>` silently defaulting to
its first option and showing the wrong model, which is worse than an ugly
label.

## Credentials — read-only, on purpose, forever

`GET /api/capabilities/credentials` (app) and `GET /credentials/status`
(daemon, `daemon/src/http/routes/credentials.ts`) both return **only
booleans**. Never a value, never a prefix, never enough to reconstruct
anything — the names aren't secret (they're all in `.env.example`,
versioned), the values are, and this tab exists specifically so nobody has
to open a terminal to check what's configured.

**The one thing this tab has to get exactly right**: a daemon that's simply
offline must read differently from a credential that was never set. If the
daemon doesn't answer, `daemonReachable: false` comes back and the affected
rows (Telegram, `ANTHROPIC_API_KEY`) show "couldn't ask", not a red X. This
codebase already learned this lesson once, the hard way, with `latest_close:
null` briefly rendering as "patrimonio cero" instead of "no close yet" — same
mistake, different feature, worth not repeating.

**Todoist gets an honest non-answer.** Its token lives only in
`integrations/todoist/sync.py`'s own environment — a standalone script,
invisible to both the app and the daemon. Neither process can check it, so
the tab says exactly that instead of inventing a checkmark.

## MCP — what's real, what isn't

The daemon already runs an MCP server internally (`business-os`, ~25 tools —
`daemon/src/agent/tools/index.ts`) that's how the agent operates the board,
calendar, and finances. The tab says so, with a live tool count, above the
catalog.

**External MCP servers are now a real, working catalog** (`mcp-app-connections`
epic, [`PRPs/epics/mcp-app-connections/`](../PRPs/epics/mcp-app-connections/)),
not a placeholder — Composio brokers a curated shortlist of ~20 third-party
apps (Gmail, Slack, Notion, GitHub, ...), filtered by the installation's
business/family mode. An owner/admin can browse, search, and filter that
catalog, and — as of PRP 03 — **actually connect one**: `+ Connect` opens a
confirm dialog, authorizes on Composio's hosted page ("Secured by
Composio"), and returns with the card showing `Connected`. `Disconnect`
revokes it. On the desktop build, authorizing opens the system browser
rather than an in-app webview (the Tauri build has no browser session), and
the modal polls until the connection lands.

**Connecting an app does not yet grant it to any agent** — that first
required a deliberate second step (epic decision, PRP 03's own design):
connecting an account and deciding which of its actions the fleet may use,
and which agents get it, are two separate steps. **As of PRP 04**, that
second step is real: a successful connect opens an action-selection modal
(also reachable later from a connected card's `Manage actions`) with the
app's individual actions as toggles — read-shaped actions on by default,
anything that sends/deletes/changes data off by default and gated behind an
inline acknowledgment — plus an explicit, always-non-empty agent picker.
Saving mints (or, on a later edit, updates in place) a per-connection
Composio session and stores its encrypted MCP endpoint. **Agents actually
calling a connected app shipped with PRP 05** — a granted agent can call a
real action of a connected app in a live chat turn, with confirmation
required first for anything that sends/deletes/changes data (decision 12),
and no daemon restart needed. See the epic README's "Correction
(2026-08-12)" for why the underlying Composio integration is built on
Sessions rather than the deprecated `composio.mcp.*` API the epic was
originally scoped against, and note that `connectedAccounts.link()`'s
callback contract only ever carries `?status=success` or `?status=failed` —
never a connected-account id, which is why the callback route does a
separate lookup rather than reading one off the URL.

**The underlying connection core is now provider-neutral**
(`dapta-mcp-integration` epic PRP 01,
[`PRPs/completed/epics/dapta-mcp-integration/`](../PRPs/completed/epics/dapta-mcp-integration/)):
`mcp_connections` (renamed from `composio_connections`) and
`agent_fleet_config.mcp_connection_ids` can hold a connection from any
registered provider, not only Composio, behind a small adapter interface
(`src/lib/mcp-connections/provider.ts`). This tab's *behavior* is unchanged
— Composio's OAuth-specific routes still live under `/api/composio/**` and
the catalog still reads/renders identically — the data model just no longer
requires the catalog to be Composio-only.

**Dapta is connectable** (`dapta-mcp-integration` epic PRP 02): a card that
always renders in this tab, independent of whether `COMPOSIO_API_KEY` is
set — Dapta is a direct-API-key provider (paste a workspace key, no OAuth
redirect) rather than one more entry in Composio's catalog. `+ Connect`
opens an in-app modal (never a redirect — there is nothing to redirect to)
that runs the real validation sequence against `https://mcp.dapta.ai/mcp`
before saving anything: `initialize`, `tools/list`, and a cheap
workspace-scoped read (`list_agents`) whose response is inspected for an
embedded JSON error, because Dapta's live server currently answers
`initialize`/`tools/list` successfully even for a missing or invalid key —
only the workspace read is a real credential test. A successful connect
encrypts the fixed endpoint and the key as a header (same AES-256-GCM
envelope Composio's session uses) and stores the row `connected`/inactive;
`Rotate key` re-runs the same validation on a new key before atomically
swapping the envelope, leaving the old one untouched on failure; `Disconnect`
means *remove from Business OS*, not revoke at Dapta — the card says so, and
strips the connection from every agent's grants in one transaction, but the
workspace key itself may remain active in Dapta until revoked there
directly.

**A connected workspace's tools are configured through "Configure tools"**
(`dapta-mcp-integration` epic PRP 03): a separate modal from Composio's
`AppActionsModal` — Dapta's UX (14 curated capability packs, a six-state
policy vocabulary, a 77-tool Advanced disclosure) is structurally different
enough that folding both into one component risked regressing Composio's
working, untested UI for no shared benefit; what IS reused is the agent-grant
picker layout, the optimistic-version save-error pattern, and the
acknowledgement-gate structure `AppActionsModal` established. Every one of
Dapta's 77 live tools is hand-classified in a code-owned, reviewed manifest
(`src/lib/mcp-connections/providers/dapta/policy.ts`) against the six-state
vocabulary (`safe_read`/`sensitive_read`/`preview`/`commit`/`direct_effect`/
`restricted`) — Dapta ships zero standard risk annotations, so this can't be
derived from tool names (`preview_create_flow` doesn't mutate,
`commit_create_flow` does). A completeness test asserts the manifest covers
every tool in a committed discovery fixture captured live on 2026-08-13
(`__fixtures__/tool-discovery-2026-08-13.json`, itself pulled by connecting
the real SDK client to `https://mcp.dapta.ai/mcp` with no key — `tools/list`
answers unauthenticated, so this is a genuine live capture, not a guess); an
unreviewed or newly-added tool defaults to `restricted`. 14 capability packs
(`packs.ts`) group those tools into named presets — guidance and non-
sensitive overview reads on by default, every write/sensitive pack off —
`get_flow_webhook_url` (which embeds a per-flow API key in its response) is
hard-restricted and never appears in any pack. `GET /api/mcp/providers/dapta/
tools` always re-discovers live rather than trusting a cache, and `PUT /api/
mcp/providers/dapta/configuration` recomputes the entire policy map and
acknowledgement requirements server-side from that live read — never from
the browser's claims — before calling the same `activate_mcp_connection` RPC
Composio's save uses. Reuses the already-encrypted endpoint/header envelope
from connect/rotate time; there is no per-save provider call the way
Composio mints/updates a session, so PRP 03's SDK-layer allowlist (mounting
only the selected subset of Dapta's fixed 77-tool server) is what actually
narrows what a granted agent can call — PRP 04 is where a real agent turn
exercises that.

**A granted agent can genuinely use Dapta's tools** (`dapta-mcp-integration`
epic PRP 04): every mounted remote tool — Composio's included — now carries
`always_ask` at the SDK layer instead of the originally-shipped
`always_allow`, which corrects a real gap where a remote read's own
confirmation callback was never actually invoked. Reads, previews, and
sensitive reads are auto-allowed by the daemon's host callback with no
visible prompt; `commit` and `direct_effect` tools park on the same
QuestionCard mechanism `AskUserQuestion` already drives, tagged with a
`purpose` field (`tool_approval` vs. `agent_question`) so a future chat-UI
change to one path can never silently weaken the other. A cron turn is
denied outright for both — there is no human to confirm with. Dapta's
`create_voice_agent` (billable, no provider-side preview) gets a normalized
field summary in its confirmation card (agent name, purpose, language only
— never the raw tool input); every `commit` tool's confirmation stays
generic, since Dapta's own preview step already showed the diff in chat.
Each connection also now carries a provider-configured per-tool-call
timeout (Composio 30s, Dapta 60s — research/Flow operations can legitimately
run longer), always capped well below the turn timeout.

**Connections are now safe to leave running unattended** (`dapta-mcp-
integration` epic PRP 05): a metadata-only run log (`mcp_connection_runs` —
never a tool's input, output, preview token, or header), a per-connection
hourly rate limit checked synchronously by the daemon before every remote
call (with a materially tighter sub-limit on Dapta's `create_voice_agent`
specifically, since it's billable and non-idempotent), a daily health check
(Dapta's real workspace-scoped probe, Composio's connected-account status
check) that deactivates a connection only after **three consecutive**
credential failures — never for a timeout/429/5xx, and never by erasing its
agent grants, so a repaired key can be reactivated without reconstructing
who had access — and a daily Dapta tool-definition drift check that fails
closed: a selected tool the live server no longer has, or reclassified
restricted, is silently dropped from what agents can use; a selected tool
whose input schema changed is excluded and the connection is flagged
"review required" until an owner/admin reopens Configure tools and saves
again (that save already re-discovers live, so it's the only place the flag
clears). The Dapta card and its configuration modal surface all of this —
credential-expired, rate-limited, review-required, and health-degraded
warning states, plus current-hour usage/limit and the last health check's
result — and Deck's Usage view adds a remote-call breakdown by connection,
tool, and outcome. The `check_mcp_connections_health` daemon tool that
drives the daily cron is a thin trigger only; every provider-specific probe
and the drift discovery itself run app-side, in the same lib that already
holds each provider's client code.

**"Persist it immediately on open" (PRP 04's own design language) is scoped
to the action defaults, not to activation.** A never-configured connection's
action toggles come back from `GET /api/composio/connections/[slug]`
pre-filled with the curated safe default — computed server-side, not in the
modal component — so the customer needs zero clicks to reach a safe toggle
state. Activation itself (minting the Composio session, writing the agent
grant, flipping `is_active`) always requires one deliberate Save, because it
is a real external side effect and decision 6's "explicit grants only" only
means something if a human can decline it. A GET never mints a session and
never writes anything.

## Dapta as reusable equipment, and the deep-link contract (dapta-mcp-integration PRP 06)

Beyond this page, a working Dapta connection surfaces as **equipment** on
`/autonomia`: which Blueprints benefit from it, and remote-tool evidence
linking on the board — see `docs/AUTONOMY-MAP.md`'s own "Dapta equipment"
section for the full five-state model. This page stays the only place that
connects or configures a connection workspace-wide; the create/hire agent
screens only ever grant/narrow which of an already-configured connection's
tools one agent gets (`agent-mcp-equipment` epic — a provider-neutral
picker shared by `NewAgentForm.tsx` and the hire/review screen, not a
Dapta-only "Equip this agent" button anymore), never mint or change a
connection itself.

The MCP tab honors deep-link query params on top of its existing `mq`
(search) / `mcat` (category, Composio catalog only) pair, read by
`DaptaCard.tsx`:

| Param | Effect |
|---|---|
| `provider=dapta` | Scrolls to and highlights the Dapta card. |
| `configure=dapta` | Opens the configuration modal once, only while the connection is `state: 'connected'` — never for a member session (this page is owner/admin only anyway) and never re-opens itself after being closed. |
| `pack=<id>` (repeatable) | Unions each pack's tools into the modal's load-time selection as a suggestion — never an unsaved mutation; an unknown pack id is silently ignored. Pure merge logic in `src/features/mcp-connections/lib/deep-link-preselection.ts`. |
| `agent=<id>` | Unions a real, active agent id into the modal's grant selection the same way, and highlights that row; a garbage or inactive id is dropped. |
| `return=blueprint:<id>` | After a successful save, navigates to `/autonomia?view=blueprints&blueprint=<id>` instead of just closing — the Blueprint drawer's own "Connect or configure" link sets this. |

No credential material or tool input ever rides in these params — only ids
already safe to display (a pack id, an agent id, a blueprint id).

## What moved from where

| Now in Capabilities | Used to live at |
|---|---|
| Integrations tab (Google Calendar, Push, Local Events) | `/settings?view=integrations` |
| Agents tab | `/settings?view=agents` |
| Automations tab | `/ops?view=cron` |
| Skills tab | `/deck` → Skills (Library group) |

`/settings`, `/ops?view=cron`, and `/cron` all redirect to the right
Capabilities tab rather than 404ing — see `src/lib/permissions.ts` for the
role gates on each redirect source, matched to their destination on purpose
(a role that can pass the source gate should never bounce off the
destination's own guard right after).

## No-goals

- **No agent can use a connected app yet.** Connecting and configuring
  (above) are both real — an owner picks enabled actions and grants specific
  agents — but no agent can actually call a connected app until
  `mcp-app-connections` PRP 05 registers it on the daemon — see that epic's
  README for the full seven-PRP sequence (daemon registration, operational
  hardening, an optional Calendar migration).
- **No editable secrets.** Credentials is status-only. Making it editable
  needs encryption at rest, rotation, and both app and daemon reading from a
  new store instead of `.env` — a security-architecture change, not a
  screen.

## Connected Actions

**Capabilities → Integrations → Connected Actions** is the only place to
configure a provider destination. An owner or admin names an outcome, chooses
a supported send-only recipe, enters the provider URL once, runs a real test,
and reviews who may use the resulting Action. The URL is encrypted in the app,
is never displayed again, and is never sent to chat, Skills, Agents, the Deck,
or the daemon's public catalog.

An **Action** is a bounded named capability such as “Send leadership update,”
not a general webhook editor. It has a fixed reviewed destination and typed
inputs. Grant it directly to selected Agents, or put it in a Skill so only
Agents equipped with that active Skill receive it. An Agent can use an Action;
it cannot create a Connection or ask a person to paste a secret in chat.

Disable stops new use while preserving recovery context. Revoke immediately
clears the encrypted destination and disables the Action. An unused,
never-activated draft can be deleted only when it has no Agent, Skill, cron,
or Autonomy evidence dependency. If the daemon is unreachable, the inventory
reports that honestly and the app still remains the final authorization point.

Connected Actions are not external MCP-server management. The daemon exposes
one strict internal dynamic tool per active Action and never receives its URL,
request template, encrypted fields, or provider response body.
