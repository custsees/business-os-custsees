# PRP 22 — A persistent agent-selection panel in /chat

> **Status: ✅ Implemented (2026-07-26).** All 7 phases landed on
> `chat-agent-panel`: migration → daemon + app API threading → Settings
> avatar/color editor → the AgentPanel + mobile header chip → i18n. Verified:
> `npm run typecheck` (app + daemon), `npm run build`, `npm run i18n:lint`, and
> `npm test -w daemon` (57/57) all clean. One deliberate deviation from the
> original file list: `AgentAvatar`/`agent-visual.ts` live in `src/shared/`
> (not `src/features/chat/`) since the Settings Agents editor (a different
> feature) needed them too — cross-feature utility belongs in `shared/` per
> house convention, not duplicated per-feature.
>
> Written from the owner's ask: "in /chat I want a panel like the Command
> Deck's (Library, Map…) that shows the different agents so I can pick which
> one to chat with — must look good on web and mobile."
>
> **Locked decisions:**
> 1. Desktop → **two-tier sidebar** (agents pinned above conversations in the
>    existing drawer; no third column).
> 2. Mobile → **drawer section + header chip** (agents at the top of the same
>    hamburger drawer; a current-agent chip in the header opens to them).
> 3. Selecting an agent → **starts a new conversation** with it.
> 4. Per-agent visual identity → **config-editable avatars** — real
>    avatar/emoji + color fields on the agent config, editable from Settings →
>    Agents (the fuller path, not the quick client-derived colors). A derived
>    color+initial is kept only as the **fallback** for agents with no avatar set.

## Goal

Make the fleet of agents a **visible, persistent surface** in `/chat` — a panel
the user can glance at to see every agent they're allowed to talk to, and click
to start chatting with one — instead of today's hidden dropdown. Consistent with
the Command Deck's rail language (icon + label rows, an active/selected state),
and first-class on both desktop and mobile.

## What already exists (verified — this is mostly promotion, not new plumbing)

- **The data + role-filtering are done.** `GET /api/chat/agents`
  (`src/app/api/chat/agents/route.ts`) already returns exactly the agents the
  current user may use — role-filtered server-side via
  `src/lib/agent-access.ts` (`allowedAgentIds`), proxied from the daemon's
  `/agents`. Shape per agent: `{ id, name, description, model, effort, default }`
  (`ChatAgent` in `src/features/chat/hooks/useAgents.ts`). **No avatar/color/
  emoji today** — the payload is deliberately thin (see decision 4).
- **The selection state is done.** `useAgentStore` (zustand,
  `src/features/chat/stores/agent-store.ts`) holds `agentId` (`null` = let the
  server resolve the role default or the conversation's pinned agent); `useChat`
  sends it per turn. Server never trusts the client id blindly —
  `resolveAuthorizedAgentId` re-checks it against the role policy.
- **There is already a picker — just hidden.** `AgentPicker.tsx` is a popover
  opened from a `Users` icon in the desktop header, rendered only when
  `availableAgents.length > 1` (`ChatPanel.tsx:1801`). It has keyboard nav,
  active-checkmark, name+description rows. **This PRP repurposes that component's
  guts into the panel** rather than starting from scratch.
- **There's already a left drawer** — the `ChatSessions` conversations sidebar
  (`ChatPanel.tsx:1742`): `md:w-64` on desktop, a `fixed` overlay on mobile,
  toggled by `chatSessionsPanelOpen` in `useLayoutStore`. The agent panel has to
  coexist with this — the central layout question (decision 1).
- **Conversations are agent-pinned.** The daemon pins each session to the agent
  that started it (`daemon/src/sessions/agent-pin.ts`); `null` in the store
  resolves to that pin. This is why "switch agent" naturally means "the next new
  conversation," and why filtering conversations by agent is possible but needs
  the client to know each session's agent (decision 3).

## Design (locked)

### Desktop — a two-tier left sidebar (agents on top, conversations below)

Rather than add a *third* column (agents rail **+** conversations **+** chat eats
horizontal room on a 13" laptop — the Deck can afford a rail because it has no
second sidebar), fold agents into the **top of the existing conversations
drawer** as an always-visible section:

```
┌──────────────┬───────────────────────────────┐
│ AGENTS        │   [header: ☰  Agent · model  +]│
│ ● Operator    │                               │
│ ○ Finanzas    │   … conversation …            │
│ ○ Scout       │                               │
│ ──────────    │                               │
│ CHATS         │                               │
│ · Today's c> │                               │
│ · Budget Q3   │                               │
└──────────────┴───────────────────────────────┘
```

- Agents render as compact rows (colored avatar + name, `description` as a
  second line on hover/desktop), the active one highlighted with the same
  `nav-item-active` treatment the Deck rail uses — visual consistency with the
  panel the owner referenced, without a literal second rail.
- Whenever the drawer is open, agents are **always visible** (the owner's core
  ask: "see the different agents on that panel"). Reuses the existing
  open/close/inert machinery — no new layout state.
- Agents and their conversations sit in one spatially-unified panel (the
  ChatGPT-"GPTs"/Poe-"bots" pattern).

### Mobile — the same drawer, plus a header chip

- The hamburger (`MessageSquare` toggle) opens the same drawer; the **Agents
  section sits at the top**, conversations below — one surface, no new gesture to
  learn.
- Add a compact **current-agent chip** to the mobile header (name + tiny avatar)
  that opens the drawer scrolled to the agents section, so switching is one tap
  from the conversation. (Today the mobile header has no agent affordance at all
  — the dropdown is `hidden md:flex`.)
- No permanent horizontal strip stealing vertical space from messages (the
  Deck's mobile strip works there because the Deck is *all* navigation; chat's
  priority is the message column).

### Selecting an agent → starts a new conversation with it

Clicking an agent sets it active in `useAgentStore` **and** triggers
`handleNewChat()` so you land in a fresh conversation with that agent (matching
the mental model "pick who to talk to"). The selected agent shows as active in
the panel and in the header identity. It does **not** disturb an
already-open conversation you didn't ask to leave.

### Per-agent visual identity → config-editable avatars (with a derived fallback)

Add real **`avatar`** (an emoji or short glyph) and **`color`** fields to the
agent config so each agent's look is set intentionally from Settings → Agents,
not guessed. The panel renders that avatar in a chip tinted with `color`. When an
agent has no avatar/color set (e.g. a legacy install, or the synthesized
single-default agent), fall back to a **stable derived color + initial** from the
agent id — so the panel always looks intentional, never blank.

This threads through four layers:

- **DB** — new nullable `avatar text` + `color text` columns on
  `agent_fleet_config` (append-only migration; nullable = the derived fallback
  kicks in, fully backward-compatible with existing rows).
- **Daemon** — `GET /agents` (`daemon/src/http/routes/agents.ts`) includes
  `avatar`/`color` in each agent object (the route reads from the fleet config
  the app already feeds it; still deliberately thin — just these two fields
  added, not persona/tools).
- **App API** — `/api/chat/agents` passes them through; `ChatAgent`
  (`useAgents.ts`) gains `avatar?: string` + `color?: string`.
- **Settings** — the Agents tab (PRP 10/13 surface,
  `src/features/agents-admin/…`) gets an avatar (emoji) + color picker per agent,
  saved via the existing agent-edit path.

## Decisions (all locked with the owner, 2026-07-26)

| # | Decision | Choice |
|---|---|---|
| 1 | Desktop layout | **Two-tier sidebar** — agents pinned above conversations in the existing drawer; no third column. |
| 2 | Mobile layout | **Drawer section + header chip** — agents at the top of the same hamburger drawer; a current-agent chip in the header opens to them. |
| 3 | Selecting an agent | **Starts a new conversation** with it (marks it active; doesn't disturb an already-open conversation until you click). |
| 4 | Visual identity | **Config-editable avatars** (avatar/emoji + color on the agent config, edited from Settings → Agents), with a derived color+initial **fallback** for agents that have none set. |

## Files

```
# App — chat feature
src/features/chat/components/AgentPanel.tsx      # new — the panel section (extracted/adapted from AgentPicker.tsx guts)
src/features/chat/components/AgentPicker.tsx     # removed — its guts (keyboard nav, active state, rows) move into AgentPanel
src/features/chat/components/ChatSessions.tsx    # modified — mount <AgentPanel/> above the conversation list (two-tier sidebar)
src/features/chat/components/ChatPanel.tsx       # modified — mobile header current-agent chip that opens the drawer to agents; wire select→handleNewChat; drop the old md-only Users-dropdown button
src/features/chat/lib/agent-visual.ts            # new — derived color+initial FALLBACK for agents with no avatar/color set
src/features/chat/hooks/useAgents.ts             # modified — ChatAgent gains avatar?/color?
src/messages/en.json, es.json                    # modified — chat.agentPanel namespace (title, empty/loading, a11y labels)

# Config-editable avatars (decision 4) — threads through all four layers
supabase/migrations/<ts>_agent_avatar_color.sql  # new — nullable avatar/color columns on agent_fleet_config
daemon/src/http/routes/agents.ts                 # modified — include avatar/color in GET /agents
src/app/api/chat/agents/route.ts                 # modified — pass avatar/color through (extend DaemonAgent)
src/features/agents-admin/components/AgentCard.tsx (+ edit form) # modified — avatar (emoji) + color editor per agent
```

## Constraints / house rules to honor

- i18n: every new string through `next-intl` (`chat.agentPanel.*`), run
  `npm run i18n:lint`. Chat is one of the migrated surfaces, so no allowlist
  escape hatch here.
- Coexist with `chatSessionsPanelOpen` — no second drawer-state machine; the
  agents section lives inside the panel that flag already governs.
- The panel must gracefully handle **0-1 agents** (the common single-agent
  install): with one agent, show it as a static "you're talking to X" header
  rather than a chooser — never a lonely one-item list pretending to be a menu.
  (Today the whole affordance hides at ≤1; the panel should still communicate
  *who* you're talking to.)
- Preserve keyboard nav + active-checkmark + a11y already in `AgentPicker`.
- Desktop web, mobile web, and the Tauri desktop build all render this — no
  browser-session assumptions; the agent list comes from the API route, which
  already works headless.
- Verify: `npm run typecheck`, `npm run build`, `npm run i18n:lint` clean.

## Acceptance criteria

- With ≥2 allowed agents, opening the chat sidebar shows an Agents section
  above the conversations list (role-filtered — a `member` sees only their
  allowed set), active agent highlighted.
- Clicking an agent starts a new conversation with it; the header identity and
  the panel both reflect the switch; an unrelated open conversation is not
  disturbed until you click.
- Mobile: the header shows a current-agent chip; tapping it opens the drawer to
  the agents section; picking one works identically to desktop.
- With exactly one allowed agent, the panel shows who you're talking to without
  offering a pointless one-item chooser.
- An avatar/color set on an agent in Settings → Agents shows up on that agent's
  panel row and header chip; an agent with none set falls back to a stable
  derived color+initial (never a blank chip).
- typecheck / build / i18n:lint clean.

## Explicitly out of scope (v1)

- Editing agent persona/tools/skills from this panel — that's the Settings
  Agents tab (PRP 10/13); this panel is *selection*, not administration.
- Cross-agent conversation search or a combined timeline (that's the Deck).
- Per-agent unread counts / activity badges — nice, but needs an activity feed
  the chat client doesn't have yet; revisit if wanted.
