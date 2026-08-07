import type { TourDef, TourId } from '../types/tour'

/**
 * The tour registry (guided-tour epic, PRP 02, content added PRP 03).
 *
 * Anchors MUST be written as plain string literals (`anchor: 'sidebar.guide'`),
 * never composed (`` anchor: `sidebar-${x}` ``) — `anchors.test.ts` scans
 * `src/**\/*.tsx` for literal `data-tour="..."` attributes and cannot see
 * through interpolation; an interpolated anchor would silently go
 * unverified instead of failing loudly.
 *
 * Naming convention: `<surface>.<element>`, lowercase, dot-separated — e.g.
 * `autonomy.build-action`, `chat.composer`. The test enforces existence and
 * (PRP 03) that no anchor id appears in more than one file — not naming;
 * keep the convention by review.
 *
 * `__smoke` is throwaway scaffolding so PRP 02 was verifiable standalone.
 * PRP 05 deletes it, along with its i18n keys, once four real journeys make
 * it redundant — do not let it become permanent furniture.
 */
export const TOURS: readonly TourDef[] = [
  {
    id: '__smoke',
    handoff: false,
    steps: [
      // Proves anchoring + flip math against a real, always-present element.
      { id: 'sidebar-chat', anchor: 'sidebar.chat', placement: 'right' },
      // Proves the unanchored/centered path.
      { id: 'intro', anchor: null, placement: 'center' },
      // Proves cross-route navigation + click-to-advance in one step.
      { id: 'sidebar-guide', anchor: 'sidebar.guide', placement: 'right', route: '/guide', advanceOn: 'click' },
    ],
  },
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
    steps: [
      { id: 'intro', anchor: null, placement: 'center', route: '/autonomia?view=board' },
      { id: 'departments', anchor: 'autonomy.department-tabs', placement: 'bottom', advanceOn: 'click', requiresModule: 'autonomy' },
      { id: 'ladder', anchor: 'autonomy.ladder', placement: 'right', requiresModule: 'autonomy' },
      { id: 'always-on', anchor: 'autonomy.always-on-band', placement: 'top', requiresModule: 'autonomy' },
      { id: 'open-job', anchor: 'autonomy.job-card', placement: 'right', advanceOn: 'click', requiresModule: 'autonomy' },
      { id: 'blueprint', anchor: 'autonomy.drawer-blueprint', placement: 'left', requiresModule: 'autonomy' },
      { id: 'evidence', anchor: 'autonomy.drawer-link', placement: 'left', requiresModule: 'autonomy' },
      // The fork (PRP 03 §2): BuildJobButton.tsx renders one of two shapes
      // depending on whether the spotlit job already has open tasks.
      // Exactly one of these survives step-gating.ts's live filtering.
      {
        id: 'build-fresh',
        anchor: 'autonomy.build-action',
        placement: 'left',
        advanceOn: 'click',
        requiresModule: 'autonomy',
        requiresRole: ['owner', 'admin'],
        precondition: 'job-has-no-open-work',
      },
      {
        id: 'build-existing',
        anchor: 'autonomy.build-action',
        placement: 'left',
        advanceOn: 'click',
        requiresModule: 'autonomy',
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
}
