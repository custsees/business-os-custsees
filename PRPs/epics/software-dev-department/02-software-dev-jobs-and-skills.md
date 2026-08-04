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

### Always-On Jobs (4 Continuous Background Flows)

| ID | Title (ES) | Archetype | Primary Skill | Frequency / Trigger |
|---|---|---|---|---|
| `software-dev--vulnerability-sentinel` | Escáner Continuo de Vulnerabilidades de Código | Quality | `vulnerability-scanner` | Daily Cron (02:00 AM) |
| `software-dev--dependency-updater` | Actualización Automatizada de Dependencias | Quality | `vulnerability-scanner` | Weekly Cron (Mon 04:00 AM) |
| `software-dev--runtime-error-sentinel` | Monitoreo Activo de Errores y Excepciones | Judgment | `runtime-sentinel` | Event-driven (Webhook / Log Stream) |
| `software-dev--codebase-health-digest` | Ingesta Nocturna de Salud de Código al Cerebro | Strategy | `schema-architect` | Daily Cron (05:00 AM) |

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
