# PRP 04: Control surfaces — Settings, sidebar, auto-start, `?tour=`

> **Epic:** Guided Tour (`guided-tour`)
> **Status:** ✅ Implemented (2026-08-07, PR TBD) — typecheck/test/i18n:lint/
> build all green. The manual browser pass in the Verification Plan is
> still open, per the epic's standing verification-gap note.
> **Dependencies:** 01 (module), 02 (engine + progress store), 03 (real
> journeys — auto-start is pointless before there is content worth starting)
> **Ships:** every way a human or an agent turns this on, off, or replays it

**Implementation notes:**

1. **RuntimeStatusPill is fixed top-right, not bottom** (`top-[calc(env(
   safe-area-inset-top,0px)+0.375rem)]`, verified directly) — this PRP's
   own text assumed bottom ("anchored bottom-right above
   RuntimeStatusPill"). `TourAutoOffer` sits at plain `fixed bottom-4
   right-4`; there is no actual collision to design around.
2. **The auto-offer's "Start" button launches `talk-to-your-agent`, not
   the flagship `automate-a-job`.** The latter requires the `autonomy`
   module, which is off by default on every fresh install
   (`src/lib/modules.ts`) — offering it here would immediately refuse to
   start (zero visible steps, `useStartTour`'s own toast) on exactly the
   unconfigured install this first-run offer targets. `talk-to-your-agent`
   has no module prerequisite.
3. **The per-user "Show guided tours" toggle gates only the unprompted
   offer** (`TourAutoOffer`), not `useStartTour`/journey cards/Settings
   Replay/the keyboard-shortcuts panel. The PRP's own text was ambiguous
   ("no coach marks" could be read either way); gating manual launches too
   would make `/guide`'s own journey cards visible-but-non-functional
   whenever the toggle is off, which reads as broken rather than "off."
   Decision: "off" means "stop interrupting me," consistent with the same
   framing already used for `?tour=` in §4.
4. **`mc_tourPrefs` is a separate localStorage key from `mc_tourProgress`**
   (both inside `tour-progress.ts`) — Reset progress must not silently
   flip the per-user toggle back on, and turning tours off must not erase
   completion history.
5. Two i18n keys beyond the PRP's own ~30-key estimate: `guide.settings.
   resetHint` (a one-line explainer next to the Reset button) and `guide.
   settings.resetDone` (the success toast) — both natural companions to
   `resetProgress`/`resetConfirm*` that the original list didn't itemize.

---

## Goal

Wire the four entry points decision 6 selected, plus the `?tour=` param
decision 10 reinstated:

1. **Settings → Módulos → `guide`** — per-installation (already built in PRP
   01; this PRP only verifies it still reads correctly alongside the new
   per-user row).
2. **Settings → General → "Guided tours"** — per-user: on/off, replay, reset.
3. **Sidebar help icon** — the always-available manual door.
4. **First-run auto-start** — fires once, dismissible in one click.
5. **`?tour=<id>`** — agent-launchable and shareable.

## Ground truth (verified 2026-08-07)

- `src/app/(main)/settings/page.tsx` — two tabs, `SettingsTab = 'general' |
  'workspace'`. The **general** tab already contains an appearance row
  (`ThemeToggle`, `:245`), a language row (`Languages` icon, `LanguageSwitcher`,
  `:254–259`), and a keyboard-shortcuts section (`Keyboard`, `:484`). The
  guided-tours row belongs in that same stack, styled like its neighbors.
  `ModulesSection` lives in the **workspace** tab (owner-gated), which is
  where the `guide` module toggle already renders from PRP 01.
- `src/shared/components/SidebarNav.tsx` — PRP 01 added `/guide` to
  `BOTTOM_LINKS`. **The help icon in this PRP is a different affordance**:
  the nav link goes to the hub; this is about launching/replaying. Decide
  between them (§3) rather than shipping two adjacent icons that look
  identical.
- `src/features/guide/lib/tour-progress.ts` (PRP 02) — the
  `TourProgressStore` interface. This PRP is its first real consumer.
- `src/features/guide/stores/tour-store.ts` (PRP 02) — `start(id, steps)`.
- `src/lib/modules.ts` — `guide.settings` is `{}` from PRP 01. **This PRP
  adds `settings.autoStart`.**
- `src/shared/hooks/useModules.ts` — client read of `/api/modules`;
  `moduleState(id)` returns the full `ModuleState` including `settings`.
- `useAskAgent.ts` — the precedent for reading a `?param` on `/chat`
  (`?draft=`) and stripping it. `board/page.tsx` does the same for
  `?project=` with a ref-guard and `window.history.replaceState`. **Copy that
  ref-guard pattern**; without it a re-render restarts the tour.

## Detailed changes

### 1. `settings.autoStart` on the module — `src/lib/modules.ts`

```ts
  guide: { enabled: true, mode: null, settings: { autoStart: true } },
```

Add a reader alongside `getFinanceBaseCurrency()`:

```ts
/**
 * Whether a brand-new user is offered the intro tour unprompted. Separate
 * from the module's `enabled`: an installation can keep /guide available as
 * a reference while never interrupting anyone.
 */
export async function getGuideAutoStart(): Promise<boolean> {
  const { settings } = await getModuleState('guide')
  return settings.autoStart !== false   // absent ⇒ on
}
```

`!== false` rather than `=== true`: an installation whose row predates this
field must not silently lose the behavior.

Expose an `autoStart` checkbox in `ModulesSection.tsx` **only when the module
is enabled** — the same conditional shape the mode select already uses
(`mod.enabled && MODULE_MODES[mod.moduleId] &&`). This is the first
boolean-in-`settings` control that component renders; keep it generic enough
that a second one later does not need a rewrite, but **do not build a
settings-schema system** for one checkbox.

### 2. Settings → General → "Guided tours" row

New component `src/features/guide/components/GuideSettingsSection.tsx`,
rendered in the general tab next to the language row. Three controls:

| Control | Behavior |
|---|---|
| **Show guided tours** (toggle) | Per-user. Off ⇒ no auto-start, no coach marks, hub still reachable. Stored via the progress store's backing (`mc_tourPrefs`). |
| **Replay** (select + button) | Lists journeys where `available: true`, filtered by module/role exactly as the hub cards are. Starts the tour and navigates to its first step's route. |
| **Reset progress** (button) | `TourProgressStore.reset()`. Confirm first — `ModulesSection` already establishes the confirm-before-destructive idiom with `Modal`. |

The per-user toggle is **not** the module toggle and the copy must say so:
one is "this installation ships tours", the other is "show them to me". Two
switches that look the same and mean different things is exactly the
confusion this epic exists to reduce.

Extend `TourProgressStore` rather than adding a parallel store:

```ts
export interface TourProgressStore {
  completed(): Promise<TourId[]>
  markComplete(id: TourId): Promise<void>
  reset(): Promise<void>
  enabled(): Promise<boolean>        // new
  setEnabled(v: boolean): Promise<void>  // new
}
```

Keeping it one interface preserves PRP 02's one-file-swap property for the
eventual account-backed version.

### 3. Sidebar affordance

PRP 01 put `/guide` in `BOTTOM_LINKS`. **Do not add a second icon next to
it.** Instead:

- Keep the nav link as the door to the hub.
- Add tour launching to `KeyboardShortcutsHelp` — it is already the "how do
  I use this thing" surface, already bound to `?` and `Cmd+Opt+S`, and
  already mounted in `DashboardShell`. Add a "Guided tours" group listing
  available journeys with launch buttons.

**Note:** `KeyboardShortcutsHelp.tsx` is in `i18n-lint`'s `ALLOWLIST_FILES`
and has hardcoded English (`SHORTCUT_GROUPS`). Adding translated content to
an allowlisted file is fine, but **do not use the allowlist as cover to add
more hardcoded strings** — the new group goes through `useTranslations`. If
that proves awkward, migrating the whole file is a legitimate small side
task; say so in the status block rather than doing it silently.

### 4. `?tour=<id>` deep link

New `src/features/guide/hooks/useTourParam.ts`, mounted in `TourHost`:

```ts
// Reads ?tour=<id>, validates against the registry, starts it, strips the
// param. Ref-guarded so a re-render can't restart it — same pattern as
// board/page.tsx's ?project= handler and useAskAgent's ?draft=.
```

Rules:

- **Validate the id against the registry.** An unknown `?tour=` is ignored
  silently — do not toast at someone who followed a stale link.
- **Respect gating.** A `?tour=` for a journey whose module is off or whose
  role is wrong does not start; the param is stripped and the user lands on
  the page normally. A link must never produce a broken overlay.
- **Respect the per-user toggle.** If the user turned tours off, an explicit
  `?tour=` link is an explicit request — **honor it**. Off means "stop
  interrupting me", not "never again".
- **Strip via `window.history.replaceState`**, not `router.replace` — same
  reason `board/page.tsx` does: no re-navigation, no scroll reset.
- Works on any route, since `TourHost` is in the shell.

Document the URL shape in `docs/` (§6) so the agent can actually use it.

### 5. First-run auto-start

Fires when **all** of these hold:

1. `guide` module enabled AND `settings.autoStart !== false`;
2. per-user tours enabled;
3. `TourProgressStore.completed()` is empty **and** no dismissal is recorded;
4. `useIsMobile()` is false — **do not ambush a phone user**; the card-stack
   renderer is a fallback, not a first impression;
5. the current route is not `/login`, `/signup`, or `/guide` itself.

It does **not** start a tour directly. It shows a small dismissible prompt
("New here? Take the 3-minute tour" / Start / Not now), anchored bottom-right
above `RuntimeStatusPill`. "Not now" writes a dismissal and never asks again.

Auto-launching a tour on someone's first load without consent is the single
most-complained-about pattern in this category. The owner selected
auto-start; this is auto-*offer*, which delivers the intent without the
ambush. **Flag this deviation in the status block** — it is a deliberate
softening of decision 6, not an oversight.

### 6. Documentation — `docs/GUIDE.md` (new)

Short, and one section is load-bearing:

- What `/guide` is; the concept hub vs. the tours.
- The `guide` module and its `autoStart` setting.
- **"Operating it as an agent"** — the `?tour=<id>` contract, the valid ids,
  and the gating rules, written so the daemon's agents can emit working
  links. Mirror `docs/AUTONOMY-MAP.md`'s section of the same name.

Add the row to `AGENTS.md`'s "How YOU operate each module" table:

| You want to | Do this |
|---|---|
| Point someone at a guided tour | Link `/guide?tour=<id>` — ids in `docs/GUIDE.md`. Gating is enforced client-side; an ineligible link degrades to the plain page |

Also add `/guide` to the surfaces list in `AGENTS.md`'s "Repo map" section.

## i18n keys

~30 keys, both locales.

```
guide.settings.title
guide.settings.subtitle
guide.settings.showTours
guide.settings.showToursHint       // must distinguish from the MODULE toggle
guide.settings.replay
guide.settings.replayPlaceholder
guide.settings.replayCta
guide.settings.resetProgress
guide.settings.resetConfirmTitle
guide.settings.resetConfirmBody
guide.settings.noneAvailable
guide.autoStart.title              // "New here?"
guide.autoStart.body
guide.autoStart.start
guide.autoStart.dismiss            // "Not now"
guide.shortcuts.toursGroup         // KeyboardShortcutsHelp group heading
settings.modules.fieldAutoStart
settings.modules.fieldAutoStartHint
```

## Verification Plan

### Automated

```bash
npm run typecheck
npm run test        # tour-progress.test.ts grows: enabled/setEnabled, dismissal
npm run i18n:lint
npm run build
```

Add unit tests for the auto-start predicate as a **pure function** —
`shouldOfferTour(ctx): boolean` in `src/features/guide/lib/auto-start.ts`,
with all five conditions as explicit inputs. Five booleans ANDed together is
exactly the shape that rots into an un-testable inline conditional; extract
it before that happens. Cover: each condition individually blocking; a
recorded dismissal blocking permanently; mobile blocking.

### Manual (browser required)

1. Settings → General shows the row; toggling off stops auto-offer and coach
   marks; the hub stays reachable.
2. Replay restarts a completed journey from step 1 and navigates correctly.
3. Reset progress asks for confirmation, then re-arms the first-run offer.
4. `/guide?tour=talk-to-your-agent` starts it and the URL comes back clean.
5. `/board?tour=automate-a-job` works from a non-guide route.
6. `?tour=nope` is ignored with no error.
7. `?tour=automate-a-job` with the `autonomy` module **off** → no overlay,
   plain page.
8. `?tour=` honored even with the per-user toggle off (explicit request).
9. Fresh profile → the offer appears once; "Not now" → never again, across
   reloads.
10. Mobile → no auto-offer at all.
11. Settings → Módulos → `guide` → the `autoStart` checkbox appears only
    when enabled.
12. Both themes, both locales.

## Deliberately out of scope for this PRP

- Account-backed preferences. Decision 7 — `localStorage` behind the
  interface. No migration in this epic.
- Analytics on starts/completions. No event pipeline exists for it.
- A second sidebar icon (§3).
- Auto-*starting* a tour without consent (§5) — deliberately softened to
  auto-offer.

## In-scope cleanup

Delete PRP 02's temporary dev-only smoke-tour button from `/guide`.
`?tour=__smoke` replaces it as of §4, and PRP 02 flagged it for removal
here. The `__smoke` journey itself survives until PRP 05.
