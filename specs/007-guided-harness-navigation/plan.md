# Implementation Plan: Guided Capabilities Harness Navigation

**Branch**: feat/007-guided-harness-navigation | **Date**: 2026-08-10 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from specs/007-guided-harness-navigation/spec.md

## Summary

Reframe Capabilities around the approved owner model: **Automations trigger
work → Agents perform it → Skills guide the work**. Split the current flat tab
strip into an Automations-first primary harness group and a separate setup and
access group. Add a bounded first-session orientation with a reduced-motion
equivalent, refine the empty Automations state, and add Automation to the Guide
ontology. This is UI and documentation work only: existing tab ids, routes,
authorization, APIs, and scheduling remain unchanged.

## Technical Context

**Language/Version**: TypeScript 5.7, React 19, Next.js 16 App Router

**Primary Dependencies**: next-intl 4.13, lucide-react, Tailwind CSS 4, Vitest 4

**Storage**: No application data change. A namespaced browser-session flag
records only whether the non-essential orientation has already played; storage
failure safely falls back to in-memory presentation state.

**Testing**: Vitest pure-logic tests in a Node environment, existing Guide
integrity/layout tests, and manual browser accessibility and responsive checks.

**Target Platform**: Web application on supported desktop and mobile browsers.
No Tauri-specific work is in scope.

**Project Type**: Next.js web application using feature folders.

**Performance Goals**: Navigation remains immediately interactive. The
orientation makes no network call, server request, or continuous animation.

**Constraints**: Preserve every existing ?tab= URL and role boundary; support
Spanish and English; respect reduced motion; orientation must never navigate or
perform a write.

**Scale/Scope**: One route, six existing destinations, one small presentation
component, one refined empty state, one Guide concept, two docs, and focused
tests.

## Constitution Check

| Principle | Plan response | Result |
|---|---|---|
| Agent-first architecture | This is explanatory UI only; existing agent and automation contracts remain unchanged. | Pass |
| Single source of truth | No business state or secret is introduced. The session flag is non-authoritative presentation state. | Pass |
| Modular surface isolation | Work remains in existing Capabilities, Cron, and Guide feature folders. | Pass |
| Mandatory bilingual UI | Every changed visible string is added to both locale catalogs. | Pass |
| Type safety and integrity | No migration or schema work; typecheck, tests, i18n lint, build, and diff check are required. | Pass |

**Gate result before research: Pass.** No exception is required.

## Project Structure

### Documentation

~~~text
specs/007-guided-harness-navigation/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   └── capabilities-navigation.md
├── checklists/
│   └── requirements.md
└── tasks.md                  # Created later by speckit-tasks
~~~

### Source Code

~~~text
src/
├── features/
│   ├── capabilities/
│   │   ├── components/
│   │   │   ├── CapabilitiesShell.tsx
│   │   │   └── CapabilitiesHarnessJourney.tsx       # new
│   │   └── types.ts
│   ├── cron/components/
│   │   ├── CronJobList.tsx
│   │   └── AutomationEmptyState.tsx                 # new if extracted
│   └── guide/
│       ├── components/DefinitionPanel.tsx
│       ├── data/concepts.ts
│       ├── lib/concept-icons.ts
│       └── lib/concept-layout.test.ts
├── messages/
│   ├── en.json
│   └── es.json
└── app/globals.css

docs/
├── CAPABILITIES.md
└── GUIDE.md
~~~

**Structure Decision**: Extend the existing feature folders. Keep core
orientation decisions pure and testable without adding a browser component-test
harness. Keep the Automation empty state in the Cron feature, where it already
owns zero-job behavior.

## Phase 0: Research

Research is complete in [research.md](research.md). All decisions are resolved;
no clarification is required before implementation design.

## Phase 1: Design Artifacts

- [data-model.md](data-model.md) documents the UI-only navigation,
  orientation, and Guide entities and confirms no database change.
- [capabilities-navigation.md](contracts/capabilities-navigation.md) defines
  the preserved URL and observable UI contract.
- [quickstart.md](quickstart.md) defines automated and manual validation.

## Implementation Phases

### Phase A — Navigation semantics and copy

1. Export explicit primary and secondary ordered tab groups while retaining one
   complete validation union.
2. Change only the missing or invalid destination fallback to Automations.
3. Render two labelled groups in one navigation landmark. On desktop, primary
   leads left and setup/access aligns right; on narrow screens setup/access
   wraps instead of becoming hidden or clipped.
4. Add bilingual group labels, the persistent harness sentence, and a subtitle
   consistent with the new owner model.

### Phase B — Bounded orientation and empty Automations state

1. Add a pure orientation helper plus a small client presentation component.
   It maps primary selection to a rail stop, plays once per browser session,
   and tolerates unavailable session storage.
2. Reuse the existing SSR-safe reduced-motion media-query pattern. Reduced
   motion receives static selected-stop behavior with no timer.
3. Add only scoped rail and coach styles. The rail, arrows, and moving dot are
   supplementary and absent from the accessibility tree.
4. Replace only CronJobList's zero-configured-jobs generic empty branch with an
   Automation-specific orientation and the unchanged New automation path. Keep
   populated and filtered-zero-result behavior intact.

### Phase C — Guide ontology and documentation

1. Add Automation's concept, icon, route, category, and Automation → Agent
   edge. Adjust deterministic grid coordinates only as needed to avoid overlap.
2. Add bilingual Guide strings and a rendered distinction explaining what
   Automation is not. Preserve Connection → Action and dashed Agent → Blueprint
   relationships.
3. Extend Guide layout and relationship tests.
4. Align docs/CAPABILITIES.md and docs/GUIDE.md with the same owner model.

### Phase D — Verification and completion record

1. Run focused tests, full tests, i18n lint, typecheck, production build, and
   diff check.
2. Execute the quickstart browser matrix. Record inaccessible environment-bound
   checks as unverified; never claim visual/accessibility acceptance from source
   review alone.

## Constitution Check After Design

The design introduces only client presentation state and reuses existing app
boundaries, localization, accessibility infrastructure, and tests. It adds no
database authority, external interface, secret, module, or authorization path.

**Gate result after design: Pass.**

## Complexity Tracking

No constitution violation or additional complexity justification applies.

