# Guide — the concept hub and guided tours

`/guide` teaches two different things, and they are not the same feature:

- **The concept hub** (the page itself): an interactive diagram of the
  product's real loop — Department → Job → Blueprint → Agent → Build →
  Project → Task → Evidence → Live — with a definition panel per concept,
  including the "not to be confused with" disambiguation the taxonomy epic's
  own vocabulary collision made necessary (`docs/AGENT-TAXONOMY.md` §1).
- **Guided tours**: spotlight-and-coach-mark walkthroughs of real UI,
  launched from a journey card on `/guide`, from Settings → General, from
  the keyboard-shortcuts panel (`?`), or via the `?tour=<id>` URL param this
  doc's second half is about.

Both live behind the `guide` module (`src/lib/modules.ts`), which is **on
by default** — unlike `autonomy`, this is a newcomer aid, and the
installation that most needs it is precisely the one nobody has configured
yet. Turning it off hides `/guide` everywhere: nav, page, and the tour
engine itself (`TourHost`/`TourAutoOffer`, both mounted in
`dashboard-shell.tsx`, no-op when the module is off).

## Settings

- **Settings → Módulos → Guía** (owner-only, like every module toggle):
  whether this installation ships the surface at all, and (guide-only knob)
  whether a first-time user gets the dismissible first-run offer
  (`settings.autoStart`, default on).
- **Settings → General → "Guided tours"** (every role): a **per-user**
  toggle, deliberately separate from the module toggle above — one says
  "this installation ships tours," this one says "show them to me."
  Turning it off only stops the unprompted first-run offer; a journey card,
  the keyboard-shortcuts panel, or an explicit `?tour=` link still work.
  The same row can replay any currently-eligible journey and reset
  completion history.

## Operating it as an agent

There is no MCP tool for this surface — the entire contract is one URL
param.

| You want to | Do this |
|---|---|
| Point someone at a guided tour | Link `/guide?tour=<id>` — works from **any** route, not just `/guide`, since the tour engine is mounted app-wide. Valid ids: `automate-a-job`, `talk-to-your-agent`, `connect-an-action` (owner/admin only), `hire-a-blueprint` (owner/admin only, needs the `autonomy` module), `read-the-map` (needs the `autonomy` module), `equip-an-agent` (owner/admin only, agent-mcp-equipment epic). |
| Know if a link will actually do anything | Gating is enforced **client-side**, live, at the moment the param is read — an unknown id is ignored silently, and an id whose journey needs a module that's off or a role the signed-in user doesn't have degrades to the plain page underneath. Neither case throws or shows a broken overlay. |
| Send someone a tour who already turned tours off | Send it anyway — an explicit `?tour=` link is honored even when the per-user "show guided tours" toggle (above) is off. Off means "stop interrupting me," not "never again." |

The param is stripped from the URL (`history.replaceState`, no
re-navigation) the moment it's read, whether or not a tour actually
started — a refresh never re-triggers it, and a bookmark to a stale/invalid
id just opens the page it points to.

## Concepts vs. tours — what each PRP owns

- PRP 01: the module, the route, the hub itself.
- PRP 02: the tour engine (spotlight, coach mark, store, the
  anchor-integrity CI test).
- PRP 03: the first two real journeys.
- PRP 04: every control surface — Settings, the shortcuts panel, the
  first-run offer, `?tour=`.
- PRP 05 (this doc): the remaining two journeys — all four now live — and
  retiring the `__smoke` throwaway tour PRP 02 shipped to prove the engine
  worked before any real content existed.

## Automation, Agent, and Skill vocabulary

An **Automation** starts recurring work at the right time. It targets an
**Agent**, the fleet member that performs the work. A **Skill** is reusable
guidance and approved capabilities that the Agent equips; it guides work but
does not schedule or execute it by itself. The same relationship is the leading
group on **Capabilities**; the Automation concept deep-links to
`/capabilities?tab=automations`.

Connections and Agent Blueprints stay outside this simplified three-step path:
a Connection protects where an approved Action can go, while a Blueprint is a
catalog role that an Agent may declare it covers.

## Connection and Action vocabulary

A **Connection** is the protected, fixed provider destination entered and
reviewed in **Capabilities → Integrations**. An **Action** is the small,
named effect that uses that Connection. A **Skill** is reusable agent guidance
plus an allowed capability set; it can include an already active Action, but it
does not contain a Connection. An **Agent** is the fleet member that can use a
directly granted Action or one supplied through an active equipped Skill.

The planned `connect-an-action` tour is owner/admin-only and begins at the
Connected Actions inventory. Its “Add Connection” step is click-only: it may
open the protected setup form but never writes a provider URL, creates an
Action, sends a test, or activates anything automatically. Member users see
the plain Guide rather than a broken or partially runnable tour.
