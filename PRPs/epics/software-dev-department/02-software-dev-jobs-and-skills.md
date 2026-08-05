# PRP 02: Software Dev Catalog Content (Jobs, Skills & Archetypes)

> **Epic:** Software Development Department (`software-dev`)  
> **Status:** Proposed Blueprint  
> **Target Release:** Business OS v2.4  
> **Dependencies:** PRP 01 ([01-catalog-and-types.md](file:///c:/repos/business-os-pedrod2g/PRPs/epics/software-dev-department/01-catalog-and-types.md))

---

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
