# PRP 03: Journeys 1 & 2 — *Automate your first job* and *Talk to your agent*

> **Epic:** Guided Tour (`guided-tour`)
> **Status:** ✅ Implemented (2026-08-07, PR TBD) — typecheck/test/i18n:lint/
> build all green; both the anchor-existence assertion and the new
> duplicate-anchor assertion were verified to actually fail (temporarily
> renamed/duplicated a `data-tour` attribute, confirmed each broke,
> reverted). The manual browser pass in the Verification Plan is still
> open, per the epic's standing verification-gap note.
> **Dependencies:** 01 (journey cards, `guide` module), 02 (engine, registry,
> anchor test)
> **Ships:** the two journeys that matter most, the `data-tour` anchors they
> need, and the step-gating the engine declared but nothing had exercised yet

**Implementation notes — real findings, not just plan execution:**

1. **`evidence` moved earlier in Journey 1's order.** The PRP's own table put
   it after brief/tasks (step 10). The drawer only opens via `?job=<id>` —
   a real, per-installation id the static tour registry cannot express — so
   once the tour leaves `/autonomia` for `/chat` and `/board` it can never
   legitimately reopen the SAME job's drawer to show the section again.
   Moved `evidence` to right after `blueprint` (before the build fork),
   while the drawer opened by the `open-job` step is still open. Same total
   step count (11 shown), same content, no writes either way.
2. **Journey 2 grew a step, `sessions-toggle`.** `ChatSessions.tsx`
   (nesting `AgentPanel.tsx`) is CLOSED by default
   (`useLayoutStore.chatSessionsPanelOpen`) and only CSS-hidden/`inert`,
   not unmounted — its content exists in the DOM but can't be meaningfully
   spotlit or clicked while closed. Added a step anchored on the real
   toggle button (`chat.sessions-toggle`, new anchor) before the
   agent-picker/sessions steps, the same "click the real element" pattern
   every other `advanceOn:'click'` step in this epic already uses, rather
   than having the engine silently force the drawer open.
3. **`brief` and `tasks` gained `requiresRole: ['owner','admin']`,**
   matching the build fork above them. Both depend causally on that build
   click (`JobDrawer.tsx` wraps `BuildJobButton` in `canEdit &&`) — without
   the gate, a member would land on an empty composer while the step's own
   copy claims it's prefilled.
4. **The tour store's shape changed from PRP 02's sketch.** `visibleSteps`
   is no longer a fixed array frozen at `start()`/`resume()`; the store now
   holds `rawSteps` (full author order) and `next()`/`back()` take a live
   `TourContext` and walk to the next/previous step that actually passes
   it. Reason: `jobHasOpenWork` (the build fork's input) is only knowable
   once `BoardView` mounts and reports it — mid-tour, after the step it
   gates was already authored. A one-time filter at launch would have kept
   BOTH fork steps in a stale snapshot, never just the one that's true.
   `BoardView.tsx` reports it via a new `setJobHasOpenWork` action, reusing
   the same `stateByJobId`/`projects` it already holds (no second
   `useProjects()` call, per this PRP's own instruction).
5. **Handoff drafts are next-intl catalog entries
   (`guide.tours.<id>.handoff.<n>`), not hand-rolled locale-branched TS
   functions like `job-brief.ts`/`task-prompt.ts`.** The PRP's own text
   pointed at both conventions without reconciling them. Those two files
   branch inline specifically because they interpolate per-job data into
   long documents; these drafts are short, static, zero-interpolation
   strings — a plain message is the natural fit, and it's what every other
   `guide.tours.*` string in this epic already is.
6. **`step-visibility.ts` (PRP 02) is deleted**, superseded by
   `step-gating.ts`'s `stepPasses`/`visibleSteps`, which is a strict
   superset (module + role + the new precondition). Keeping both would
   have meant two slightly different gating implementations to keep in
   sync.

---

## Goal

Author the two journeys that carry this epic's value, and prove the engine's
gating fields work against real conditions rather than hypothetical ones.

**Journey 1 — *Automate your first job*.** The loop
`autonomy-build-job-handoff` and `autonomy-task-loop-closure` built and never
announced: Job → Build → Project → Tasks → done → Evidence → Live.

**Journey 2 — *Talk to your agent*.** The product thesis. Ends where every
journey ends: a prefilled handoff.

## Ground truth (verified against the real components, 2026-08-07)

### Journey 1's surfaces

- `src/features/autonomy/components/AutonomyShell.tsx` — rail with
  `RAIL_ITEMS = ['board','map','coverage','blueprints']`, `?view=` state via
  `useAutonomyParams()`.
- `src/features/autonomy/components/board/DepartmentTabs.tsx`,
  `Ladder.tsx`, `LaneRow.tsx`, `JobCard.tsx`, `AlwaysOnBand.tsx`.
- `src/features/autonomy/components/board/JobDrawer.tsx` — `z-[110]`
  (`:151`), the reason the tour layer is `z-[200]`. Contains, in order:
  header (`:161`), scrolling body (`:200`), a linked-artifacts `<section>`
  with a "link" button calling `setIsLinking(true)` (`:346`), the
  `LinkPicker` (`:355`), and — from `autonomy-task-loop-closure` PRP 02 —
  the readiness nudge at `:411`, gated
  `canEdit && !isAlwaysOn && isReady && !nudgeDismissed && !isLinking`.
- `src/features/autonomy/components/board/BuildJobButton.tsx` — **the
  precondition problem, concretely**. It renders one of two shapes:
  - `hasOpenWork` (`project.open_task_count > 0`) → a `<Link>` reading
    `t('viewTasks', { count })` **plus** a secondary `t('rebrief')` button.
  - otherwise → a primary button reading `t('cta')` ("Build this job").

  A step that says "click **Build this job**" is **wrong** on any board where
  that job already has open work. This is not hypothetical; it is the normal
  state after the first run.
- `src/app/(main)/board/page.tsx` — accepts `?project=<id>` and sets
  `filters.projectId` (the same filter the ProjectRail chips drive).
- `src/features/projects/components/ProjectRail.tsx`,
  `src/features/tasks/components/KanbanBoard.tsx`,
  `src/features/tasks/components/TaskDetailPanel.tsx`.

### Journey 2's surfaces

- `src/features/chat/components/ChatPanel.tsx` (composer, message list),
  `AgentPanel.tsx` (agent picker), `ChatSessions.tsx`,
  `CommandPalette.tsx`, `ModelPicker.tsx`, `EffortPicker.tsx`.
- `src/shared/hooks/useAskAgent.ts` — pushes `/chat?draft=<encoded>` after
  clearing `mc_activeChatSessionId`. **Never auto-sends.** Journey 2 must say
  so out loud; users assume a prefilled box will send itself.

### Gating inputs that already exist

- `useModules()` → `isEnabled('autonomy')`. **Default is `false`**
  (`src/lib/modules.ts`), so Journey 1 is unreachable on a fresh clone until
  an owner opts in. PRP 01 already renders that card locked.
- Role: `useAuth()` → `role`. Autonomy writes are owner/admin only
  (server-enforced in `/api/autonomy/*` via `isOwnerOrAdmin()`), so a member
  sees no Build button and no LinkPicker at all.

## Detailed changes

### 1. Step gating — implement what PRP 02 declared

`TourStep.requiresModule` and `.requiresRole` exist in the type. Make
`TourHost` actually filter on them, and add the third field this PRP needs:

```ts
  /**
   * Runtime condition beyond module/role. Evaluated against a context the
   * host supplies; a step whose precondition is false is SKIPPED, not shown
   * broken. See `step-gating.ts`.
   */
  precondition?: PreconditionId
```

New pure module `src/features/guide/lib/step-gating.ts`:

```ts
export interface TourContext {
  moduleEnabled: (m: ModuleId) => boolean
  role: UserRole | null
  /** Journey 1: does the spotlit job already have open tasks? */
  jobHasOpenWork: boolean | null
}

export type PreconditionId = 'job-has-no-open-work' | 'job-has-open-work'

export function visibleSteps(steps: TourStep[], ctx: TourContext): TourStep[]
```

**Unit-test this hard** — it is the epic's defense against a lying tour:

- a step with `requiresModule: 'autonomy'` drops when the module is off;
- a step with `requiresRole: ['owner','admin']` drops for `member`;
- `role: null` (desktop build, no session) drops role-gated steps rather
  than throwing;
- `precondition: 'job-has-no-open-work'` drops when `jobHasOpenWork` is true;
- `jobHasOpenWork: null` (unknown) **keeps** the step — an unknown condition
  must not silently gut a journey;
- filtering is order-preserving and never returns an empty array without the
  caller being able to tell (return `[]` and let the host refuse to start,
  with a toast, rather than opening a zero-step tour).

### 2. The `precondition` fork in Journey 1 — the honest solution

Rather than one step that lies, author **two mutually exclusive steps** on
the same anchor:

| Step id | Precondition | Teaches |
|---|---|---|
| `build-fresh` | `job-has-no-open-work` | "**Build this job** hands the job to your agent as a brief. It files real tasks under a project." |
| `build-existing` | `job-has-open-work` | "This job already has work in flight, so the button now reads **View N tasks**. **Re-brief the agent** is how you add more without duplicating." |

Both point at `data-tour="autonomy.build-action"`. Exactly one survives
`visibleSteps`. The progress rail counts post-filter, so "3 of 7" stays
truthful.

`jobHasOpenWork` comes from the same `ProjectWithCount` the drawer already
holds — `BoardView` lifted `useProjects()` in `autonomy-task-loop-closure`
PRP 02, so the data is present. Thread it into the tour context; **do not add
a second `useProjects()` call** — that epic deliberately reduced it to one
realtime channel per view and the anchor test will not catch a regression
there.

### 3. Journey 1 steps — `automate-a-job`

Ships with `route` on each step so the host navigates. Anchors in §5.

| # | Step id | Route | Anchor | Placement | Advance | Teaches |
|---|---|---|---|---|---|---|
| 1 | `intro` | `/autonomia?view=board` | — | center | none | What this board is: every process, from manual to unattended. Not a task list. |
| 2 | `departments` | | `autonomy.department-tabs` | bottom | click | Work is grouped by department. |
| 3 | `ladder` | | `autonomy.ladder` | right | none | The 4 waves. A job moves rightward as it gets more autonomous. |
| 4 | `always-on` | | `autonomy.always-on-band` | top | none | **The counter-intuitive one.** These stay human on purpose and own no blueprint. |
| 5 | `open-job` | | `autonomy.job-card` | right | click | Opens the drawer. |
| 6 | `blueprint` | | `autonomy.drawer-blueprint` | left | none | The one role that owns this job — links back to the concept hub. |
| 7a | `build-fresh` | | `autonomy.build-action` | left | click | see §2 |
| 7b | `build-existing` | | `autonomy.build-action` | left | click | see §2 |
| 8 | `brief` | `/chat` | `chat.composer` | top | none | **The brief is prefilled, not sent.** Read it, edit it, then send. |
| 9 | `tasks` | `/board` | `board.project-rail` | bottom | none | The agent files real tasks under a project. |
| 10 | `evidence` | `/autonomia?view=board` | `autonomy.drawer-link` | left | none | A job only goes **live** with a link to something real. Self-reported is flagged. |
| 11 | `handoff` | | — | center | none | Or just ask. |

Step 4 (`always-on`) is non-negotiable. `docs/AUTONOMY-MAP.md` and the
`software-dev-department` epic both record that "always-on" was misread as
"runs continuously" when it means "stays human forever" — a misreading that
nearly shipped four invalid catalog entries. If the epic's own authors got it
wrong, a first-time user will.

Step 10 does **not** ask the user to actually link anything (decision 5 — no
writes). It opens the drawer's link section and explains the rule.

### 4. Journey 2 steps — `talk-to-your-agent`

| # | Step id | Route | Anchor | Placement | Advance | Teaches |
|---|---|---|---|---|---|---|
| 1 | `intro` | `/chat` | — | center | none | The UI is a mirror; the agent is the operator. |
| 2 | `composer` | | `chat.composer` | top | none | Plain language. No command syntax. |
| 3 | `agent-picker` | | `chat.agent-picker` | bottom | click | Different agents, different scopes. Links to the hub's `agent` concept. |
| 4 | `sessions` | | `chat.sessions` | right | none | Conversations persist and are searchable. |
| 5 | `drafts` | | `chat.composer` | top | none | Buttons elsewhere prefill this box — **they never send**. |
| 6 | `handoff` | | — | center | none | Three things to try, each a one-click prefill. |

Step 3 carries `requiresRole` only if the agent picker turns out to be
role-gated — **verify against `AgentPanel.tsx` before authoring**;
`src/lib/agent-access.ts` enforces per-role agent access server-side and the
picker may render an empty list rather than hiding.

### 5. `data-tour` anchors to add

Plain string literals only (PRP 02 §8 — the test cannot see through
interpolation).

| Anchor | File |
|---|---|
| `autonomy.department-tabs` | `board/DepartmentTabs.tsx` (root) |
| `autonomy.ladder` | `board/Ladder.tsx` (root) |
| `autonomy.always-on-band` | `board/AlwaysOnBand.tsx` (root) |
| `autonomy.job-card` | `board/JobCard.tsx` — **first card only**; take an `isTourAnchor?: boolean` prop from `LaneRow` rather than stamping every card with a duplicate id |
| `autonomy.drawer-blueprint` | `board/JobDrawer.tsx` — the blueprint `<section>` |
| `autonomy.build-action` | `board/JobDrawer.tsx` — the wrapper **around** `<BuildJobButton/>`, not inside it. The component renders two different shapes; anchoring the container keeps the anchor stable across both. |
| `autonomy.drawer-link` | `board/JobDrawer.tsx` — the linked-artifacts `<section>` at `:340` |
| `chat.composer` | `chat/ChatPanel.tsx` — the composer wrapper |
| `chat.agent-picker` | `chat/AgentPanel.tsx` |
| `chat.sessions` | `chat/ChatSessions.tsx` |
| `board.project-rail` | `projects/ProjectRail.tsx` |

**Duplicate-id hazard.** `data-tour="autonomy.job-card"` on every card in a
165-job board means `querySelector` grabs an arbitrary one. The
`isTourAnchor` prop above is the fix; the PRP 02 test checks *existence*, not
uniqueness. **Add a fourth assertion to `anchors.test.ts`**: no anchor id may
appear in more than one file. That catches the copy-paste case; the
same-file loop case is caught by review and by the prop.

### 6. Handoff endings (decision 10)

Final step of each journey renders CTAs that call `useAskAgent(draft)`.
Drafts are **i18n'd content**, locale-branched like `job-brief.ts` and
`task-prompt.ts` — chat message content, not UI chrome. Follow those files'
existing convention.

Journey 1: *"Which of my processes should I automate first?"*
Journey 2: three chips — *"What can you do for me?"*, *"Create a task: "*,
*"What's on my calendar this week?"*

Clicking navigates to `/chat` with the draft prefilled and **ends the tour as
`'completed'`** — do not leave a coach mark floating over the chat the user
just landed in.

### 7. Flip the journey cards live

`src/features/guide/data/journeys.ts`: `available: true` for
`automate-a-job` and `talk-to-your-agent`. The other two stay `false` until
PRP 05.

## i18n keys

~110 keys, both locales. Journey 1 has 11 steps + fork, Journey 2 has 6.

```
guide.tours.automate-a-job.name
guide.tours.automate-a-job.summary
guide.tours.automate-a-job.steps.<stepId>.title    // × 12 (incl. both forks)
guide.tours.automate-a-job.steps.<stepId>.body     // × 12
guide.tours.automate-a-job.handoff.<n>             // draft strings
guide.tours.talk-to-your-agent.name
guide.tours.talk-to-your-agent.summary
guide.tours.talk-to-your-agent.steps.<stepId>.title // × 6
guide.tours.talk-to-your-agent.steps.<stepId>.body  // × 6
guide.tours.talk-to-your-agent.handoff.<n>          // × 3
```

Spanish first (`es` is `DEFAULT_LOCALE`), then English.

**Body copy discipline:** every step explains a *concept*, not a *click*.
The epic README's rule applies — a step whose body is only "now press this"
should be cut or rewritten. Step 4 (`always-on`) and step 10 (`evidence`) are
the model: both teach a rule the UI cannot show on its own.

## Verification Plan

### Automated

```bash
npm run typecheck
npm run test          # step-gating.test.ts (new), anchors.test.ts (now 4 assertions)
npm run i18n:lint
npm run build
```

`anchors.test.ts` now covers 11 real anchors across 3 features — the first
time it does real work.

### Manual (browser required)

1. `autonomy` module **off**: Journey 1's card is locked, Journey 2 runs
   clean.
2. `autonomy` **on**, a job with **no** tasks: step 7a appears, 7b does not,
   rail reads `.. of 11`.
3. Same job **after** building: 7b appears, 7a does not, and its body
   matches what the button actually says.
4. As `member`: no Build button, and the steps that reference it are gone
   rather than pointing at empty space.
5. Step 8 lands in `/chat` with the composer prefilled and **not sent**.
6. Step 5 opens the drawer and the tour renders **above** it (`z-[200]` vs
   `z-[110]`).
7. Handoff CTA prefills and ends the tour — no orphaned coach mark.
8. Mobile: card stack, route changes still land correctly.
9. Both themes, both locales.

## Deliberately out of scope for this PRP

- *Hire a blueprint* and *Read the map* — PRP 05.
- The `?tour=` param and auto-start — PRP 04. Journeys launch from the
  `/guide` cards only, for now.
- Any write. Step 10 explains the evidence rule; it does not link anything.
- Removing the `__smoke` journey — PRP 05 does that, once four real journeys
  exist.
