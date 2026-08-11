# Data Model: Guided Capabilities Harness Navigation

This feature has no database records, API resources, or privileged state. It
defines presentation and documentation models only.

## Capability navigation configuration

| Field | Meaning | Rules |
|---|---|---|
| Tab id | Stable destination identifier | Existing six ids are retained. |
| Group | Primary harness or setup/access | Every tab belongs to exactly one group. |
| Order | Display order within its group | Primary is Automations, Agents, Skills; secondary is Integrations, MCP, Credentials. |
| Default | Destination when none is valid | Automations only. |

The full tab set is the union of both groups. Explicit destinations remain
compatible and do not bypass authorization.

## Harness orientation state

| Field | Meaning | Rules |
|---|---|---|
| Intro eligibility | Whether first-session orientation may play | Before the remembered session flag, or once for the current mount when storage is unavailable, and only when reduced motion is not preferred. |
| Current stop | Automation, Agent, or Skill | Primary tabs only. |
| Phase | Intro or resting | Intro ends once; resting follows user primary selection. |
| Session flag | Whether intro was shown this browser session | Presentation-only; when unavailable, an in-memory mount flag replaces it and cannot block UI. |
| Reduced motion | User preference | Immediately forces static resting state. |

~~~text
fresh eligible visit → Automation → Agent → Skill → resting
primary selection → resting at selected stop
reduced motion → resting at selected stop
storage unavailable → one intro for current mount → resting
~~~

No transition changes route, content, focus, or authorization.

## Automations onboarding state

| State | Display |
|---|---|
| Loading, offline, or error | Existing Cron feature behavior |
| No configured automations | Three-step orientation plus existing authorized creation action |
| Configured automations | Existing summary, filters, and job cards |
| No filter result | Existing generic no-results behavior |

## Guide relationships

| Concept | Destination | Required relationship |
|---|---|---|
| Automation | Automations | Flows to Agent |
| Agent | Agents | Flows to Skill; keeps Blueprint declaration |
| Skill | Skills | Flows to Action |
| Connection | Integrations | Continues to back Action |
| Action | Integrations | Continues to represent approved outcome |
