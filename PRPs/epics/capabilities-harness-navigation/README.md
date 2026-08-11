# EPIC: Capabilities Harness Navigation (`capabilities-harness-navigation`)

> **Status:** Implemented on feature branch `feat/007-guided-harness-navigation`
> (2026-08-10), pending live browser and first-use validation. Focused tests,
> typecheck, and i18n lint passed; the full test command and production build
> exceeded their bounded execution windows without output and are not claimed
> as passed. The owner
> selected visual direction **3 — Progressive onboarding**: the page itself
> teaches the harness with a subtle moving pointer, a three-step explanation,
> and an Automations-first empty/onboarding state.

## Goal

Make Capabilities explain the product's operating model before asking a
non-technical owner to configure its details:

```text
Automations trigger work → Agents perform it → Skills guide the work
```

The three operating surfaces appear first and together. Integrations, MCP,
and Credentials remain reachable in the same navigation bar, but are visibly
separate because they are setup/access surfaces rather than steps in the work
flow.

## Scope

1. [01-guided-harness-navigation.md](01-guided-harness-navigation.md) — the
   complete app, Guide, documentation, accessibility, responsive, and test
   work package.

## Fixed decisions

- **Primary order:** Automations, Agents, Skills.
- **Secondary order:** Integrations, MCP, Credentials, separated on the far
  right on desktop by flexible space and a divider; they do not become steps
  in the harness story.
- **Default landing tab:** `Automations`; deep links for every existing tab
  remain stable.
- **Chosen presentation:** mockup 3's progressive onboarding. The pointer is
  instructional and bounded, never a continuously moving decoration.
- **Accessible equivalent:** the sentence describing the flow is always real
  visible text; the moving dot is supplementary and is disabled for
  `prefers-reduced-motion`.
- **Guide truth:** add Automation to the Guide ontology and connect it to
  Agent; retain the existing Agent → Skill and Skill → Action relationships.

## Out of scope

- Changing cron scheduling, agent runtime behavior, skill resolution, access
  control, or any capability's API.
- Replacing the existing four guided tours with a new cross-application tour.
  This epic improves durable page-level orientation and the Guide concept hub;
  a larger journey is a separate product decision.
- Treating Integrations, MCP, or Credentials as a required prerequisite for
  every automation. They remain independent configuration surfaces.
