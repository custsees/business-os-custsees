# PRP 06: Connection → Action Builder — Safe Webhook Actions

> **Epic:** Fleet Self-Service Authoring (`fleet-self-service-authoring`)
> **Current implementation status (2026-08-10):** Completed and merged in PR
> #86. Automated checks and live database/reload verification passed. The
> remaining provider-backed, browser/accessibility, member/delegation, and
> cohort acceptance paths are explicitly unverified or deferred in the
> implementation verification record; this must not be read as evidence that
> those paths passed.
> **Status:** ✅ **Approved, product scope revised (2026-08-09).** This
> supersedes the 2026-08-08 “technical custom-tool form” design. The safe
> webhook primitive remains, but the user experience and execution boundary
> are now aligned with the rest of Business OS: a non-technical owner connects
> an outcome, reviews an inactive draft, tests it, and explicitly activates it.
> “Tool” remains an internal MCP/runtime term. The UI says **Connection** and
> **Action**. No chat-callable `create_custom_tool` is built.
> **Dependencies:** PRPs 01–05 of this epic are completed. This PRP relies on
> their DB-backed skills, chat-native `create_skill`/`create_cron`, dynamic
> daemon reload, categorized pickers, and real “Build this job” handoff.
> **Branch:** `feat/custom-tool-webhooks`, cut from `main` after PRP 05 is
> merged. Commit by the phases in “Implementation sequence”; do not mix this
> work into the PRP 05 branch.

---

## Executive decision

Do **not** ask a customer to create an HTTP/MCP tool.

The customer-facing flow is:

```text
Describe the outcome
  → choose a provider recipe
  → connect a write-only webhook URL
  → choose who may use it
  → test with minimal reviewed sample data
  → review a plain-language permission summary
  → activate
```

The runtime result is still one real, individually named MCP tool per active
Action. The user never needs to understand an MCP id, HTTP method, JSON body,
Zod schema, placeholder syntax, tool allowlist, or cron expression.

This is not only a form redesign. The concept must be reflected across the
product:

- **Capabilities → Integrations** owns Connection/Action creation and CRUD.
- **Agents and Skills** can explicitly equip active Actions with friendly
  labels, separate from built-in tools.
- **Chat** can identify a missing connection and hand the owner to the setup
  flow, but cannot receive the secret or activate the Action.
- **Build this job** can carry job/agent/schedule context into the setup flow
  and resume the automation after activation.
- **Autonomy** can select an Action as real `tool` evidence instead of asking
  the user to type an opaque reference manually.
- **Guide** teaches Connection and Action as first-class concepts and adds a
  real, non-mutating setup journey.
- **Deck** observes Action availability and usage; it never becomes another
  editor, and its Recall/synthesis path receives no connected Action tools.
- **Credentials** continues its “status, never value” rule and reports whether
  the app-side encryption key is configured.

## The user problem this PRP solves

The original question was whether a non-technical owner can create a new tool
the same way they can create an agent, skill, or cron. The technically honest
answer remains: **not literally**.

An existing daemon tool is executable TypeScript: a name, a schema, and a
handler. A skill only combines instructions with already-vetted tools, and a
cron only schedules an existing agent and prompt. A genuinely new tool adds a
new side effect. Allowing a user or model to supply executable handler code is
arbitrary code execution and is rejected outright.

A declarative outbound webhook is the bounded exception: the product owns one
generic executor, while the installation supplies data describing a fixed
public endpoint and a constrained request. That primitive is useful, but the
original PRP exposed the primitive directly as a technical CRUD form. That
would make the customer manually assemble the same relationships the product
already knows how to assemble.

The revised outcome is therefore:

> The human connects an external outcome. Business OS creates the internal
> Action, grants it to the chosen Agent or Skill, optionally schedules it, and
> links it as evidence. The screen explains what will happen; the agent remains
> the operator.

## Vocabulary and ownership

| Layer | User-facing meaning | Internal representation | Owner |
|---|---|---|---|
| Connection | Where Business OS is allowed to send data | Encrypted fixed webhook endpoint | App/Supabase |
| Action | One permitted operation through that connection | Dynamic MCP tool definition | App config + daemon wrapper |
| Skill | How an agent should use tools/actions | `daemon_skills` prompt + grants | App/Supabase |
| Agent | Who may perform the action | `agent_fleet_config` + explicit action grants | App/Supabase |
| Automation | When the agent performs it | Daemon cron | Daemon disk/scheduler |
| Job evidence | What proves a process is actually automated | `linked_kind = 'tool'`, ref = Action id | App/Supabase |

Rules:

1. **“Tool” is not the primary UI noun.** It may appear in Advanced details
   and developer documentation because the Action becomes an MCP tool at
   runtime.
2. **Connection and Action are one-to-one in v1.** One incoming-webhook URL
   creates one permitted Action. The wording intentionally leaves room for a
   future OAuth connection with several actions, but this PRP does not build
   that abstraction yet.
3. **The database table uses `daemon_custom_actions`.** It describes the
   user-authored capability, while the daemon exposes it as a tool. This avoids
   making the UI vocabulary and data vocabulary disagree unnecessarily.
4. **Autonomy keeps `linked_kind = 'tool'`.** “Action” is display vocabulary;
   the evidence taxonomy does not gain another semantically duplicate enum.

## Ground truth found in the current app

The implementation must account for these existing behaviors rather than
designing against the pitch:

### Capabilities already has the correct home

`/capabilities` has six stable tabs. Its contract is “configure what the fleet
can do,” while `/deck` observes what happened. External systems already live
under **Integrations**, and `McpTab.tsx` is explicitly about future external
MCP servers. Therefore:

- No seventh “Actions” or “Custom Tools” tab is added.
- The new surface is a real **Connected Actions** section inside
  `IntegrationsTab.tsx`.
- `McpTab.tsx` gets only clarifying copy: connected webhook Actions are not
  external MCP servers.
- Slack’s existing backlog card remains a backlog for a full read/write Slack
  workspace integration. A working “Send to Slack via incoming webhook” recipe
  is presented separately and must never claim it can read channels, users, or
  message history.
- `IntegrationsTab.tsx`'s existing backlog descriptions are literal Spanish
  strings. Because this PRP must change the Slack distinction and search text
  anyway, move the whole touched backlog catalog to `es.json`/`en.json` rather
  than adding another exception or leaving English with Spanish search copy.

### Secrets are status-only today

`CredentialsTab.tsx` has no path that can render a credential value. Google
Calendar is the closest precedent: OAuth tokens are service-role-only and the
browser sees connection status/email, never tokens. A webhook URL containing a
long token is still a credential. Calling it “URL-embedded auth” does **not**
remove the secret-storage problem.

This PRP establishes a stricter standard for newly typed secrets:

- encrypt the endpoint in the app before storing it;
- never return it after creation;
- expose only configured/provider/host/status metadata;
- allow Replace and Revoke, never Reveal;
- never send it to the daemon, chat, Deck, logs, caches, errors, URLs, or
  activity events.

This does not retroactively migrate Google OAuth tokens; that is separate
security work.

### Dynamic tools do not fit the current static allowlist automatically

Today `BUSINESS_OS_TOOL_IDS`, `TOOL_CATEGORIES`, `DAEMON_ALLOWLIST_IDS`,
`qualifyToolId()`, the agent registry, skill validation, and the Agent/Skill
pickers all assume the tool catalog is static. Merely adding a dynamic MCP tool
to `engine.ts` would produce several broken states:

- restricted agents could never receive it;
- skill creation could reject it as unknown;
- the categorized picker could omit it;
- `tools: null` agents would silently receive every future custom Action;
- Deck and Autonomy could not distinguish a real custom Action from a manually
  typed tool reference.

The revised design adds an explicit `custom_action_ids` grant axis to
`agent_fleet_config`. `tools: null` retains its exact existing meaning for the
static built-in ceiling; it does **not** grant every custom Action. An Action is
available to an agent only when:

- its id appears in that agent’s `custom_action_ids`, or
- an equipped Skill explicitly grants that Action id.

This preserves backward compatibility and makes the review screen’s “Who can
use this?” promise enforceable.

### The daemon normally delegates effects to the app

Built-in business-os tools are thin wrappers around authenticated app routes;
the app owns validation and writes. The original PRP proposed sending the
secret URL to the daemon and letting the daemon fetch it. That would require a
secret-bearing config response and a plaintext disk cache.

The revised boundary follows the existing architecture:

```text
Model calls dynamic MCP Action
  → daemon validates the public input shape
  → daemon POSTs { actionId, args, agentId, invocationId } to the app
  → app loads and decrypts the fixed endpoint with service-role access
  → app revalidates args, renders a structured request, performs safe fetch
  → app stores metadata-only run status
  → app returns a bounded, untrusted-text result to the daemon/model
```

The daemon receives public Action definitions only. It never receives or
caches endpoint URLs.

### Existing handoffs should be reused

- `useAskAgent()` pre-fills a fresh chat and never auto-sends.
- “Build this job” already sends a rich, editable brief to chat.
- Tours may spotlight a real write button, but never perform the write.
- Blueprint hiring creates an inactive draft, shows a full review screen, and
  activates only after a human choice.

The Action experience adopts those patterns instead of inventing a second chat
protocol or allowing conversational secret entry.

## Locked product decisions (confirmed 2026-08-09)

| # | Question | Decision |
|---|---|---|
| 1 | What does the customer create? | A **Connection** that exposes one **Action**. “Tool” is internal/Advanced vocabulary. |
| 2 | Where is it managed? | **Capabilities → Integrations**, not a new tab, Skills, or MCP. |
| 3 | What providers launch first? | Slack send-message, Discord send-message, Zapier trigger, Make trigger, n8n trigger, and Advanced Generic Webhook. |
| 4 | Who can mutate it? | Owner/admin only. Members cannot list secret-management metadata or see create/edit/test/activate controls. |
| 5 | Can chat create or activate it? | **No.** Chat may recommend a provider and link to a prefilled setup flow containing non-secret intent only. The secret and activation stay in owner/admin UI. |
| 6 | How is the secret stored? | AES-256-GCM encrypted by an app-only `CUSTOM_ACTIONS_ENCRYPTION_KEY`; write-only in UI/API, never returned. |
| 7 | Where does outbound execution happen? | In the **app**, behind a gateway-token route. The daemon tool is a thin wrapper and receives public config only. |
| 8 | How are permissions enforced? | Explicit `custom_action_ids` per agent plus Action grants inherited from equipped Skills. `tools: null` never implies all custom Actions. |
| 9 | What is the lifecycle? | Inactive draft → successful current-version test → human review → explicit activation. Endpoint/request edits invalidate the test and disable until retested. |
| 10 | Does activation assemble other artifacts? | Direct Integrations setup creates/grants the Action. A job/chat-originated setup may additionally create/equip a Skill, prepare a disabled Cron, and link Action evidence after one review. |
| 11 | What proves the job is live? | The activated Action is linked as `linked_kind: 'tool'`; generated Skill/Cron remain visible supporting artifacts. |
| 12 | Are real external MCP servers included? | No. They remain a separate protocol/credential/scoping project, and MCP copy must distinguish them. |
| 13 | Are arbitrary headers/bearer tokens included? | No. v1 supports fixed URL-embedded-auth endpoints only. Header auth waits for a broader credential-vault design. |
| 14 | Is abuse protection deferred? | No longer entirely. v1 includes timeout, bounded streaming response, per-Action call cap, safe redirects, and metadata-only run records. User-configurable rate policies remain future work. |
| 15 | How is the initiating actor authorized at effect time? | App chat carries a trusted authenticated user id and reloads current role/Agent access. Telegram carries a distinct channel actor only after its existing daemon allowlist check; no Supabase mapping is invented. Delegation preserves the origin actor. Cron uses an explicit system actor. |
| 16 | Can a stale public daemon cache execute? | It may keep an Action discoverable, but it grants no authority. The app validates the current definition and actor on every invocation and fails closed when current state is unavailable or incompatible. |
| 17 | Can Deck Recall/synthesis use an Action? | No. Ephemeral synthesis always receives an empty connected-Action catalog, even when its selected Agent has grants. |
| 18 | Who owns generated schedule state? | `daemon/crons.json` remains the constitution-authorized authority for executable cron configuration; Supabase stores only Action provenance and reports synchronization failures honestly. |

## Reference user journey: Operator sends a weekly Slack summary

The owner says to Operator/Aria:

> Every Friday at 4 PM, send our open priority tasks to the leadership Slack
> channel.

Operator already has task queries, skill creation, cron creation, and autonomy
linking. It does not yet have a Slack Action. It replies with an internal link
to the setup surface and explains the missing permission. It must **not** ask
the user to paste the URL into chat.

The setup flow opens with safe context:

- provider suggestion: Slack incoming webhook;
- outcome: send a weekly priority-task summary;
- suggested agent: Operator;
- schedule: Friday at 4:00 PM in `CRON_TZ`;
- origin job id, when launched from Autonomy.

The human then:

1. Selects **Slack — Send a message**.
2. Follows short instructions to create an incoming webhook in Slack.
3. Pastes the URL into a write-only field.
4. Reviews the generated input “Message.”
5. Selects Operator as the allowed agent.
6. Sends a minimal test such as “Business OS connection test,” after the UI
   states that this is a **real request** and may trigger the connected
   Zap/scenario/workflow downstream.
7. Reviews this exact capability summary:

   > Operator may send one formatted message to the configured Slack webhook.
   > It cannot read Slack channels, users, or history. It will run Fridays at
   > 4:00 PM in America/Chicago.

8. Activates.

Behind the screen, Business OS:

- creates `send_leadership_slack_message` as an inactive custom Action;
- stores the encrypted webhook URL;
- creates/equips a workflow Skill when the flow came from a job/chat intent;
- grants the Action explicitly to Operator (directly or through that Skill);
- creates the cron disabled first, then enables it after DB activation;
- links the Action id to the originating autonomy job as `tool` evidence;
- reloads the daemon;
- offers **Continue with Operator**, using `useAskAgent()` with an editable
  completion draft.

No technical id, JSON, method, placeholder, or cron expression appears in the
default journey.

## Data model

Use one append-only migration. Names below are normative unless implementation
discovers a concrete Postgres conflict.

```sql
create table if not exists public.daemon_custom_actions (
  id                       text primary key
    check (id ~ '^[a-z0-9_]+$'),
  name                     text not null,
  description              text not null,
  provider                 text not null,
  method                   text not null default 'POST'
    check (method in ('GET', 'POST', 'PUT', 'PATCH')),

  -- Secret: the complete fixed endpoint URL. Never selected by browser or
  -- daemon config routes. AES-256-GCM fields are base64 text for portability.
  endpoint_ciphertext      text,
  endpoint_iv              text,
  endpoint_tag             text,
  secret_key_version       smallint not null default 1,
  endpoint_host            text, -- safe display metadata only; no path/query
  connection_revoked_at    timestamptz,

  -- Structured templates. Tokens may occur in JSON string VALUES and query
  -- values only, never JSON keys, scheme, hostname, or raw serialized JSON.
  request_template         jsonb,
  query_template           jsonb not null default '{}'::jsonb,
  input_params             jsonb not null default '[]'::jsonb,

  is_active                boolean not null default false,
  activated_at             timestamptz,
  definition_version       integer not null default 1,
  last_tested_version      integer,
  last_tested_at           timestamptz,
  last_test_ok             boolean,
  last_test_message        text, -- sanitized; never response body/URL
  last_used_at             timestamptz,
  last_use_ok              boolean,

  -- Provenance/continuation, not duplicate permission truth.
  origin_job_id            text,
  generated_skill_id       text,
  generated_cron_id        text,
  created_by               uuid references public.profiles(id) on delete set null,
  created_at               timestamptz not null default now(),
  updated_at               timestamptz not null default now()
);

create table if not exists public.daemon_custom_action_runs (
  id                uuid primary key default gen_random_uuid(),
  invocation_id     text not null unique,
  action_id          text not null references public.daemon_custom_actions(id)
    on delete cascade,
  source             text not null check (source in ('test', 'agent', 'cron')),
  agent_id            text,
  actor_kind          text not null
    check (actor_kind in ('user', 'channel', 'system', 'setup_test')),
  actor_user_id       uuid,
  actor_channel       text,
  status              text not null default 'pending'
    check (status in ('pending', 'ok', 'error')),
  ok                  boolean,
  http_status         integer,
  duration_ms         integer, -- null only while status = 'pending'
  error_code          text, -- fixed internal code, never raw provider text
  created_at          timestamptz not null default now()
);

alter table public.agent_fleet_config
  add column if not exists custom_action_ids text[];
```

Additional migration requirements:

- Apply the existing `set_updated_at` trigger to `daemon_custom_actions`.
- Enable RLS on both new tables and create **no browser policies**. Reads and
  writes go through service-role API routes only.
- Add indexes on `daemon_custom_action_runs(action_id, created_at desc)` and
  `daemon_custom_actions(is_active)`.
- Add guarded checks for valid source/actor combinations and require
  `actor_channel='telegram'` only for channel actors; raw Telegram ids and
  submitted role values have no run-record column.
- `custom_action_ids NULL` and `[]` both mean “no direct custom Actions.” This
  is deliberately different from `tools NULL`, whose old built-in-unrestricted
  meaning remains untouched.
- No backfill grants. Existing agents receive no new external side effect by
  migration.
- The endpoint fields may be null only for a revoked/draft connection. An
  activation route must enforce that all are present; a DB check alone cannot
  express the full lifecycle cleanly.
- `source='agent'` requires either `actor_kind='user'` plus `actor_user_id`, or
  `actor_kind='channel'` plus `actor_channel='telegram'`; `source='cron'`
  requires `actor_kind='system'`; setup tests use `actor_kind='setup_test'`.
  Submitted role strings and raw Telegram identifiers are never stored or
  trusted.

### Definition version and test validity

Every execution-affecting edit increments `definition_version` and, if the
Action was active, sets `is_active = false`:

- endpoint replacement or revocation;
- provider or method;
- request/query template;
- input parameter name/type/required flag.

Name/description display-only edits do not invalidate the test. A successful
test records `last_tested_version = definition_version`. Activation requires:

- encrypted endpoint configured;
- at least one explicit direct or Skill-derived agent grant selected in the
  activation plan;
- `last_test_ok = true`;
- `last_tested_version = definition_version`.

## Secret handling

### App-only encryption

Add `CUSTOM_ACTIONS_ENCRYPTION_KEY` to `.env.example`, Credentials status,
deployment docs, and multi-installation backup instructions. It is a stable
32-byte base64 key consumed only by the Next.js server.

Implement `src/lib/custom-actions/crypto.ts` with Node `crypto` AES-256-GCM:

- random 12-byte IV per encryption;
- authentication tag stored separately;
- strict key decoding/length validation;
- versioned ciphertext envelope fields;
- decryption errors become a sanitized `credential_unavailable` response;
- no logging of plaintext, ciphertext, IV, tag, request input, or decrypted
  URL.

Changing or losing the key makes existing connections undecryptable. Docs must
say this explicitly; it belongs in installation backup/restore alongside the
database and gateway token. Automated key rotation is future work, but
`secret_key_version` prevents the schema from blocking it later.

### Write-only API contract

Settings GET/list/detail responses may return:

```ts
{
  id, name, description, provider, method,
  endpointConfigured: boolean,
  endpointHost: string | null,
  isActive, activatedAt,
  definitionVersion,
  lastTestedAt, lastTestOk,
  lastUsedAt, lastUseOk,
  inputParams,
  requestTemplatePreview, // safe field names/tokens only, no URL or secret
  directAgentIds,
  usedBySkills,
  originJobId, generatedSkillId, generatedCronId,
}
```

They must never return endpoint ciphertext or plaintext. PATCH accepts a
`replaceEndpointUrl` write-only field; it never echoes it. Revoke clears the
encrypted fields, disables the Action, increments the definition version, and
sets `connection_revoked_at`.

The endpoint URL must never be placed in:

- query parameters or `sessionStorage` handoffs;
- chat messages or QuestionCards;
- Supabase conversation metadata;
- daemon config responses/caches;
- Deck inventory/transcripts;
- lifecycle/activity events;
- toast/error copy;
- server or client logs.

### Inbound chat guard

The product must not ask for a secret in chat, and it should protect a user who
tries anyway. Add shared known-provider detection for Slack/Discord/Zapier/
Make webhook URL shapes:

- the web composer blocks sending a recognized secret-bearing webhook URL and
  offers **Open Connections** instead;
- the app chat proxy and daemon Telegram/channel entry points repeat the check
  before persistence as defense in depth;
- recognized values are replaced with `[WEBHOOK URL REDACTED]` before any
  diagnostic logging or persisted event;
- the agent receives only an instruction that a connection secret was withheld
  and should direct the owner to Capabilities → Integrations.

Generic secret URLs cannot be identified perfectly without blocking ordinary
links, so the UI and system guidance must still state “Never paste a webhook
URL in chat.” Acceptance claims protection for product flows and recognized
providers, not impossible detection of every arbitrary high-entropy URL.

### Public metadata guard

The protected Connection input is the only field that accepts a recognized
provider-secret address. Shared server validation rejects such a value before
persistence when it appears in an Action name/description/purpose, input
label/description/sample, setup handoff, Skill metadata, or schedule
description. The response names only the affected field, returns
`recognized_connection_secret`, never echoes the value, and links the owner to
protected Connection entry. Client validation may improve the experience but
is never the security boundary. Ordinary URLs remain usable, and the generic
detection limitation above remains explicit.

## Request model and recipes

Create a pure recipe catalog in
`src/features/custom-actions/lib/recipes.ts`. Structural definitions live in
TypeScript; every human string is an i18n key.

Initial recipes:

| Recipe | Fixed behavior | Explicit limitation |
|---|---|---|
| Slack incoming webhook | `POST`, JSON `{ "text": "{{message}}" }` | Send-only to the webhook’s configured destination; cannot read Slack |
| Discord webhook | `POST`, JSON `{ "content": "{{message}}" }` | Send-only; cannot read the server/channel |
| Zapier catch hook | `POST`, JSON object with mapped fields | Triggers one Zap; downstream permissions live in Zapier |
| Make custom webhook | `POST`, JSON object with mapped fields | Triggers one scenario; downstream permissions live in Make |
| n8n webhook | `POST`, JSON object with mapped fields | Public endpoints only; private/self-hosted LAN endpoints are blocked |
| Generic webhook | GET/POST/PUT/PATCH; structured query/body editor | Advanced; fixed public HTTPS endpoint, no arbitrary headers |

Provider recipes validate expected public host patterns where stable. Generic
webhooks use the full hardened outbound validator.

### Parameter model

`input_params` remains a flat list:

```ts
type ActionInputParam = {
  name: string              // ^[a-z][a-z0-9_]{0,39}$
  label: string             // human label, localized at authoring time
  type: 'string' | 'number' | 'boolean'
  description: string       // what the model reads
  required: boolean
  sample?: string | number | boolean
}
```

Constraints:

- maximum 20 parameters;
- unique names;
- descriptions required and capped;
- every token in request/query templates must name a declared parameter;
- required parameters need a sample before testing;
- unknown arguments are rejected, not silently forwarded.

Action ids are generated server-side and immutable. Creation must reject a
collision with any static business-os tool id, SDK built-in id, delegation/
question tool id, or existing custom Action id; silently shadowing a shipped
tool is both a reliability and privilege-boundary failure. Collision suffixes
are generated only after checking the complete reserved set.

Templates are parsed JSON values, never raw JSON strings. A recursive renderer
substitutes `{{param}}` only inside string **values**. If the entire value is a
single token, the number/boolean type is preserved; embedded tokens render to a
string. The result is serialized once with `JSON.stringify()`. Tokens are never
allowed in object keys, scheme, hostname, or credentials.

The endpoint is fixed. Dynamic query values live in `query_template`; there is
no `url_template` and no model-controlled host/origin.

## Safe outbound execution

The old `daemon/src/security.ts::validateUrl()` is insufficient for arbitrary
standing outbound integrations: it pattern-checks literal strings, does not
pin DNS resolution, and `fetch()` follows redirects by default. Do not reuse it
unchanged for this feature.

Create a Node-only app helper such as
`src/lib/custom-actions/safe-fetch.ts`. It must:

1. Require HTTPS in production. Development-only HTTP support must be behind an
   explicit test option, never inferred from hostname.
2. Reject URL username/password fields.
3. Parse and normalize the hostname.
4. Resolve all A/AAAA records and reject loopback, private, link-local,
   multicast, documentation, carrier-grade NAT, unspecified, and other
   non-public IPv4/IPv6 ranges.
5. Pin the connection to a validated resolution, or use a custom lookup that
   rechecks the address used by the socket, so DNS rebinding cannot bypass the
   preflight lookup.
6. Use `redirect: 'manual'`; allow at most three redirects and repeat the full
   validation for every destination. Provider recipes may forbid redirects.
7. Allow only GET/POST/PUT/PATCH. Never DELETE.
8. Send only product-owned headers: `Content-Type: application/json`, a generic
   User-Agent, and a non-secret invocation id. No user-defined headers in v1.
9. Apply a 30-second total timeout.
10. Read the response as a stream and abort after
    `MAX_CUSTOM_ACTION_RESPONSE_BYTES` (recommended 64 KiB). Calling
    `res.text()` and slicing afterward is not a size limit.
11. Before returning text, replace any exact echoed endpoint and recognized
    credential/webhook patterns with redaction markers. This happens in the
    app before the result can enter SDK transcripts.
12. Return text only. Never execute, import, or trust response content.
13. Mark the result as untrusted external content before returning it to the
    model and run the daemon’s existing injection scanner for observability.

### Rate limit and deduplication

- Default maximum: 30 non-test calls per Action per rolling five minutes.
- Enforce in the app using metadata-only run rows so it works across app
  instances; return a sanitized 429 error.
- Claim `invocation_id` by inserting a `pending` row **before** sending. A
  concurrent replay receives `invocation_in_progress`; a later replay receives
  `duplicate_suppressed` with the recorded status, without sending again. The
  response body is deliberately not retained, so a duplicate never pretends it
  can reproduce the provider’s original body.
- This protects transport-level retries of one handler invocation. A model that
  deliberately makes a second tool call creates a new invocation id and is a
  new call; provider-level business idempotency is not claimed in v1.
- Test calls are separately limited to 10 per Action per five minutes.
- No request arguments, rendered body, endpoint, or response body are stored in
  `daemon_custom_action_runs`.

## App API contracts

### Owner/admin Settings routes

Create:

- `GET/POST /api/settings/actions`
- `GET/PATCH/DELETE /api/settings/actions/:id`
- `POST /api/settings/actions/:id/test`
- `POST /api/settings/actions/:id/activate`
- `POST /api/settings/actions/:id/revoke`

All use `isOwnerOrAdmin()` and `createServiceClient()` like Agents and Skills.
The browser still sends its session token through the existing authenticated
fetch helpers. Member requests return 403.

Normative behavior:

- POST creates an inactive draft; IDs are generated server-side from the name
  as snake_case with a collision suffix. The default UI has no id input.
- Test may execute an inactive Action but only through the owner/admin route,
  with the exact reviewed sample values.
- Activate refuses stale/failed/missing tests.
- PATCH of execution-affecting fields invalidates and disables as described.
- DELETE soft-disables by default.
- Hard delete is allowed only for a never-activated draft and is blocked while
  referenced by `agent_fleet_config.custom_action_ids`, any active
  `daemon_skills.tools`, generated cron provenance, or autonomy `tool`
  evidence. Test-run rows may cascade with a never-activated draft.
- Revoke is distinct from disable: it removes the encrypted connection and
  makes reactivation impossible until Replace + Test.
- Disable/revoke pauses the known `generated_cron_id` before removing runtime
  availability. If the daemon is unreachable, the Action is still disabled
  app-side (the execute route is the final guard), but the UI reports the cron
  pause as pending. Reactivation never resumes a paused schedule without
  showing that choice in Review.
- Every successful mutation calls `/agents/reload`; failures to notify the
  daemon are non-fatal but returned as `reloadPending: true` so the UI does not
  claim immediate availability.

### Daemon-facing routes

Create:

- `GET /api/openclaw/custom-actions-config`
- `POST /api/openclaw/custom-actions/execute`

Both require `Authorization: Bearer $OPENCLAW_GATEWAY_TOKEN`.

Config returns active public definitions only:

```ts
{
  actions: [{ id, name, description, provider, inputParams }]
}
```

It never selects endpoint/encryption/template-secret columns. Request template
shape may stay app-only; the daemon needs only the model-facing schema.

Execute accepts:

```ts
{
  actionId: string
  args: Record<string, unknown>
  agentId: string
  invocationId: string
  source: 'agent' | 'cron'
  actor:
    | { kind: 'user'; userId: string }
    | { kind: 'channel'; channel: 'telegram' }
    | { kind: 'system'; reason: 'cron' }
}
```

The route verifies the Action is active, verifies the requesting Agent is
currently granted the Action directly or through an active equipped Skill, and
for app-user actors reloads the current profile role and access to that Agent.
Telegram uses a channel actor created only after the daemon's current
`TELEGRAM_ALLOWED_USER_IDS` check; there is no Supabase identity mapping today.
The route validates actor/source consistency, revalidates args against the
current Action definition, decrypts, renders, rate-limits, safely fetches,
records only metadata, and returns a bounded result. The app proxy introduces
authenticated user identity; browser-supplied actor or role values are ignored.
Delegated turns preserve the originating user or channel actor, and scheduled
turns use the explicit system actor.

Do not trust `agentId` merely because the bearer token is valid; resolve the
current active fleet row and grants server-side on every call. This makes the
app route a second authorization boundary if daemon state is stale.

## Daemon loading and tool scoping

### Public config only

Add `daemon/src/agent/custom-actions-config.ts`, mirroring the remote fetch and
cache discipline of skills with one critical difference: only the public
definition is cached. The cache must never contain endpoint/template secrets
because the config endpoint never returns them.

Fetch order during `initialLoad()` and `refresh()`:

1. active custom Action public definitions;
2. custom Skills, which may reference Action ids;
3. fleet rows, including `customActionIds`;
4. build resolved per-agent tool grants.

On refresh failure, retain the current in-memory Action catalog. On cold boot,
the public cache may preserve tool schemas, but this is discovery only. The app
revalidates the current definition, grants, and actor on every execution; an
unavailable or incompatible current definition causes zero outbound effects.
The daemon never falls back to a secret-bearing local executor.

### One real MCP tool per Action

Create each Action as `tool(id, description, zodShape, handler)`. The handler:

- captures the current Agent id, turn source, and trusted actor, then creates a
  fresh invocation id;
- calls the app execute route through `mcFetch()`;
- returns the bounded app result;
- never knows the endpoint or request template.

Append the dynamic tools to the same per-turn `business-os` MCP server created
by `createBusinessOsServer()`. Do not create an opaque
`call_webhook(actionId, args)` dispatcher: individually named/described tools
remain materially easier for the model to select and match transcript/Deck
usage names.

`createBusinessOsServer()` becomes a factory accepting the active Action tool
definitions for that turn. It remains per-turn, never a shared MCP singleton.
Extend `TurnParams` with internal `source` and `actor` discriminators. Web chat
carries the authenticated app user; Telegram creates a channel actor only after
its existing allowlist check; delegated turns preserve the originating actor;
`scheduler/run-job.ts` passes `source: 'cron'` plus
`{kind:'system', reason:'cron'}` explicitly. The server factory receives
`{agentId, source, actor}`, so the Action wrapper never guesses from `chatKey`,
prompt, or transcript and the metadata-only run record remains truthful.

Ephemeral `/synthesize` and Deck Recall are a hard read-only boundary:
`createBusinessOsServer()` receives `actionDefinitions: []` for those turns
regardless of the selected Agent's grants. Tests must prove zero Action
discovery, execute calls, invocation rows, and external effects.

### Built-in and custom ceilings remain distinct

Refactor naming to make the boundary explicit:

- `BUSINESS_OS_TOOL_IDS` (or renamed `BUILTIN_BUSINESS_OS_TOOL_IDS`) remains
  the static built-in list.
- `DAEMON_ALLOWLIST_IDS` remains the static built-in + SDK ceiling.
- active custom Action ids form a separate runtime set.
- `TOOL_CATEGORIES` continues to exactly partition static built-ins; the
  response from `/agents/config` appends a dynamic `connected-actions` group.
- `qualifyToolId()` must accept/know the active MCP id set rather than deciding
  qualification from the static built-in array alone.

Per-agent effective tools become:

```text
existing static built-in grants
  ∪ active Action ids explicitly in customActionIds
  ∪ active Action ids granted by equipped Skills
  ∪ delegate tool when delegation is enabled
```

An unrestricted (`tools` omitted/null) agent still receives all current static
built-ins, but zero custom Actions without an explicit direct or Skill grant.

Runtime use follows the selected Agent's current access policy twice: chat
routing checks it before the turn, and app-owned execution reloads the
initiating user's current role/Agent access immediately before the effect.
Therefore, granting an Action to an Agent visible to `member` means a current
member may cause that Action to run by chatting with that Agent, even though the
member cannot manage the Connection. If access is removed during the turn, the
effect is denied. Activation review must state member exposure explicitly and
require an extra acknowledgement; owner/admin CRUD gating is not the same as
runtime-use gating.

`GET /agents/config` returns:

```ts
capabilities: {
  tools: string[]                    // static built-ins/SDK, existing contract
  toolCategories: ToolCategory[]     // static categories
  actions: Array<{
    id: string
    name: string
    description: string
    provider: string
  }>
  actionCategory: { id: 'connected-actions', tools: string[] }
  skills: string[]
  agentIds: string[]
}
```

The app’s `fetchToolAllowlist()` must validate Skills against the union of
static tools and installed custom Action ids. It should query Supabase for
custom ids as a fallback when the daemon is offline, rather than silently
accepting arbitrary strings.

## Activation and bundle orchestration

There are two honest activation shapes.

### Direct Integrations setup

Creates and activates the Connection/Action, then grants it directly to one or
more selected agents through `custom_action_ids`. It does not create a useless
Skill or Cron merely to make the bundle look sophisticated.

### Job/chat-originated workflow setup

May also:

- create a custom Skill whose prompt describes the workflow and whose tools
  include built-in inputs plus the Action;
- equip that Skill on the selected agent instead of using a duplicate direct
  grant;
- create a Cron when a schedule was requested;
- link the Action as `tool` evidence for `origin_job_id`;
- return to chat with an editable “continue building” draft.

Under Constitution II's explicit operational-state exception,
`daemon/crons.json` is authoritative for executable schedule configuration and
the Action row stores only `generated_cron_id` provenance. Because Supabase
writes and daemon disk crons cannot share one transaction, activation uses a
staged coordinator:

1. Validate the current-version test and every intended agent/skill/job id.
2. If a cron is requested, create it with `enabled: false` first.
3. Execute one Postgres RPC/transaction for DB-owned work: activate Action,
   create/update generated Skill, equip agent grants, and link job evidence.
4. Call `/agents/reload` and confirm the Action appears for the intended agent.
5. Enable the prepared cron.
6. Return a structured result for each artifact.

If step 2 fails, no DB activation occurs. If steps 4–5 fail after the DB
transaction, the Action stays safely usable on demand, the cron stays disabled,
and the UI shows **Partially activated — schedule needs attention** with a
retry. It must never display a blanket success toast.

Generated ids/provenance make retries idempotent. Reopening the wizard reuses
the existing generated Skill/Cron rather than duplicating them.

### Friendly scheduling

Extract a shared `ScheduleBuilder` used by both the Action wizard and existing
Cron create/edit surfaces:

- daily / weekdays / weekly / monthly presets;
- day and local time selectors;
- visible `CRON_TZ`;
- generated cron expression hidden by default;
- Advanced custom cron expression with validation.

This prevents the new non-technical journey from immediately dropping the
user into the current `*/30 * * * *` field, and improves the existing
Automations harness rather than creating inconsistent schedule UIs.

## Cross-product UI changes

### Capabilities → Integrations

Add a `ConnectedActionsSection` above the backlog grid or as a clearly labeled
real section within App Integrations. It includes:

- **Add connection** primary action;
- searchable cards with provider, Action name, active/draft/disabled/revoked
  state, explicitly allowed agents, last test, last use, and schedule/Skill
  provenance;
- Test, Review, Disable, Replace connection, Revoke, and safe Delete controls;
- an honest daemon/app-offline state;
- a first-use empty state explaining Connection vs Action in plain language.

The wizard is a full-page or large review flow, not a dense one-screen form:

1. **Outcome:** “What should happen?” plus optional safe handoff context.
2. **Provider:** recipe cards and exact limitations.
3. **Connection:** write-only webhook URL with provider-specific instructions.
4. **Data:** friendly chips/fields; Advanced reveals method/template/parameter
   details.
5. **Who and when:** agent selection, optional Skill, friendly schedule.
6. **Test:** minimal reviewed samples and sanitized success/failure.
7. **Review:** plain-language permission/data/destination/frequency summary.
8. **Activate:** explicit human click.

The review names every role able to chat with the selected agent. If `member`
is included, show a warning such as “Members who can use Assistant may cause
this external Action to run,” derived from live `visible_to_roles`, never from
an assumed role.

“Test” must never imply a sandbox the provider did not promise. Before sending,
state that the request is real and may run downstream automation; recipes use
the smallest safe sample they can, while Generic requires the owner to confirm
their chosen sample is acceptable.

Use URL params only for non-secret handoff state, for example:

```text
/capabilities?tab=integrations&setup=action&provider=slack&agent=operator&job=<jobId>
```

Optional intent copy is capped and treated as untrusted display input. Never
put endpoint/sample data in the URL. Invalid/stale params degrade to a blank
new-connection flow, matching Guide’s safe deep-link behavior.

After activation, offer contextual exits:

- Continue with Agent (via `useAskAgent()`, editable and unsent);
- View Automation;
- Return to originating Job;
- Manage Agent access.

### Agents

Update create, edit, detail, and review screens:

- add a separate **Connected Actions** picker using friendly name/provider;
- do not mix external Actions into the built-in “Unrestricted tools” checkbox;
- explain that unrestricted applies to built-in capabilities only;
- persist `customActionIds` explicitly;
- show disabled/revoked references as drift warnings, not silently remove them;
- let owners jump to the Action detail in Integrations.

The server routes, fleet seed/select lists, app/daemon mirrored types, cached
fleet shape, and legacy parser all need the optional field. Existing rows stay
unchanged.

### Skills

Update create/edit/detail screens:

- built-in tools remain grouped as today;
- active custom Actions appear in a separate friendly section with provider
  and permission summary;
- stored `tools` remains one array of bare ids for compatibility;
- disabled/revoked Action references show a warning;
- Action hard-delete checks active Skill references;
- a job-originated generated Skill is labeled as generated but remains fully
  editable custom content.

`create_skill` via chat may reference an already-active Action, but it still
cannot create or connect one.

### Chat

No new secret-bearing SSE event and no `create_custom_tool` MCP tool.

Update the system/operator guidance and job brief:

- when a requested workflow needs an unavailable external side effect, explain
  what is missing and link the owner to the Connection setup flow;
- never ask for a webhook URL/token in chat;
- never claim Slack/Discord/etc. is connected based only on a recipe existing;
- once the owner activates and returns through **Continue with Agent**, inspect
  the now-available Action and finish the Skill/Cron/job work without recreating
  existing artifacts.

Add the known-provider inbound guard described under Secret handling to the
composer, app proxy, and Telegram/channel ingress. It redirects rather than
persisting a recognized webhook URL.

Internal Markdown links are sufficient for v1 and align with the existing
`?draft=`, `?tour=`, `?job=`, and Capabilities tab param conventions. A bespoke
ConnectionCard SSE protocol is explicitly deferred until real use proves a
Markdown handoff inadequate.

### Autonomy

- Extend `buildJobBrief()` in both locales to distinguish three cases:
  existing skill+cron capability, missing external Connection, and genuinely
  custom application code.
- Include the fixed setup route and origin job id in the brief; no secret.
- Extend Deck inventory/`LinkPicker` so active custom Actions are searchable
  under the display label **Actions**, while persisting `kind: 'tool'`.
- Keep manual tool/API entry for shipped/code-defined tools that have no custom
  Action row.
- Validate known custom Action refs in `link_job`; manual code-defined tool refs
  retain the documented manual-evidence behavior.
- Activation from a job automatically links the Action and returns to the same
  job drawer. It does not mark the job `live` automatically; the existing
  evidence/status rule remains a separate human or agent decision.

### Guide

The concept hub currently documents nine nouns and omits Skills/tools. Once
Connection and Action are user-facing, omitting them would make the Guide lie
by simplification. Expand it to teach:

```text
Agent → equips Skill → grants Action → uses Connection
```

while retaining the existing catalog/build/project/task/evidence/live loop.

Required changes:

- add `skill`, `action`, and `connection` to `ConceptId` and
  `CONCEPT_NODES`;
- add a `capability` concept category;
- add edges/labels for agent→skill, skill→action, action→connection, and
  action→evidence where the layout remains readable;
- add definitions, examples, and “not to be confused with” copy in both
  locales;
- update concept icons, layout tests, map dimensions, and documentation that
  currently says “nine nouns”;
- update Agent/Skill/Evidence definitions to use the same vocabulary as
  Capabilities and Autonomy.

Add an owner/admin journey `connect-an-action`:

1. Explain why a Connection is needed.
2. Open Capabilities → Integrations.
3. Spotlight Connected Actions.
4. Open **Add connection** by the human’s click.
5. Explain recipes and their limitations.
6. Explain the write-only secret and Test/Review/Activate lifecycle.
7. End before requiring a real secret or write, with handoff chips such as
   “Help me choose the right connection.”

The tour must never invent a configured provider, submit a test, or activate an
Action. Add literal `data-tour` anchors and keep the anchor-integrity test
green. Update `docs/GUIDE.md` and the valid `?tour=` id list.

### Command Deck

Deck remains read-only observability. Extend its mirrored app/daemon inventory
types with `customActions` containing public metadata only:

- id/name/provider;
- direct and Skill-derived agent usage;
- generated Skill/Cron provenance;
- invocation count and last used time from transcript tool usage;
- last sanitized success/failure metadata.

In the Agents map:

- render Action nodes distinct from Skills;
- connect direct Agent→Action grants and Skill→Action grants;
- click an Action to open
  `/capabilities?tab=integrations&action=<id>`;
- never include endpoint, request args/body, or response body.

The existing “usage by tool” chart will naturally count dynamic
`mcp__business-os__<action>` calls; update labels/copy so users understand those
entries are connected Actions. Update `docs/COMMAND-DECK.md`.

Deck Recall's ephemeral synthesis turn receives no connected Actions, even if
the selected Agent is granted them. Read-only means both “no mutation controls”
and “no side-effect tools in the synthesis runtime.”

### Credentials and deployment

- Add `CUSTOM_ACTIONS_ENCRYPTION_KEY` status under a Connections/Integrations
  credential group.
- If missing, Connected Actions remains readable but Add/Replace/Test/Execute
  are unavailable with an honest configuration message.
- Update `.env.example`, main README, `DEPLOY.md`,
  `docs/MULTI-DEPLOYMENT.md`, and backup/restore instructions.
- Each installation needs its own key; never commit or reuse a client’s key in
  this template repo.
- Desktop remains server-backed: the Tauri browser must never decrypt or read
  secrets locally.

### MCP copy

Update `McpTab.tsx` and Capabilities docs:

- the daemon’s internal business-os server includes built-in tools and active
  connected Actions;
- webhook Actions are app-managed declarative calls, not external MCP server
  connections;
- connecting arbitrary external MCP servers remains unavailable.

The internal tool count stays derived. Do not reintroduce a hardcoded count.

## Files to create or modify

This is the expected blast radius from the deep audit. Implementation may find
an additional mirrored type/test, but it may not silently drop a listed
surface.

### Database and server security

| File | Change |
|---|---|
| `supabase/migrations/<ts>_daemon_custom_actions.sql` | Actions, metadata-only runs, `agent_fleet_config.custom_action_ids`, indexes/RLS/trigger |
| `.env.example` | Document `CUSTOM_ACTIONS_ENCRYPTION_KEY` generation and permanence |
| `src/lib/custom-actions/crypto.ts` | AES-256-GCM encrypt/decrypt; server-only |
| `src/lib/custom-actions/schema.ts` | Shared Zod definitions, actor/source invariants, limits, and public-field secret rejection |
| `src/lib/custom-actions/template.ts` | Structured token validation/rendering |
| `src/lib/custom-actions/safe-fetch.ts` | DNS/IP/redirect/timeout/stream-cap enforcement |
| `src/lib/custom-actions/execute.ts` | Current actor/Agent/grant/schema checks, render, rate limit, fetch, metadata run record |
| `src/lib/custom-actions/activation.ts` | Idempotent activation plan/coordinator and structured partial result |

### App APIs

| File | Change |
|---|---|
| `src/app/api/settings/actions/route.ts` | Owner/admin list + create inactive draft; write-only endpoint |
| `src/app/api/settings/actions/[id]/route.ts` | Safe detail/update/disable/hard-delete |
| `.../[id]/test/route.ts` | Current-version harmless test |
| `.../[id]/activate/route.ts` | Reviewed activation/bundle coordinator |
| `.../[id]/revoke/route.ts` | Clear secret + disable |
| `src/app/api/openclaw/custom-actions-config/route.ts` | Bearer, public active definitions only |
| `src/app/api/openclaw/custom-actions/execute/route.ts` | Bearer, current actor/Agent/grant authorization + safe execution |
| `src/app/api/settings/agents/route.ts` | Select/write/validate `customActionIds`; expose Action catalog |
| `src/app/api/settings/agents/[id]/route.ts` | Same for edit/disable paths |
| `src/app/api/openclaw/agents-config/route.ts` | Thread `customActionIds` to daemon fleet config |
| `src/app/api/settings/skills/*` | Validate built-ins ∪ installed Actions; reference warnings |
| `src/app/api/openclaw/action/route.ts` | `create_skill` validation recognizes active Actions; `link_job` validates known Action evidence |
| `src/lib/agent-fleet-validation.ts` | Strict dynamic Action union, including daemon-offline Supabase fallback |
| `src/lib/agent-fleet-seed.ts` | Mirrored field/select shape; no grants in seed |

### Daemon

| File | Change |
|---|---|
| `daemon/src/agent/custom-actions-config.ts` | Public config fetch/cache/parser |
| `daemon/src/agent/custom-actions.ts` | Dynamic Zod tool construction; app execute wrapper |
| `daemon/src/agent/registry-core.ts` | Parse `customActions`; separate static/custom resolution |
| `daemon/src/agent/registry.ts` | Fetch order, active Action catalog, per-agent effective grants |
| `daemon/src/agent/agents-config.ts` | Cache/mirror new fleet field |
| `daemon/src/agent/tools/index.ts` | Factory accepts dynamic Action tools; clarify static ids/categories |
| `daemon/src/agent/engine.ts` | Build per-turn server with trusted actor context; force empty Actions for synthesis/Deck Recall |
| `daemon/src/scheduler/run-job.ts` | Pass explicit cron source/system actor; ordinary turns carry authenticated user actors |
| `daemon/src/http/routes/agents.ts` | Return friendly Action catalog/category from `/agents/config` |
| `daemon/src/deck/inventory.ts` / `types.ts` | Public Action observability |
| `daemon/src/agent/system-prompt.ts` or security preamble | Never request webhook secrets in chat; use setup handoff |
| `daemon/src/security.ts` and channel/chat ingress | Detect/redact known webhook secrets before logs/persistence |
| `daemon/README.md` | Loading, scoping, app-owned execution, offline behavior |

### UI feature

| File | Change |
|---|---|
| `src/features/custom-actions/types.ts` | Browser-safe records and activation result |
| `.../hooks/useCustomActions.ts` | Owner/admin CRUD/test/activate/revoke |
| `.../lib/recipes.ts` | Static recipe structures + limitations |
| `.../lib/setup-params.ts` | Safe non-secret deep-link parsing |
| `.../components/ConnectedActionsSection.tsx` | Real list/search/status/empty state |
| `.../components/ActionCard.tsx` | Public metadata and management actions |
| `.../components/ActionSetupFlow.tsx` | Outcome→provider→connection→data→scope→test→review→activate |
| `.../components/ActionReviewScreen.tsx` | Plain-language permissions and partial-activation result |
| `.../components/ConnectedActionsPicker.tsx` | Shared friendly Agent/Skill picker |
| `src/features/capabilities/components/tabs/IntegrationsTab.tsx` | Mount section; distinguish send-only recipes from full-integration backlog |
| `src/features/capabilities/components/tabs/CredentialsTab.tsx` | Encryption-key status only |
| `src/features/capabilities/components/tabs/McpTab.tsx` | Distinction copy; dynamic count retained |
| `src/features/chat/components/ChatPanel.tsx` and app chat proxy | Block known webhook secrets and link to Connections |
| `src/features/agents-admin/**/*` | New field/types/picker/drift/detail links |
| `src/features/skills-admin/**/*` | Separate active Action grants and drift warnings |
| `src/features/cron/components/ScheduleBuilder.tsx` | Shared friendly schedule UI |
| `NewCronJobModal.tsx` / `CronJobDetailModal.tsx` | Reuse ScheduleBuilder |

### Autonomy, Guide, Deck, copy, and docs

| File | Change |
|---|---|
| `src/features/autonomy/lib/job-brief.ts` + tests | Missing-Connection handoff and resume instructions, both locales |
| `LinkPicker.tsx`, `suggest-links.ts`, autonomy types/copy | Searchable custom Actions persisted as `tool`; retain manual tools/APIs |
| `src/features/guide/data/concepts.ts` | Skill/Action/Connection nodes and edges |
| `concept-icons.ts`, `concept-layout.ts` + tests | Expanded concept graph |
| `journeys.ts`, `tours.ts`, tour types/tests | `connect-an-action` journey and literal anchors |
| `src/features/deck/types`, `graph-model.ts`, Map/Home components + tests | Action inventory/nodes/links/usage labels |
| `src/messages/es.json`, `en.json` | Every new/default/advanced/error/tour/concept string |
| `docs/CAPABILITIES.md` | Connection/Action lifecycle and management |
| `docs/GUIDE.md` | Expanded concepts and tour id |
| `docs/AUTONOMY-MAP.md` | Action evidence and Build handoff |
| `docs/AGENT-TAXONOMY.md` | Connection/Action vs Skill/tool vocabulary |
| `docs/COMMAND-DECK.md` | Read-only Action observability |
| `docs/AGENT-SERVER.md` | Dynamic Action contract; app-owned execution |
| `docs/I18N.md` | Record the new translated Capabilities/Guide/Deck surfaces and no new allowlist exemption |
| `docs/MULTI-DEPLOYMENT.md`, `DEPLOY.md`, `README.md` | Per-installation encryption key/backup/runtime setup |
| `AGENTS.md` | Operator table: Actions are connected/reviewed in UI; agents may use but not create them |

## Implementation sequence

Each phase should be independently typecheck-clean and committed separately.

1. **Pure security primitives and tests**
   - schemas, public-metadata secret rejection, crypto, structured templates,
     safe fetch, rate limits;
   - no UI and no daemon wiring yet.
2. **Migration and app read/write API**
   - table/RLS/indexes, owner/admin drafts, write-only secret, test/revoke;
   - verify API responses cannot serialize secret columns.
3. **App-owned execution route**
   - current app-user/channel/system actor authorization, grants,
     current-schema validation, safe fetch, invocation dedupe, metadata-only
     run records.
4. **Daemon dynamic catalog and scoping**
   - public config, registry order, explicit grants, per-turn actor/source,
     scheduler context, synthesis exclusion, reload;
   - prove unrestricted agents do not inherit custom Actions.
5. **Integrations setup and review UX**
   - recipes, Connected Actions, draft/test/review/activate, responsive/i18n.
6. **Agent and Skill harness**
   - explicit pickers, validation, drift warnings, daemon-offline fallback.
7. **Optional workflow assembly and friendly schedule**
   - activation RPC/coordinator, disabled-first cron, continuation handoffs;
   - reuse ScheduleBuilder in existing Automations.
8. **Autonomy integration**
   - job brief, evidence inventory/picker, suggestions, return path.
9. **Guide and Deck reflection**
   - concept graph, journey, inventory/map/usage.
10. **Docs, credentials, deployment, full verification**
   - all docs/copy/env/AGENTS updates; production build and manual matrix.

## Failure and drift behavior

The UX must distinguish these states:

| State | Display/behavior |
|---|---|
| Draft, no endpoint | “Connection needed”; cannot test/activate |
| Draft, untested | “Ready to test”; cannot activate |
| Test failed | Sanitized reason and retry; no raw provider body |
| Tested current version | “Ready to activate” |
| Active | Available only to explicit agents/Skills |
| Disabled | Definition retained, absent from next daemon turn |
| Revoked | Secret cleared; replace + test required |
| Disabled/revoked with generated Cron | App execution blocks immediately; Cron is paused or visibly pending pause |
| App/daemon unreachable | Say which runtime is unreachable; never render it as “not configured” |
| Referenced but inactive | Drift warning on Agent/Skill/Autonomy/Deck surfaces |
| Partially activated | Exact completed artifacts plus retry for failed cron/reload step |
| Rate limited | Safe 429 explanation; no automatic retry storm |

Disabling an Action never edits agent/skill/job references silently. Those
references are evidence of intended configuration and must remain visible as
drift until the owner repairs or removes them.

## What this PRP deliberately does not build

- User-supplied code, scripts, expressions, imports, or runtime handlers.
- `create_custom_tool` / `create_action` as a chat-callable mutation.
- Asking for or receiving webhook URLs/tokens in chat.
- Arbitrary request headers, bearer tokens, API-key fields, cookies, mTLS, or
  OAuth provider authoring.
- Full Slack/Discord/Google/Notion/etc. integrations; recipes do only the
  explicitly described webhook operation.
- Inbound webhooks into Business OS.
- Private/LAN/self-hosted webhook targets.
- External MCP server registration.
- Response JSON schemas, response-driven code, or automatic execution of
  returned instructions.
- Multiple Actions sharing one Connection in v1.
- Automated encryption-key rotation or backporting encryption to Google OAuth.
- Automatic job status change to `live` merely because an Action was linked.
- A bespoke chat ConnectionCard/SSE protocol; safe Markdown/deep-link handoff
  is the v1 standard.

## Automated verification

### App unit/integration tests

- AES-GCM round trip, wrong key/tag failure, random IV uniqueness, key length.
- Every Settings response is structurally incapable of returning endpoint or
  encryption fields.
- Recognized provider secrets are rejected without value echo from every public
  Action/Skill/schedule metadata field before persistence.
- Endpoint replacement/revoke invalidates test and disables active Action.
- Generated Action ids cannot collide with built-in/SDK/delegation/question or
  existing custom tool ids.
- Template validation: unknown/duplicate/missing params, tokens in keys,
  number/boolean preservation, embedded string tokens, JSON escaping.
- Provider recipe bodies and host restrictions.
- SSRF matrix: localhost, all private/reserved IPv4 ranges, IPv6 loopback/ULA/
  link-local, encoded/alternate IP forms, hostname credentials, DNS rebinding
  simulation, public→private redirect, redirect loop/cap.
- Stream response cap aborts before buffering the full response.
- External responses redact an echoed endpoint/known credential before the
  value can enter the daemon SDK transcript.
- Invocation-id replay does not send twice.
- Per-Action agent grant is checked app-side on every execution.
- App-user actors are checked against current profile role/Agent access
  immediately before execution; access removal during a turn is denied.
- Telegram channel actors are created only after the current daemon allowlist
  check; cron requires an explicit system actor, delegated turns preserve
  origin, and invalid source/actor combinations are rejected.
- Member-visible agent grants require explicit review acknowledgement and the
  displayed roles match live `visible_to_roles`.
- `tools: null` agent receives static built-ins but no custom Action.
- Direct grants and Skill-derived grants both work; disabled Action is removed.
- Skill/agent validation recognizes installed Actions even if daemon is offline.
- Activation requires current successful test and returns honest partial state.
- Cron preparation is disabled first and activation retry is idempotent.
- Setup params ignore unknown provider/agent/job and never accept endpoint data.
- Guide anchor/type/layout tests include the new concepts/journey.
- Deck graph creates correct direct and Skill→Action links.
- Autonomy persists Action evidence as `kind: 'tool'`.

### Daemon tests

- Public config parser rejects malformed ids/params and never expects a URL.
- Dynamic tool schema matches input params and calls only the app execute route.
- Static tool-category partition test remains exact.
- Dynamic Actions appear in a separate connected-actions catalog.
- Registry fetch order resolves Action-granting Skills correctly.
- Restricted/unrestricted/direct/Skill-derived permission matrix.
- Reload adds/disables an Action without process restart.
- Activation, disable, revoke, definition edits, direct grants, and Skill grants
  each signal reload and return honest reload-pending state on failure.
- Public cache contains no fields matching endpoint/url/ciphertext/tag/secret.
- Cached schemas are discovery-only and cannot bypass current app definition or
  actor authorization.
- `scheduler/run-job.ts` passes truthful cron/system context without inference.
- Ephemeral synthesis/Deck Recall discovers and invokes zero connected Actions.
- Deck inventory includes public Action metadata and transcript counts only.
- External response is bounded/marked untrusted and injection-scanned.

### Repository commands

```bash
npm run typecheck
npm run test
npm test -w daemon
npm run i18n:lint
npm run validate:autonomy
npm run build
```

Run the relevant command after each phase commit and the full set before the
final PR commit.

## Manual acceptance matrix

Requires a reachable Supabase project, app/daemon, model credential, and safe
test webhook accounts.

1. **Slack direct setup:** create, test, review, grant to Operator, activate,
   invoke from chat, and confirm exactly one message arrives.
2. **Restricted agent:** prove an ungranted agent cannot see/call the Action;
   grant it and confirm next-turn availability after reload.
3. **Skill-derived access:** remove direct grant, equip a Skill that grants the
   Action, and confirm it remains usable.
4. **Job workflow:** Build a job needing external delivery, follow the setup
   link, create Skill + disabled-first Cron, link evidence, return to the same
   job, and confirm no duplicate artifacts on retry.
5. **Secret safety:** inspect browser network responses, Supabase client-visible
   data, app/daemon logs, daemon data directory/cache, Deck, transcripts, and
   errors; the endpoint appears nowhere outside encrypted DB columns and the
   outbound request itself.
6. **Replace/revoke:** replace endpoint and confirm immediate disable + retest;
   revoke and confirm the old URL cannot be used or revealed.
7. **SSRF:** attempt public redirects/private DNS targets and confirm no request
   reaches the private destination.
8. **Response cap/timeout/rate:** exercise all three and confirm bounded,
   understandable failures without duplicate sends.
9. **Daemon/app offline:** verify the UI distinguishes unreachable from missing;
   cached public definitions remain discovery-only and never enable an effect
   without current app definition/actor authorization.
10. **Autonomy evidence:** pick the Action from LinkPicker, persist `tool`, and
    confirm a member can see the denormalized label without Deck access.
11. **Guide:** run `connect-an-action`; it opens the real flow but performs no
    test/write/activation itself.
12. **Deck:** see the Action node/usage and deep-link back to Integrations with
    no secret or payload visible; run Recall and prove synthesis receives no
    Action tool and creates no invocation/external effect.
13. **Authorization:** member routes return 403 and member UI shows no mutation
    affordances; owner/admin both complete the flow; remove member Agent access
    after turn start and prove app-owned execution denies the effect; verify a
    delegated turn preserves the originating user or channel actor and Telegram
    cannot create that actor before its allowlist check.
14. **Presentation:** both locales, both themes, desktop/mobile widths, keyboard
    navigation/focus restoration, screen-reader labels, and Tauri server-backed
    behavior.
15. **Public-field secret ingress:** attempt a recognized disposable webhook in
    every public metadata category and prove generic rejection before
    persistence with no value echo.
16. **Scheduled runtime context:** invoke through `scheduler/run-job.ts` and
    verify `source='cron'`, system actor, and selected Agent metadata.

### Measured usability protocol

SC-001, SC-007, SC-011, and SC-015 require at least 20 representative
owner/administrator participants with no implementation knowledge. Exercise at
least two launch recipes, including Slack or Discord. Store only anonymized
aggregate timing, Advanced-control use, assistance, activation readiness,
concept answers, send-only comprehension, and recovery choice—never Connection
addresses or payload content.

- SC-001 passes at 18/20 reaching ready-for-activation within five minutes.
- SC-007 passes at 19/20 correctly distinguishing Agent, Skill, Action, and
  Connection without facilitator correction.
- SC-011 passes at 20/20 recognizing the launch recipe as send-only before
  activation.
- SC-015 passes at 18/20 selecting the correct recovery action without support.

If the cohort is unavailable, all four results remain explicitly unverified;
developer testing, mocks, and static inspection are not substitutes.

## Acceptance criteria

- [ ] A non-technical user can complete a recipe setup without seeing an MCP
      id, HTTP method, JSON, placeholder, Zod type, allowlist, or cron expression.
- [ ] The default UI says Connection/Action consistently; internal docs explain
      that the Action becomes an MCP tool.
- [ ] No new Capabilities tab exists; Integrations owns configuration and Deck
      owns observation.
- [ ] Every Action begins inactive and cannot activate without a successful test
      of the current definition version.
- [ ] Webhook URL is encrypted app-side, write-only, never sent to daemon/chat,
      and absent from all read responses/logs/caches/transcripts.
- [ ] Recognized Connection secrets are rejected from every public metadata
      field before persistence without echoing the rejected value.
- [ ] Outbound execution happens in the app with robust public-network,
      redirect, timeout, response-size, dedupe, and rate controls.
- [ ] Each active row becomes one real individually named MCP tool without a
      daemon restart.
- [ ] `tools: null` does not grant custom Actions; direct and Skill-derived
      grants are explicit and enforced by daemon and app.
- [ ] App-user effects recheck the initiating user's current role and Agent
      access; Telegram uses an explicit post-allowlist channel actor; delegated
      turns preserve the origin and cron uses explicit system context.
- [ ] Agents/Skills show friendly Action pickers and honest inactive-reference
      drift warnings.
- [ ] Direct setup creates only useful artifacts; job/chat setup can assemble
      Skill/Cron/evidence and is idempotent on retry.
- [ ] Cron schedules have a non-technical builder shared with Automations.
- [ ] Build this job can hand off a missing Connection without asking for a
      secret in chat and can resume afterward.
- [ ] Autonomy lists custom Actions as selectable `tool` evidence while keeping
      manual code-tool/API evidence.
- [ ] Guide teaches Skill→Action→Connection and ships the guarded
      `connect-an-action` journey.
- [ ] Deck observes Action relationships/usage and deep-links to Capabilities;
      it does not edit them, and Recall/synthesis receives zero Action tools.
- [ ] Slack webhook recipe never masquerades as the still-unbuilt full Slack
      integration.
- [ ] MCP copy clearly distinguishes webhook Actions from external MCP servers.
- [ ] English/Spanish catalogs remain in parity and `npm run i18n:lint` passes.
- [ ] SC-001/007/011/015 have anonymized results from the required 20-person
      cohort or are explicitly reported as unverified.

## Environment limitations to report honestly during implementation

If the implementing session lacks a live Supabase project, browser, real
provider webhook, model credential, Tauri build environment, or the required
20-person usability cohort, automated tests may prove contracts but cannot
replace the corresponding manual or measured acceptance items. The final PR
status must list each unverified live path and each unverified measured success
criterion explicitly, matching the standing honesty convention in this repo.

## Implementation verification record (2026-08-10)

Automated evidence available in this workspace:

- App typecheck, all 54 Vitest files (321 tests), i18n lint, autonomy catalog
  validation, and the production build pass.
- Daemon typecheck and all 186 daemon tests pass.
- Agent and Skill administration now preserves a successful-but-pending daemon
  reload from the API response and tells the operator that the change has not
  taken effect yet; the Connected Action setup/review errors are announced as
  polite live regions and expose busy state to assistive technology.
- The two Connected Actions migrations were applied to the configured Supabase
  project on 2026-08-10; a second `db push` was a no-op. Both new tables have
  RLS enabled and zero browser policies, anonymous REST reads are blocked,
  all expected indexes exist, activation functions are executable only by
  `service_role`/`postgres`, and all 8 existing agents retain zero Action
  grants. The run-row schema and constraints restrict actor/source combinations
  to app user, Telegram channel, cron system, and setup-test contexts.
- The configured local daemon accepted `POST /agents/reload` with the shared
  gateway token on 2026-08-10 and returned `200 { ok: true }`. This verifies
  the live reload path is reachable, but not a provider-backed Action turn or
  offline-recovery scenario.
- `git diff --check` passes (Git emits existing line-ending conversion
  warnings only).
- The historical catalog-seam verifier cannot produce a valid comparison in
  this post-seam repository: its required pre-seam module expects the retired
  `catalog.skills` shape. Supplying the last pre-seam commit therefore throws
  during comparison. This is a verifier-maintenance gap, not evidence of
  product acceptance.

Still unverified in this environment:

- No disposable provider Connection, member-caused Action execution,
  delegation, or Telegram credential was available for the remaining live
  execution and authorization matrix.
- No browser/screen-reader session was available for the locale, theme,
  responsive, keyboard, and focus walkthroughs.
- A synthetic Supabase session cookie was accepted by the installed
  `@supabase/ssr` client, but the already-running local app correctly returned
  `401` before API routing because the temporary email was not on the
  installation allowlist. This is expected proxy behavior, not evidence of a
  browser session or of the member-role matrix; do not use it as a substitute
  for the required browser-backed verification.
- `npm run desktop:build` was re-attempted and stopped before compilation
  because `cargo` is not installed in this environment. `npm run
  desktop:smoke` was also attempted, but its server-backed checks cannot
  reach a running app here; neither result verifies the Tauri path.
- No 20-participant cohort was available. SC-001, SC-007, SC-011, and SC-015
  are all explicitly unverified; automated or developer checks are not
  substitutes.

### Current release-validation decisions (2026-08-10)

The product owner explicitly deferred the Tauri desktop build/smoke path and
the genuine-member/multi-user plus 20-participant usability protocol from the
current release-validation scope. No Rust, MSVC Build Tools, or WebView2
installation is authorized solely to satisfy desktop verification. This is a
scope decision, not evidence that any of those paths passed: the Tauri path,
the member authorization path, and SC-001/SC-007/SC-011/SC-015 remain
unverified. Reopen them before distributing a desktop build or enabling a
multi-user rollout.
