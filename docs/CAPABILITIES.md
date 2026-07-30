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

## Tabs

| Tab | What it is | Real or placeholder? |
|---|---|---|
| **Integrations** | Channel/app integrations — Google Calendar, Web Push, Local Events, Telegram, Todoist, plus a backlog grid | Real (5) + backlog (6, clearly marked) |
| **Skills** | Catalog of every skill in `daemon/skills/`, searchable/filterable, opens the full `SKILL.md` guide | Real, **read-only** |
| **Agents** | Your fleet — create/edit/disable, persona, model, effort, tools, skills, delegation | Real, full CRUD |
| **MCP** | What MCP is, and that connecting *external* servers isn't built yet | Honest placeholder |
| **Automations** | Every cron job — create/edit/pause/resume/run-now | Real, full CRUD |
| **Credentials** | Every env var that turns a feature on, and whether it's set — never the value | Real, read-only |

### The rule every tab follows

**A card with an action button must do something today.** The Integrations
backlog (Gmail, Slack, WhatsApp, Drive, Notion, Shopify) is dimmed, carries a
"coming soon" badge, and has no button — a grey "Connect" that silently does
nothing reads as broken, not unbuilt. Same idea drives the MCP tab: it says
plainly that external servers aren't supported, rather than showing an empty
form that goes nowhere.

## Skills — still read-only, and says so

Moved verbatim from `/deck`'s old Skills view — same cards, same detail
modal, same data source (`/api/deck/overview` → daemon `GET /deck/inventory`,
untouched by this PRP). Skills are files on the daemon's disk
(`daemon/skills/<name>/{skill.json,SKILL.md}`); there's no write path here
and this PRP didn't build one. The tab says as much, because a catalog with
no edit button and no explanation reads as a broken feature, not a design
choice.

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
calendar, and finances. **What doesn't exist is a way to add *external* MCP
servers** — registering a third-party server, scoping its tools to specific
agents, managing its credentials. The tab says both halves of that sentence:
what already works, and what's still a placeholder. Saying only the second
half would read as "this installation has no MCP at all," which isn't true.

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

- **No external MCP server management.** The tab is a placeholder; building
  this is a separate, materially larger PRP (registry, per-agent scoping,
  credential storage for third-party servers).
- **No editable secrets.** Credentials is status-only. Making it editable
  needs encryption at rest, rotation, and both app and daemon reading from a
  new store instead of `.env` — a security-architecture change, not a
  screen.
- **No new integrations actually built.** The backlog cards are exactly
  that — backlog, zero integration code behind them.
