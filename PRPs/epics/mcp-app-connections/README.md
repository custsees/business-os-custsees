# EPIC: MCP App Connections (`mcp-app-connections`)

> **Status:** Scoped 2026-08-12. Seven PRPs; 01-05 implemented the same day
> (backbone, catalog UI, hosted connect flow, action selection + MCP
> minting, daemon remote MCP — the payoff) — see each PRP's own status
> blockquote for what was verified vs. what still needs a live Composio
> account and a browser. **PRP 06 is superseded (2026-08-13) by
> `dapta-mcp-integration` PRP 05 — do not implement PRP 06, see its own
> status blockquote.** PRP 07 (Calendar migration) remains not started and
> unrelated to that supersession.
> **Origin:** Owner request — "we want to work on the MCP connections, so we
> can connect with other apps," with four reference screenshots of a product
> using **Composio** as the connection bridge: a searchable app catalog with
> category chips, a `+ Connect` button per app, a confirm modal
> ("You will be redirected to authorize access"), the hosted
> **"Secured by Composio"** redirect page, and — after connecting — a modal
> listing that app's individual actions as toggles. The owner's framing was
> explicit: *"make it simpler for the customer so they do not need to do
> much."* That sentence is this epic's acceptance bar, not a nice-to-have.
> **Prerequisites:** none. Every dependency this epic needs already shipped
> (`fleet-self-service-authoring` PRP 06's encryption/grant/activation
> pattern is the model it copies).
> **Out of scope:** anything not explicitly decided below — see "Deliberately
> out of scope."

---

## Goal

Turn `Capabilities → MCP` from an honest placeholder into the surface where a
non-technical owner connects the fleet to real third-party apps — Gmail,
GitHub, Slack, Notion, Google Calendar, and ~1000 more — in three clicks and
zero configuration, then picks which of that app's actions the fleet may use.

The end state, in the customer's words: click **Connect**, authorize in a
hosted page, and the agents can now use the app. No URLs, no tokens, no JSON,
no daemon restart.

## Verified ground truth (read the code, not assumptions)

### `Capabilities → MCP` is a placeholder, and was deliberately deferred

- `src/features/capabilities/components/tabs/McpTab.tsx` is 26 lines: a
  `<ComingSoon>` block plus two lines of copy about the internal `business-os`
  server. It has no fetch, no state, no form. `docs/CAPABILITIES.md`'s own tab
  table reads `| **MCP** | ... | Honest placeholder |`.
- `PRPs/completed/epics/fleet-self-service-authoring/README.md`'s
  "Deliberately out of scope" names this exact work: *"MCP servers for
  external tools (per-skill `mcpServers[]` already exists in the schema today
  but has never been implemented against a real external MCP connection — out
  of scope here, unchanged; PRP 06 is a deliberately smaller, safer
  alternative to this, **not a step toward it**)."* This epic is that deferred
  item, picked up on purpose.

### The daemon registers exactly one MCP server, but the seam is real

- `daemon/src/agent/engine.ts:185` — `mcpServers: { 'business-os':
  createBusinessOsServer(...) }`. One entry, in-process, built **fresh per
  turn** (PRP 29's concurrency fix, commented in place at `:180-184`). That
  per-turn construction is load-bearing and must survive this epic: remote
  entries are plain serializable config objects, so adding them cannot
  reintroduce the shared-stateful-`McpServer` race PRP 29 fixed.
- The installed SDK already supports remote servers.
  `node_modules/@anthropic-ai/claude-agent-sdk/sdk.d.ts:1035` declares
  `McpHttpServerConfig = { type: 'http'; url: string; headers?:
  Record<string,string>; tools?: McpServerToolPolicy[]; timeout?: number;
  alwaysLoad?: boolean }`, and `:1068`'s `McpServerConfig` union accepts it
  anywhere the in-process SDK server goes today. **No SDK upgrade is needed.**
- `McpServerToolPolicy` (`:1123`) is `{ name, permission_policy?:
  'always_allow' | 'always_ask' | 'always_deny', org_max_permission? }` — a
  real per-tool gate at the SDK layer, which PRP 05 uses as defence in depth
  behind the app's own grant model.
- `alwaysLoad` (`:1046`) defaults to **false**, meaning a remote server's
  tools are deferred behind tool search rather than pasted into every prompt.
  For a catalog that can reach hundreds of tools this default is correct and
  must be left alone — PRP 05 says so explicitly.

### `skill.mcpServers[]` exists and is consumed by nothing

`daemon/src/agent/skills.ts:19` declares `mcpServers: z.array(z.string())
.optional()` in `skillManifestSchema`. A repo-wide grep for `mcpServers`
returns exactly three hits: that schema line, `engine.ts:185`'s literal, and a
comment in `tools/delegate.ts:46`. **Nothing reads the skill field.** It has
been dead since it was written. PRP 05 either wires it to this epic's real
connections or deletes it; it does not get to stay dormant a second time.

### Tool naming and per-agent scoping already have a working pattern

- `daemon/src/agent/registry.ts:56-68`'s `computeEffectiveAllowedTools()`
  qualifies bare ids to `mcp__business-os__<tool>` and intersects them with
  the daemon-wide ceiling. Custom Actions extended it at `:65-67` by mapping
  granted action ids onto the same prefix. Remote MCP tools follow the
  identical shape at a different server name: `mcp__<toolkit>__<TOOL>`.
- `agent_fleet_config.custom_action_ids text[]`
  (`supabase/migrations/20260809020000_daemon_custom_actions.sql:83-84`) is
  the precedent for a nullable per-agent grant column added without a
  backfill. This epic adds one more of the same shape.

### The encryption + activation pattern to copy, not reinvent

- `src/lib/custom-actions/crypto.ts` — AES-256-GCM
  `encryptConnectionSecret`/`decryptConnectionSecret` over a base64 32-byte
  key, throwing a single opaque `credential_unavailable` on every failure
  path. Reused as-is for the per-connection MCP URL (which is bearer-grade
  material: whoever holds it can call the customer's Gmail).
- `activate_daemon_custom_action(...)`
  (`20260809020000_daemon_custom_actions.sql:104-167`) — a `security definer`
  function that refuses to activate without a passing test at the current
  definition version, refuses an empty grant list (`no_effective_grant`), and
  **requires an explicit acknowledgment when any granted agent is visible to
  `member`** (`member_exposure_ack_required`). PRP 04 mirrors this for
  connections rather than inventing a second activation model.
- `.env.example:53-55` documents `CUSTOM_ACTIONS_ENCRYPTION_KEY` with an
  explicit "never share between customers" warning, and
  `docs/MULTI-DEPLOYMENT.md`'s "Connected Actions isolation" section makes key
  custody part of installation handoff. `COMPOSIO_API_KEY` joins both.

### The Integrations tab already promises six of these apps, fakely

`IntegrationsTab.tsx:206-213`'s `BACKLOG` array renders dimmed, buttonless
cards for **Gmail, Slack, WhatsApp, Google Drive, Notion, Shopify** — five of
which Composio covers on day one. That file's own header comment states the
rule: *"a card with an action button must do something TODAY."* Once this epic
ships, those cards stop being a promise and are deleted (PRP 02), not left to
sit next to their working equivalents.

### Composio's API moved recently — build against the current one

Checked against Composio's live docs on 2026-08-12, because the training-data
version of this API is wrong in two ways that would silently break:

- **`connectedAccounts.initiate()` is being retired** for Composio-managed
  OAuth — new organizations from 2026-05-08, all remaining from 2026-07-03.
  The replacement is **`connectedAccounts.link()`**, which returns the same
  shape (`{ id, redirectUrl }`), provides the hosted auth page the screenshots
  show, and allows multiple accounts by default. `initiate()` remains correct
  only for *custom* auth configs (your own OAuth app) and non-OAuth schemes
  (API key, bearer, basic). **This epic uses `link()`.**
- **MCP API-key enforcement is on by default** for organizations created since
  2026-03-05 (`require_mcp_api_key`): any request to a generated MCP URL
  without a valid `x-api-key` header is rejected `401`. So the per-user MCP
  URL is *not* self-authenticating — the daemon must send the header too,
  which shapes PRP 05's config (`headers`, not just `url`).
- The MCP surface is two calls: `composio.mcp.create(name, { toolkits:
  [{ authConfigId, toolkit }], allowedTools })` returns a server config, and
  `composio.mcp.generate(userId, mcpConfigId)` returns `{ url }` bound to that
  user's connected account. `allowedTools` is the filter that makes screenshot
  4's toggles real rather than cosmetic.

Sources: [Connected Accounts](https://docs.composio.dev/docs/auth-configuration/connected-accounts),
[Single Toolkit MCP](https://docs.composio.dev/docs/single-toolkit-mcp),
[Composio Connect](https://docs.composio.dev/docs/composio-connect),
[Changelog](https://docs.composio.dev/reference/changelog).

### Correction (2026-08-12, found while starting PRP 01): `composio.mcp.*` is deprecated

The paragraph above — written from published docs before any implementation
started — turns out to describe a **deprecated** path. Installing
`@composio/core@0.16.0` directly and reading its shipped `.d.ts`/`.mdx` (the
package ships its own API reference alongside the source, which is more
current than anything indexed externally) surfaces a hard deprecation notice
on the `MCP` class itself:

> *"Use a session's MCP endpoint instead: `composio.create(userId, { mcp: true
> })` returns a session that exposes `session.mcp.url` / `session.mcp.headers`.
> MCP is now opt-in per session; the standalone `composio.mcp`
> server-management API is kept only for backwards compatibility. **Prefer the
> session MCP endpoint; do not generate new code against `composio.mcp`.**"*

This is exactly the outcome the epic's own closing paragraph anticipated
("verify against a real key... if the response shape differs, stop and
re-scope rather than patching around it") — surfaced one step earlier, at
install time, before any code was written against the wrong surface. The
correction, verified against the installed package's real types
(`src/types/toolRouter.types.ts`, `src/models/Sessions.ts`,
`src/models/Session.ts`, `src/models/Toolkits.ts`,
`src/models/AuthConfigs.ts`):

- **Catalog** is real and unrelated to this deprecation: `composio.toolkits.
  list()` / `.get(slug)` / `.listCategories()` — a proper catalog API, better
  than the generic fetch PRP 01 originally assumed. `composio.tools.*` lists a
  toolkit's individual actions for PRP 01's `/toolkits/[slug]/tools` route
  (exact method name to confirm against the installed version at
  implementation time — `getRawComposioTools({ toolkits: [slug] })` is the
  strongest lead, not yet call-site-verified).
- **Connect is unaffected**: `connectedAccounts.link(userId, authConfigId,
  { callbackUrl })` → `{ id, redirectUrl }` is exactly as documented above and
  is not part of this deprecation. PRP 03's design stands. What *is* new:
  resolving `authConfigId` is itself a real, separate API —
  `composio.authConfigs.list({ toolkit, isComposioManaged: true })`, falling
  back to `composio.authConfigs.create(toolkit, { type:
  AuthConfigTypes.COMPOSIO_MANAGED })` if none exists yet. PRP 01's "resolve
  and store `auth_config_id`" design already anticipated needing exactly this
  — it just named the wrong call.
- **MCP minting is Sessions, not `mcp.create()`/`mcp.generate()`.** The
  current path: `composio.sessions.create(userId, { toolkits: [slug], tools:
  { [slug]: { enable: allowedTools } }, authConfigs: { [slug]: authConfigId },
  connectedAccounts: { [slug]: connectedAccountId }, manageConnections: false,
  mcp: true, sessionPreset: 'DIRECT_TOOLS' })` returns a `Session` whose
  `.mcp.url` / `.mcp.headers` **is** the per-connection MCP endpoint —
  `.headers` already carries whatever auth Composio's hosted session endpoint
  needs, so **the daemon does not construct its own `x-api-key` header and
  does not need `COMPOSIO_API_KEY` in its own environment at all** (a real
  simplification over the original design — only the app talks to Composio,
  more cleanly than before). Editing `allowedTools` later is `session.
  update(partialConfig)` on the **same session id** — no re-mint, which
  simplifies PRP 04's "re-minting" section into an in-place update.
  `manageConnections: false` matters: without it, a session may try to manage
  connections itself, which would fight PRP 03's explicit connect flow.
  `sessionPreset: 'DIRECT_TOOLS'` matters too: it exposes exactly the allowed
  tools directly (matching PRP 05's `alwaysLoad`-off, tool-search-deferred
  design one layer up) rather than routing through Composio's own meta-tool
  search layer, which would reintroduce the "agent discovers and connects
  autonomously" shape decision 9 exists to prohibit.

**Every PRP below reflects this correction already — this note exists so the
"why" isn't lost, and as a concrete example of the epic's own instruction to
stop and re-scope rather than build on an unverified assumption.**

## Fixed decisions

| # | Question | Decision |
|---|---|---|
| 1 | Bridge: Composio, our own OAuth broker, or generic "paste an MCP URL"? | **Composio** (owner, 2026-08-12). It is the only option that delivers the screenshots' experience — a real catalog, hosted OAuth, ~1000 apps — without registering and maintaining a separate OAuth application per provider. Accepted cost, recorded here so nobody re-litigates it silently: a third-party SaaS holds the customer's OAuth tokens, and every installation needs its own `COMPOSIO_API_KEY`. See "The vendor dependency" below for how that is contained. |
| 2 | Does Google Calendar stay on its native OAuth? | **No — Composio takes it over** (owner, 2026-08-12), against this epic's own recommendation to keep it native. This is by far the largest and riskiest item here: it retires `integrations/calendar/agent-event.py`, the `calendar_events` mirror's write path, and 10 API routes. It is therefore isolated in **PRP 06, sequenced last and explicitly separable** — PRPs 01–05 ship a complete, working feature without it, and PRP 06 can be deferred or split into its own epic without stranding anything. Do not start it before 01–05 have landed and a real connection has been proven end-to-end. |
| 3 | Is a connection owned by the installation or by each user? | **Installation-wide** (owner, 2026-08-12). One Composio user id per installation; owner/admin connects once and the whole fleet inherits it. Matches `agent_fleet_config`, crons, and Connected Actions, and — decisively — cron turns have no user, so a per-user model would leave every scheduled job unable to resolve an MCP URL. |
| 4 | Where does the catalog live in the IA? | **The MCP tab**, which is the placeholder this epic replaces and is literally about MCP servers. The Integrations tab keeps channels (Telegram/Push/Email), Connected Actions, and Local Events. The screenshots' own label — "Integrations (MCP)" — is adopted as the tab's display name so the customer never has to know what MCP stands for; the tab **id stays `mcp`** so existing `?tab=mcp` links and `CAPABILITIES_TABS` ordering are untouched. |
| 5 | Which actions are enabled when a customer connects an app? | **A curated safe default set, on; everything else off but one toggle away.** "So they do not need to do much" is the brief. Read-shaped actions (list/get/search/fetch) default on; anything that sends, deletes, or spends defaults **off** and requires the same explicit acknowledgment `activate_daemon_custom_action` already demands for member exposure. A connected Gmail must never be able to send mail because a customer clicked Connect and walked away. |
| 6 | Which agents can use a new connection? | **Explicit grants only, never `tools: null` inheritance.** `agent_fleet_config.composio_connection_ids text[]`, exactly like `custom_action_ids`. An agent with an unrestricted tool scope inherits every *internal* business-os tool by design; it must not silently inherit the customer's real mailbox. |
| 7 | Do we build our own action-catalog cache, or read Composio live? | **Read live, cache short.** The toolkit/tool catalog is Composio's data and changes on their release schedule, not ours — a committed copy would be stale the week it lands (the same failure mode `SHIPPED_SKILLS` had). Cache in-process with a short TTL to keep the grid responsive; never persist the catalog to Supabase. |
| 8 | What happens to the dormant `skill.mcpServers[]` field? | **Resolved, not left dormant a third time.** PRP 05 either wires it to real connection ids or deletes it from `skillManifestSchema`. Shipping this epic while a field literally named `mcpServers` still means nothing would be the exact ambiguity `docs/AGENT-TAXONOMY.md` exists to prevent. |
| 9 | Can a chat agent connect an app on the human's behalf? | **No**, unchanged from `AGENTS.md`'s Connected Actions operator rule. Agents may *use* an active connection within its grant; they may not create, authorize, or activate one. Connecting is an owner/admin browser action, because it involves a real OAuth consent screen a human must read. |
| 10 | Whose OAuth app appears on the provider's consent screen? | **Composio-managed** (owner, 2026-08-12). Zero per-provider setup, whole catalog works day one. Accepted cost, recorded so it is not rediscovered as a surprise: the consent screen and hosted page carry **Composio's** identity, not the installation's brand — a visible seam in a white-label product — and shared OAuth clients are rate-limited by some providers. PRP 01 stores `auth_config_id` per connection rather than deriving it, so a single installation can later override one toolkit with its own credentials without a schema change. |
| 11 | How many apps does the catalog show? | **A curated shortlist (~15–25), not the full catalog.** "So they do not need to do much" is the brief, and a wall of a thousand apps is a worse experience than a good twenty. The shortlist lives in code as an ordered slug array (product copy, not customer data), and the catalog route filters Composio's live response against it — so the *data* still comes from Composio (decision 7 stands), only the *selection* is ours. Adding an app is a one-line PR. |
| 12 | Does an agent confirm before running a mutating action? | **Yes — mutating remote tools confirm in chat** (owner, 2026-08-12), via the `AskUserQuestion` interception the daemon already runs to render a QuestionCard (`engine.ts:198-201`). "The agent sent an email I never saw" is the worst outcome this feature can produce, and the toggles alone do not prevent it. **Consequence that had to be decided, not discovered:** a cron turn has no human to ask, so **cron turns may not call mutating remote actions at all** — fail closed. A per-cron opt-in is explicitly out of scope; see "Deliberately out of scope." |
| 13 | Is the curated shortlist the same for every installation? | **No — mode-aware** (owner, 2026-08-12), following `agent_fleet_config.mode` and the autonomy catalog's business/family split. Each toolkit carries an optional mode; **absent means every mode**, the exact carry-over rule the family-mode epic established so an existing installation is never silently narrowed. A family installation seeing Shopify and HubSpot is noise that makes the whole grid feel unconsidered. |
| 14 | How does Connect work in the Tauri desktop build, which has no browser session? | **Open the system browser** (owner, 2026-08-12). Desktop hands the hosted-auth URL to the OS browser, the human authorizes there, and the connection lands in Supabase; desktop then polls and picks it up. Desktop **uses** connections normally — it just does not create them in-process. Consistent with `AGENTS.md`'s standing desktop rule that owner data always flows through server-side API routes, and it avoids deep-link registration on a packaging path `AGENTS.md` already flags as untested on a clean machine. |
| 15 | How does the fleet notice a revoked or expired token? | **A daily health cron plus a push notification** (owner, 2026-08-12) — PRP 06. The cron and `POST /api/notifications/send` both already exist, so this is wiring, not new infrastructure. It converts the worst failure mode this feature has (an automation that quietly stopped working weeks ago) into a message the owner actually receives. Transient failures must not deactivate anything; only consecutive auth failures flip state. |
| 16 | Cost controls for Composio's per-call billing? | **A hard per-connection rate limit** (owner, 2026-08-12), reusing `src/lib/rate-limit.ts` — chosen over this epic's own visibility-first recommendation. The accepted risk is a legitimate bulk task hitting the ceiling, so PRP 06 carries a matching requirement: **the refusal must name the connection, the limit, and the reset time**, because a hard limit that surfaces as "an error occurred" is worse than no limit — the customer cannot distinguish it from a broken integration. Run-log visibility ships alongside it regardless. |

### The vendor dependency (decision 1's accepted cost, contained)

This repo is a white-label framework meant to be self-hosted per installation
(`docs/MULTI-DEPLOYMENT.md`, `docs/SELF-HOSTING-LAPTOP.md`). Routing customer
OAuth through a SaaS is a genuine departure from that, taken deliberately.
Three containment rules, enforced by the PRPs rather than by good intentions:

1. **Absent key ⇒ absent feature.** With no `COMPOSIO_API_KEY`, the MCP tab
   renders the same honest empty state it does today. It never renders a
   catalog of apps the installation cannot actually connect.
2. **No Composio type reaches the browser or the daemon config cache.** The
   app is the only thing that talks to Composio, the same boundary Connected
   Actions draws around its endpoints. Swapping bridges later is then an
   `src/lib/composio/` rewrite, not a product rewrite.
3. **Per-installation key, never shared.** Same custody rules as
   `CUSTOM_ACTIONS_ENCRYPTION_KEY`, documented in the same two places.

## Scope

| Area | What changes | PRP |
|---|---|---|
| Schema + server client | `composio_connections` + singleton installation-user row, `src/lib/composio/` server-only client, `GET /api/composio/toolkits` catalog proxy, `COMPOSIO_API_KEY` in Credentials | [01](01-composio-backbone.md) |
| Catalog UI | `McpTab` becomes the searchable app grid with category chips and per-app state; `IntegrationsTab`'s fake `BACKLOG` deleted | [02](02-app-catalog-ui.md) |
| Connect flow | Confirm modal → `connectedAccounts.link()` → hosted auth redirect → callback → status polling → connected | [03](03-hosted-connect-flow.md) |
| Actions + MCP minting | Post-connect action modal with curated defaults, `sessions.create({tools, mcp: true})` + `session.update()`, encrypted URL+headers storage, activation guard | [04](04-action-selection-and-mcp-minting.md) |
| Daemon | Remote `McpHttpServerConfig` entries per turn, `composio_connection_ids` grants, tool qualification, in-chat confirmation for mutating calls, Deck reflection, `skill.mcpServers[]` resolved | [05](05-daemon-remote-mcp.md) |
| Operational hardening | Run log, hard per-connection rate limit, daily health cron + notification, warning states | [06](06-operational-hardening.md) |
| Calendar migration | Google Calendar moves onto Composio; native OAuth, mirror write path, and `agent-event.py` retired | [07](07-calendar-migration.md) |

## Sequencing

**01 → 02 → 03 → 04 → 05 → 06, strictly in order** (each consumes the previous
one's contract), **then 07 last and only if still wanted.**

1. **[01](01-composio-backbone.md)** — the data model, the server-side client,
   and the catalog read path. Nothing else can start without it.
2. **[02](02-app-catalog-ui.md)** — the grid. Renders real toolkit data from
   01 with every app in a `not_connected` state; no Connect button works yet,
   and per this repo's own rule the button is therefore not rendered yet.
3. **[03](03-hosted-connect-flow.md)** — makes Connect real. After this, an
   app can reach `connected`, but grants the fleet nothing.
4. **[04](04-action-selection-and-mcp-minting.md)** — the action toggles and
   the per-connection MCP URL. After this, a connection is fully configured
   and stored, still unused by any agent.
5. **[05](05-daemon-remote-mcp.md)** — the payoff: agents actually call the
   app. This is the first PRP where the feature does something in a chat turn.
6. **[06](06-operational-hardening.md)** — the run log, the rate limit, and
   the health cron. Deliberately after 05, not before: all three need real
   calls to log, limit, and monitor. **This is where the feature becomes safe
   to leave running unattended**, so it is part of shipping, not a follow-up.
7. **[07](07-calendar-migration.md)** — decision 2's migration. Separable by
   construction. Land 01–06, prove one real connection, *then* decide.

## Implementation workflow (every PRP in this epic, no exceptions)

Identical to `fleet-self-service-authoring`'s, which is how every recent epic
here has actually shipped: one branch per PRP, off `main`, PR'd back to `main`
in this repo (`origin` = `pedrod2g/business-os-pedrod2g`).

| PRP | Branch |
|---|---|
| 01 | `feat/composio-backbone` |
| 02 | `feat/mcp-app-catalog-ui` |
| 03 | `feat/composio-connect-flow` |
| 04 | `feat/composio-action-selection` |
| 05 | `feat/daemon-remote-mcp` |
| 06 | `feat/composio-operational-hardening` |
| 07 | `feat/calendar-composio-migration` |

1. **Commit by phase, not one commit at the end** — each PRP's "Files to
   create / modify" table is ordered by layer (migration → server lib → API
   → UI → docs/i18n). One commit per independently-typecheck-clean layer.
2. **Run the automated checks after every phase commit**, not just at the end:
   `npm run typecheck` (app + daemon), `npm test` / `npm test -w daemon` when
   the phase touches tested code, `npm run i18n:lint` once any copy lands,
   `npm run build` before the final commit at minimum.
3. **One PRP, one PR.** Do not stack PRP N+1 on PRP N's open branch.
4. **Update the PRP's own status blockquote in the same PR**, not a follow-up.

## Deliberately out of scope

- **Any agent-callable mutation that creates or authorizes a connection**
  (decision 9). No `connect_app` MCP tool ships.
- **Per-user connections** (decision 3) — revisit only if a real installation
  gets members who need separate mailboxes.
- **Composio's own hosted `connect.composio.dev/mcp` meta-tool server.** It
  exists and would collapse most of this epic into one URL, but it hands the
  agent seven meta-tools that discover and connect apps autonomously — which
  is precisely decision 9's prohibition. We use the per-toolkit MCP servers
  instead, where the app decides what exists.
- **Retiring Connected Actions.** They solve a different problem (a fixed,
  private, customer-specific endpoint Composio has never heard of) and stay
  exactly as they are.
- **Telegram/Push/Email channels** moving into this catalog — they are
  delivery channels, not tool sources, and stay on the Integrations tab.
- **Migrating Todoist** onto Composio. Its sync is a standalone Python script
  with its own token (`docs/TODOIST.md`); untouched here.
- **A self-hosted or alternative bridge** behind an abstraction layer. Decision
  1's containment rules keep a future swap cheap; building the abstraction
  before a second provider exists would be speculative.
- **A per-cron opt-in for mutating remote actions** (decision 12). Crons fail
  closed in this epic. A cron that emails a client is a legitimate future want,
  but it needs its own consent model — an owner pre-authorising a specific
  action for a specific job — and inventing that under time pressure is how
  unattended send-mail loops happen. File it when someone actually needs it.
- **Per-installation custom OAuth apps** (decision 10). The column is shaped to
  allow it; no UI, no docs, no verification flow ships here.

## Verification & acceptance criteria (whole epic)

- [ ] `npm run typecheck` (app + daemon), `npm test`, `npm test -w daemon`,
      `npm run i18n:lint`, `npm run build` all pass after every PRP
- [ ] With `COMPOSIO_API_KEY` unset, `Capabilities → MCP` renders an honest
      empty state and every Composio route returns a clean error — no crash,
      no half-rendered grid, no fake catalog
- [ ] An owner connects an app from the catalog in **three clicks** (Connect →
      Authorize → done) and is returned to the tab with that app showing
      `Connected`, without ever seeing a URL, token, or JSON blob
- [ ] Immediately after connecting, the app's curated read actions are enabled
      and every send/delete/spend action is off, with no extra step required
      from the customer to reach a working state (decision 5)
- [ ] A granted agent calls a real action of a connected app in a live chat
      turn, with **no daemon restart** — within one `AGENTS_CONFIG_REFRESH_MS`
      cycle or immediately after `POST /agents/reload`
- [ ] An agent **without** an explicit grant cannot call it, including an agent
      whose tool scope is unrestricted (`tools: null`) — decision 6
- [ ] A mutating action triggers a QuestionCard in chat before it runs, and
      declining it means nothing happened — decision 12
- [ ] A **cron** turn attempting a mutating remote action is refused with a
      clear reason, not silently executed and not silently dropped
- [ ] The catalog renders the curated shortlist, and an app absent from it
      cannot be connected by guessing its slug at the API — decision 11
- [ ] A `family`-mode installation and a `business`-mode one show different
      shortlists, and a connection made in one mode survives a mode flip —
      decision 13
- [ ] Connect from the **desktop build** opens the system browser and the
      connection is picked up on return, with no in-app webview OAuth —
      decision 14
- [ ] A revoked token produces a push notification and a warning card within a
      day; a single transient failure produces neither — decision 15
- [ ] Exceeding the per-connection rate limit refuses the call with a message
      naming the connection, the limit, and the reset time — decision 16, and
      specifically **not** a generic error
- [ ] Every remote tool call appears in the run log as metadata only — no
      arguments, no response bodies
- [ ] The generated MCP URL never appears in chat, transcripts, the daemon's
      config cache, Deck, logs, error bodies, or any browser-readable response
- [ ] Concurrent turns (two crons on the same trigger minute) both resolve
      their remote servers correctly — PRP 29's per-turn construction survives
- [ ] `grep -rn "BACKLOG" src/features/capabilities/` returns nothing
- [ ] `grep -rn "mcpServers" daemon/src/` shows the field either genuinely
      consumed or gone (decision 8)
- [ ] `docs/CAPABILITIES.md`'s tab table no longer calls MCP a placeholder;
      `docs/MULTI-DEPLOYMENT.md` and `.env.example` document
      `COMPOSIO_API_KEY` custody alongside `CUSTOM_ACTIONS_ENCRYPTION_KEY`
- [ ] `AGENTS.md`'s operator table gains a row for connections, and its
      Connected Actions operator rule is extended to cover them (decision 9)

## What this epic cannot verify from this environment

The standing gaps every epic in this repo has flagged, plus one new one:

- **No reachable Supabase project** for a live migration round-trip.
- **No browser** for the click-through (both themes, both locales, mobile
  width, a genuine `member` session seeing no Connect button).
- **No live model turn guaranteed** — PRP 05's acceptance falls back to
  calling the resolution logic directly and asserting the config it builds.
- **New: no Composio account or API key is present in this environment.**
  Every Composio call in PRPs 01–04 is written against the published API and
  must be verified against a real key by whoever implements it. Treat the
  first live `link()` round-trip as the epic's true smoke test — if the
  hosted-auth redirect or the `x-api-key` requirement behaves differently
  from what "Verified ground truth" records above, **stop and re-scope rather
  than patching around it.**
