# PRP 02: Software Dev Catalog Content (Jobs, Skills & Archetypes)

> **Epic:** Software Development Department (`software-dev`)  
> **Status:** ✅ Implemented (2026-08-06)  
> **Target Release:** Business OS v2.4  
> **Dependencies:** PRP 01 ([01-catalog-and-types.md](01-catalog-and-types.md))

---

## ✅ Implementation status (2026-08-06)

**Vocabulary**: authored directly against `blueprints[]`/`job.blueprint`
(scalar) — `agent-blueprint-taxonomy` had already shipped when this pass
began, so there was no `skills[]` vocabulary left to rebase from. This
file's own "Core Skills" heading and "Primary Skill" table column are
historical (written pre-rename); read as "blueprint" throughout.

**Always-on jobs: fully redesigned, not patched.** The original 4-job table
(vulnerability-sentinel, dependency-updater, runtime-error-sentinel,
codebase-health-digest) is exactly what this file's own audit box already
flagged as wrong — genuinely automatable, cron-shaped work, not the
"human stays forever" meaning `always_on` has in this catalog. Per that
audit's own instruction, those 4 became **staged Wave 3-4 `autonomous`
jobs** instead (this PRP's own suggestion: "sit naturally beside
`cicd-pipeline-automation` and `rollback-disaster-recovery`" — done,
exactly there). **4 new, genuinely human-edge always-on jobs were authored**
to fill the `alwaysOnPerDepartment: 4` invariant, one per archetype the
audit sketched: product-roadmap-bets (Strategy — what gets built vs.
killed), architecture-tradeoff-calls (Judgment — irreversible-ish technical
bets, including live-incident command, weighed under incomplete
information), code-quality-bar (Quality — the standard every shipped diff
is held to), product-feel-review (Taste — whether a feature actually feels
right, a read no test suite renders). Per invariant 3, always-on jobs carry
only a `name` — `what_it_does`/`replaces`/`why_it_stays_human`/`ladder`/
`how_to_run` are all empty strings, confirmed against a real existing
always-on job's copy shape before authoring (`sales--offer-positioning`)
rather than assumed.

This reclassification changes the job count this PRP's own §Validator table
committed to before the redesign: not 20 staged + 4 always-on (24 total) —
**24 staged + 4 always-on (28 total)**, since the reclassified 4 join the
staged set rather than being swapped in place. `departments`/`jobs`/
`blueprints`/`byAutonomy`/`byPresentation`/`byDepartment`/`deptAutonomy` in
`scripts/validate-autonomy-catalog.mjs`'s `BUSINESS_EXPECTED` were all
raised to the real, computed final numbers (28 jobs/department: 13
autonomous, 10 assisted, 5 manual — the 5 manual being the 4 always-on jobs
plus one deliberately-manual staged job, `agent-capability-publishing`,
whose own `why_it_stays_human` explains the call) — computed from the
actual authored content via a throwaway script and `validate:autonomy`'s
own output, not hand-arithmetic.

**12 blueprints**, unchanged ids from this file's original list — the 4
reclassified jobs' "Primary Skill" assignments already pointed at blueprints
already in that list (`vulnerability-scanner` ×2, `runtime-sentinel`,
`schema-architect`), so no 13th blueprint was needed.

**Provenance**: confirmed by running the validator, not just by reading the
guard's source (this PRP's own instruction) — `checkProvenance` skips any
id absent from the SkillTree reference's job/skill maps, and every
`software-dev--*`/blueprint id is absent by construction (the department
doesn't exist in that source). Provenance check: OK, 0 issues, no
special-casing needed.

**Content authored via a throwaway generation script**, not ~300 individual
edits — the volume (24 jobs × 2 locales × up to 5 prose fields, 12
blueprints × 2 locales × 3 fields) made hand-editing JSON impractical;
the script read the real catalog/copy files, appended the new content, and
wrote them back once, verified against `validate-autonomy-catalog.mjs`
before being discarded (not committed — this repo has no other generation
scripts checked in for prior departments either).

Coverage: 193/193 jobs, 90/90 blueprints, 100% both locales, both with and
without `AUTONOMY_REQUIRE_FULL_COVERAGE=1`.

Verified: `npm run typecheck`, `npm run test` (including a new data-layer
smoke test, `src/features/autonomy/data/index.test.ts`, exercising the real
`buildCatalog()` accessor chain end to end against this content — not just
raw JSON shape), `npm run i18n:lint`, `npm run validate:autonomy`,
`npm run build` — all green.

## Goal

Populate `catalog.json`, `copy.es.json`, and `copy.en.json` with a complete software development autonomy catalog containing **20 Staged Jobs**, **4 Always-On Jobs**, **12 Core Skills**, and archetypes mapped across Wave 1 to Wave 4.

---

## Catalog Structure & Mapping

### Staged Jobs (20 Total)

| ID | Title (ES) | Wave | Archetype | Primary Skill |
|---|---|---|---|---|
| `software-dev--architecture-spec` | Especificación de Arquitectura y ADRs | 1 | Strategy | `schema-architect` |
| `software-dev--repo-scaffolding` | Estructuración y Configuración de Repositorio | 1 | Quality | `repo-scaffolder` |
| `software-dev--schema-api-design` | Diseño de Esquemas de BD y Contratos API | 1 | Judgment | `api-contract-builder` |
| `software-dev--dependency-policy` | Política de Dependencias y Licencias | 1 | Quality | `vulnerability-scanner` |
| `software-dev--technical-documentation` | Documentación Técnica e Ingestión al Cerebro | 1 | Taste | `schema-architect` |
| `software-dev--feature-scaffolding` | Andamiaje de Nuevas Funcionalidades | 2 | Quality | `feature-builder` |
| `software-dev--ui-design-system` | Componentes de Interfaz y Sistema de Diseño | 2 | Taste | `ui-component-engineer` |
| `software-dev--db-migrations` | Migraciones de Base de Datos y Políticas RLS | 2 | Judgment | `db-migrator` |
| `software-dev--api-route-authoring` | Implementación de Rutas API y Middleware | 2 | Quality | `api-contract-builder` |
| `software-dev--mcp-tool-integration` | Desarrollo e Integración de Herramientas MCP | 2 | Strategy | `feature-builder` |
| `software-dev--unit-integration-tests` | Automatización de Pruebas Unitarias e Integración | 3 | Quality | `test-automator` |
| `software-dev--code-review-gate` | Auditoría de Código y Pull Request Reviews | 3 | Judgment | `code-reviewer` |
| `software-dev--performance-optimization` | Optimización de Rendimiento y Memoria | 3 | Quality | `code-reviewer` |
| `software-dev--e2e-user-flow-testing` | Pruebas E2E de Flujos Críticos de Usuario | 3 | Quality | `test-automator` |
| `software-dev--refactoring-engine` | Refactorización Continua y Limpieza de Deuda | 3 | Judgment | `code-reviewer` |
| `software-dev--cicd-pipeline-automation` | Pipeline de Integración y Despliegue Continuo | 4 | Strategy | `ci-cd-architect` |
| `software-dev--multi-env-deployment` | Despliegue Multi-Entorno (Staging / Prod) | 4 | Strategy | `deployment-manager` |
| `software-dev--zero-downtime-migrations` | Ejecución de Migraciones de Cero Inactividad | 4 | Judgment | `db-migrator` |
| `software-dev--rollback-disaster-recovery` | Automatización de Rollbacks y Recuperación | 4 | Strategy | `deployment-manager` |
| `software-dev--agent-capability-publishing` | Publicación de Habilidades y Herramientas Agénticas | 4 | Strategy | `feature-builder` |

---

### Always-On Jobs — ⚠️ THE TABLE BELOW IS WRONG, REDESIGN REQUIRED

**`always_on` in this catalog does not mean "runs continuously." It means
"stays human forever."** The four jobs below invert that meaning and would be
rejected by the validator on two of its three always-on rules.

`docs/AUTONOMY-MAP.md:35` defines it:

> **Always-on jobs** are continuous flows — the **"human edge" jobs that stay
> manual on purpose** (business: Strategy/Relationships/Quality/Judgment/Taste;
> family: Care/Judgment/Memory/Values/Presence).

Confirmed by the data: all 28 always-on jobs in *each* existing catalog are
`autonomy: manual` with an empty `skills[]`, without exception. And
`scripts/validate-autonomy-catalog.mjs:143-153` enforces three hard rules on
every always-on job:

| Rule | Requirement | The table below |
|---|---|---|
| `always-on-autonomy` | `autonomy` must be `'manual'` | ❌ these are cron-driven automations — `autonomous` by nature |
| `always-on-nonempty-skills` | `skills[]` must be **empty** | ❌ all four assign a Primary Skill |
| `always-on-archetype` | `archetype` must be non-null | ✅ passes |

A nightly vulnerability scanner is the *most* automatable job imaginable — it
is the opposite of human-edge work. **These four belong as staged Wave 3–4
`autonomous` jobs**, moved up into the staged table, where they'd sit
naturally beside `cicd-pipeline-automation` and `rollback-disaster-recovery`.

The department still needs **4 genuine always-on jobs** to match the
`alwaysOnPerDepartment: 4` invariant every other department satisfies. They
must be the software work a human never hands over — the judgment calls, not
the cron jobs. Sketches, for whoever authors this (a content decision, not
settled here): deciding *what* to build and what to kill; architectural bets
with multi-year consequences; setting the code-quality bar the agents are held
to; owning the call during a live incident. Map them to Strategy / Judgment /
Quality / Taste, give each an empty `skills[]`, and mark them `manual`.

<details>
<summary>Original (incorrect) table, kept for reference</summary>

| ID | Title (ES) | Archetype | Primary Skill | Frequency / Trigger |
|---|---|---|---|---|
| `software-dev--vulnerability-sentinel` | Escáner Continuo de Vulnerabilidades de Código | Quality | `vulnerability-scanner` | Daily Cron (02:00 AM) |
| `software-dev--dependency-updater` | Actualización Automatizada de Dependencias | Quality | `vulnerability-scanner` | Weekly Cron (Mon 04:00 AM) |
| `software-dev--runtime-error-sentinel` | Monitoreo Activo de Errores y Excepciones | Judgment | `runtime-sentinel` | Event-driven (Webhook / Log Stream) |
| `software-dev--codebase-health-digest` | Ingesta Nocturna de Salud de Código al Cerebro | Strategy | `schema-architect` | Daily Cron (05:00 AM) |

</details>

---

### Core Skills (12 Skills)

```json
[
  "repo-scaffolder",
  "schema-architect",
  "feature-builder",
  "ui-component-engineer",
  "db-migrator",
  "api-contract-builder",
  "test-automator",
  "code-reviewer",
  "ci-cd-architect",
  "deployment-manager",
  "vulnerability-scanner",
  "runtime-sentinel"
]
```

Each skill includes complete bilingual metadata in `copy.es.json` and `copy.en.json`, specifying:
- `name`: Human-readable skill name.
- `sub`: Clear 1-sentence description of the skill capability.
- `how_it_works`: Explanation of agent execution and inputs.
- `replaces`: Legacy manual engineering labor replaced by the AI skill.

---

## Validator — every frozen count this PRP breaks

`scripts/validate-autonomy-catalog.mjs`'s `BUSINESS_EXPECTED` (line 53) is a
frozen regression guard, and **CI runs it with
`AUTONOMY_REQUIRE_FULL_COVERAGE=1`**. Adding a department with 24 jobs and 12
skills trips essentially all of it. Every one of these must be updated in the
same PR, with the final authored numbers:

| Key | Today | Notes |
|---|---|---|
| `departments` | 7 → 8 | raised by PRP 01 |
| `jobs` | 165 → 189 | +20 staged, +4 always-on |
| `skills` | 78 → 90 | +12 |
| `byDepartment` | add `'software-dev': 24` | |
| `byPresentation` | `staged 137→157`, `always_on 28→32` | |
| `byAutonomy` | recount all three | depends on the always-on redesign above |
| `deptAutonomy` | add a `'software-dev'` entry | per-wave autonomy split |
| `alwaysOnPerDepartment: 4` | unchanged | the new department must supply exactly 4 |

**Provenance.** `checkProvenance` compares each catalog skill's copy against
the SkillTree source (`docs/skilltree-reference/`) to catch copy-pasted prose.
The 12 new skills have no source entry. The established precedent is
`autonomy-family-mode`'s D9 — `provenanceSource: null` for a catalog with no
upstream (line 111). Software-dev is a *partial* case: the business catalog
keeps its source, but these 12 ids aren't in it. Confirm `checkProvenance`
skips ids absent from `sourceSkillById` rather than erroring, and if it
doesn't, that's a one-line guard, not a reason to weaken the check for the
other 78.

Run `npm run validate:autonomy` after each batch — it names the failing
assertion, which is much faster to act on than a red build.

---

## Verification Plan

### Automated Tests
- Validate JSON syntax in `catalog.json`, `copy.es.json`, and `copy.en.json`.
- Run catalog integrity check:
  ```bash
  npm run typecheck
  ```

### Manual Verification
- Open `/autonomia?dept=software-dev` in browser.
- Verify all 4 stage lanes (Cimientos, Captura, Escala, Autonomía) render 5 cards each.
- Scroll to bottom and verify `AlwaysOnBand` displays 4 continuous flows with indigo badges.
- Open `/capabilities?view=skills` and verify filtering by "Desarrollo de Software" displays the 12 software dev skills.
