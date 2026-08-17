import type { TourDef, TourId } from '../types/tour'

/**
 * The tour registry (guided-tour epic, PRP 02, content added PRPs 03/05).
 *
 * Anchors MUST be written as plain string literals (`anchor: 'sidebar.guide'`),
 * never composed (`` anchor: `sidebar-${x}` ``) — `anchors.test.ts` scans
 * `src/**\/*.tsx` for literal `data-tour="..."` attributes and cannot see
 * through interpolation; an interpolated anchor would silently go
 * unverified instead of failing loudly.
 *
 * Naming convention: `<surface>.<element>`, lowercase, dot-separated — e.g.
 * `autonomy.build-action`, `blueprints.hire`, `map.job-node`. The test
 * enforces existence and that no anchor id appears in more than one file —
 * not naming; keep the convention by review.
 *
 * All four journeys the epic promised are here as of PRP 05. The `__smoke`
 * throwaway tour PRP 02 shipped to prove the engine worked before any real
 * content existed is gone — confirmed redundant first: every engine path it
 * covered (anchored, unanchored, cross-route, click-to-advance) is now
 * exercised by these four for real.
 */
export const TOURS: readonly TourDef[] = [
  {
    // Journey 1 (PRP 03): Job → Build → Project → Tasks → done → Evidence →
    // Live, the loop autonomy-build-job-handoff and autonomy-task-loop-closure
    // built and never announced.
    //
    // Reordered from the PRP's own table: "evidence" moves to right after
    // "blueprint" (before the build fork), not after brief/tasks. The
    // drawer only opens via `?job=<id>` — a real, per-installation id the
    // static registry cannot express — so once the tour leaves /autonomia
    // for /chat and /board it can never legitimately reopen the SAME job's
    // drawer to show the evidence section again. Since step 'evidence' is
    // pure explanation (decision 5 — it does not link anything, same as
    // before), moving it earlier costs nothing and avoids the dead end.
    id: 'automate-a-job',
    handoff: true,
    requiresModule: 'autonomy',
    steps: [
      { id: 'intro', anchor: null, placement: 'center', route: '/autonomia?view=board' },
      { id: 'departments', anchor: 'autonomy.department-tabs', placement: 'bottom', advanceOn: 'click' },
      { id: 'ladder', anchor: 'autonomy.ladder', placement: 'right' },
      { id: 'always-on', anchor: 'autonomy.always-on-band', placement: 'top' },
      { id: 'open-job', anchor: 'autonomy.job-card', placement: 'right', advanceOn: 'click' },
      { id: 'blueprint', anchor: 'autonomy.drawer-blueprint', placement: 'left' },
      { id: 'evidence', anchor: 'autonomy.drawer-link', placement: 'left' },
      // The fork (PRP 03 §2): BuildJobButton.tsx renders one of two shapes
      // depending on whether the spotlit job already has open tasks.
      // Exactly one of these survives step-gating.ts's live filtering.
      {
        id: 'build-fresh',
        anchor: 'autonomy.build-action',
        placement: 'left',
        advanceOn: 'click',
        requiresRole: ['owner', 'admin'],
        precondition: 'job-has-no-open-work',
      },
      {
        id: 'build-existing',
        anchor: 'autonomy.build-action',
        placement: 'left',
        advanceOn: 'click',
        requiresRole: ['owner', 'admin'],
        precondition: 'job-has-open-work',
      },
      // Both depend causally on the build click above — a member never sees
      // that button (JobDrawer.tsx wraps it in `canEdit &&`), so without
      // this gate they'd land on an EMPTY composer while the step's own
      // copy claims it's prefilled. Same role list as the fork itself.
      { id: 'brief', anchor: 'chat.composer', placement: 'top', route: '/chat', requiresRole: ['owner', 'admin'] },
      { id: 'tasks', anchor: 'board.project-rail', placement: 'bottom', route: '/board', requiresRole: ['owner', 'admin'] },
      { id: 'handoff', anchor: null, placement: 'center' },
    ],
  },
  {
    // A read-only orientation to the protected setup flow. The only
    // click-to-advance step opens the form; it never submits it or writes a
    // Connection. The owner/admin completes every real review step later.
    id: 'connect-an-action',
    handoff: true,
    requiresRole: ['owner', 'admin'],
    steps: [
      { id: 'intro', anchor: null, placement: 'center', route: '/capabilities?tab=integrations' },
      { id: 'inventory', anchor: 'integrations.connected-actions', placement: 'bottom' },
      { id: 'add', anchor: 'integrations.add-connected-action', placement: 'left', advanceOn: 'click' },
      { id: 'setup', anchor: 'integrations.action-setup', placement: 'top' },
      { id: 'handoff', anchor: null, placement: 'center' },
    ],
  },
  {
    // Journey 2 (PRP 03): the product thesis. Ends where every journey ends
    // — a prefilled handoff (decision 10).
    //
    // Grew one step beyond the PRP's own 6-step sketch: the sessions/agent
    // panel (ChatSessions.tsx, nesting AgentPanel.tsx) is CLOSED by default
    // (useLayoutStore's chatSessionsPanelOpen) and only CSS-hidden, not
    // unmounted — its content exists in the DOM but is `inert` and
    // off-screen/zero-width until opened. `chat.agent-picker` and
    // `chat.sessions` can't be meaningfully spotlit (or clicked) while
    // closed, so 'sessions-toggle' teaches the real toggle button first,
    // exactly the same "click the real element" pattern every other
    // advanceOn:'click' step in this epic already uses.
    id: 'talk-to-your-agent',
    handoff: true,
    steps: [
      { id: 'intro', anchor: null, placement: 'center', route: '/chat' },
      { id: 'composer', anchor: 'chat.composer', placement: 'top' },
      { id: 'sessions-toggle', anchor: 'chat.sessions-toggle', placement: 'bottom', advanceOn: 'click' },
      { id: 'agent-picker', anchor: 'chat.agent-picker', placement: 'right' },
      { id: 'sessions', anchor: 'chat.sessions', placement: 'right' },
      { id: 'drafts', anchor: 'chat.composer', placement: 'top' },
      { id: 'handoff', anchor: null, placement: 'center' },
    ],
  },
  {
    // Journey 3 (PRP 05): the agent-blueprint-hiring-flow payoff — an open
    // Agent Blueprint becomes a real draft agent in one click.
    //
    // Gated at the TOUR level (requiresModule/requiresRole below), not
    // per-step: every step needs the same module+role, and — unlike the
    // journey card on /guide, which JourneyDef.requiresRole already hides
    // for a member — a bare `?tour=hire-a-blueprint` link has no card to
    // hide behind. Whole-tour gating is what actually stops that bypass.
    id: 'hire-a-blueprint',
    handoff: true,
    requiresModule: 'autonomy',
    requiresRole: ['owner', 'admin'],
    steps: [
      { id: 'intro', anchor: null, placement: 'center', route: '/autonomia?view=blueprints' },
      { id: 'catalog', anchor: 'blueprints.grid', placement: 'top' },
      { id: 'coverage', anchor: 'blueprints.coverage-badge', placement: 'bottom' },
      { id: 'open', anchor: 'blueprints.card', placement: 'right', advanceOn: 'click' },
      { id: 'jobs', anchor: 'blueprints.drawer-jobs', placement: 'left' },
      // Real write, performed by the USER's click, not the tour (decision
      // 5 draws that line: the tour may spotlight a button the human
      // chooses to press, it may never cause the write itself — same as
      // BuildJobButton in journey 1). The step body must say plainly that
      // a draft agent will be created and stays inactive; advancing
      // silently past a real mutation is how a tour tricks someone.
      { id: 'hire', anchor: 'blueprints.hire', placement: 'left', advanceOn: 'click' },
      { id: 'review', anchor: 'agents.review-screen', placement: 'center', route: '/capabilities?tab=agents' },
      { id: 'handoff', anchor: null, placement: 'center' },
    ],
  },
  {
    // Journey 4 (PRP 05): the radial wheel — how to read it, and what its
    // two states (sky/fan) mean. Every role — the map is read-only.
    id: 'read-the-map',
    handoff: true,
    requiresModule: 'autonomy',
    steps: [
      { id: 'intro', anchor: null, placement: 'center', route: '/autonomia?view=map' },
      { id: 'spokes', anchor: 'map.sky', placement: 'right' },
      // Steps 2 and 3 legitimately share one anchor with different
      // placements — different regions of the SAME sky canvas, not two
      // things needing separate sub-anchors.
      { id: 'rings', anchor: 'map.sky', placement: 'left' },
      { id: 'dive', anchor: 'map.department-hub', placement: 'bottom', advanceOn: 'click' },
      { id: 'fan', anchor: 'map.fan', placement: 'top' },
      // The load-bearing step: the map and the board are not two features.
      { id: 'job', anchor: 'map.job-node', placement: 'right', advanceOn: 'click' },
      { id: 'rise', anchor: 'map.rise', placement: 'bottom' },
      { id: 'handoff', anchor: null, placement: 'center' },
    ],
  },
  {
    // Journey 5 (agent-mcp-equipment PRP 06): the create-agent flow's
    // equipment picker — which MCP connections and which specific tools
    // one agent gets. Read-only orientation like connect-an-action: opens
    // the real create form and spotlights the real picker, but never
    // clicks "Create" — that needs a name/id the tour cannot fill in for
    // the human, and a disabled button is not a legitimate final step.
    // Owner/admin only: agent creation lives entirely behind that gate.
    id: 'equip-an-agent',
    handoff: true,
    requiresRole: ['owner', 'admin'],
    steps: [
      { id: 'intro', anchor: null, placement: 'center', route: '/capabilities?tab=agents' },
      { id: 'open', anchor: 'agents.new-agent', placement: 'left', advanceOn: 'click' },
      { id: 'picker', anchor: 'agents.equipment-picker', placement: 'top' },
      { id: 'handoff', anchor: null, placement: 'center' },
    ],
  },
]

export function getTour(id: TourId): TourDef | undefined {
  return TOURS.find((tour) => tour.id === id)
}

/** Type guard for untrusted input — the `?tour=` deep link (PRP 04) reads a
 * plain string off the URL, which needs narrowing before it can be passed
 * anywhere that expects a real TourId. */
export function isTourId(id: string): id is TourId {
  return TOURS.some((tour) => tour.id === id)
}

/** Which i18n keys under `guide.tours.<tourId>.handoff.*` back the
 * prefilled-draft CTAs a `handoff: true` tour's last step renders
 * (decision 10) — see HandoffChips.tsx. Static, short, zero-interpolation
 * strings: a plain next-intl message is the natural fit here, unlike
 * job-brief.ts/task-prompt.ts's hand-built locale branching, which exists
 * specifically to interpolate per-job data these drafts never need. */
export const HANDOFF_DRAFT_KEYS: Partial<Record<TourId, readonly string[]>> = {
  'automate-a-job': ['draft'],
  'talk-to-your-agent': ['capabilities', 'createTask', 'calendar'],
  'connect-an-action': ['draft'],
  'hire-a-blueprint': ['draft'],
  'read-the-map': ['draft'],
  'equip-an-agent': ['draft'],
}
