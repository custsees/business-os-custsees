<!--
Sync Impact Report:
- Version change: v1.0.0 -> v1.1.0
- Modified principle:
  - II. Single Source of Truth & Explicit Operational State — renamed the
    former Stateless Business Layer principle and documented the
    repository's existing, tightly scoped daemon operational-state exceptions
    while preserving Supabase authority for application business records.
- Added sections: None
- Removed sections: None
- Templates requiring follow-up: None
- Follow-up TODOs: None
-->

# Business OS Constitution

## Core Principles

### I. Agent-First Architecture (UI is a Mirror, Agent is Operator)
The UI serves as a visual mirror of system state, while AI agents act as the primary operators. Work, actions, and state transitions MUST be executable via API contracts (`POST /api/openclaw/action`, background daemons, and tool endpoints) without requiring manual UI interactions.

### II. Single Source of Truth & Explicit Operational State
Supabase is the single authoritative source of truth for application business records. Existing daemon-owned operational stores explicitly documented by the repository—SDK transcripts, chat-key/session mappings, and cron scheduler configuration—MAY remain local only when no competing Supabase record claims authority over the same state. Supabase references to daemon-owned operational state MUST be provenance only, and synchronization failures MUST be reported honestly. Connection secrets and Action definitions MUST NOT be stored in daemon-local state. Browser sessions operate via RLS-limited anonymous clients, while privileged server tasks MUST utilize `createServiceClient()`.

### III. Modular Surface Isolation & White-Label Extensibility
Features MUST be encapsulated inside `src/features/<name>/` and exposed cleanly via API contracts. Installations toggle surfaces via `installation_modules`. Uninstalled or disabled modules MUST respond with HTTP `404` (absent), never `403` (forbidden), ensuring seamless white-label customization.

### IV. Mandatory Bilingual UI (i18n)
All user-facing UI elements MUST support bilingual localization (`es` default, `en` secondary) through `next-intl`. UI strings MUST NEVER be hardcoded as raw text in JSX components and MUST be managed via `src/messages/{es,en}.json`.

### V. Strict Type Safety & Append-Only Database Integrity
TypeScript strict mode is strictly enforced with zero tolerance for unverified `any` types. All database migrations MUST be append-only, idempotent (`IF NOT EXISTS`), and forward-compatible. Changes MUST pass static type checks (`npm run typecheck`) and production build verification (`npm run build`).

## Technical & Architectural Constraints

The application relies on Next.js (App Router), Supabase, Tailwind CSS v4, and optional Tauri desktop packaging.
- **Client-Side Boundaries**: Desktop and mobile client builds MUST NOT execute direct Supabase mutations bypass-gated by client context; all privileged operations flow through server-side API routes.
- **Model Agnosticism**: Model identifiers MUST be centralized in `daemon/src/agent/models.ts` (`CURATED_MODELS` + `DEFAULT_MODEL`) to prevent hardcoded model sprawl.

## Quality Gates & Verification

Before declaring any feature or fix complete:
1. **Verification**: `npm run typecheck` and `npm run build` MUST pass cleanly without errors.
2. **Contract Consistency**: API routes MUST maintain exact schema compatibility with agent contracts documented in `docs/`.
3. **i18n Linting**: UI additions MUST comply with localization checks (`npm run i18n:lint`).

## Governance

This Constitution governs all architectural, operational, and development decisions for Business OS.
- **Amendments**: Amendments require explicit documentation, impact assessment, and version update.
- **Versioning**: Semantic Versioning rules apply:
  - **MAJOR**: Removals or breaking changes to core principles.
  - **MINOR**: Addition of new principles or significant structural guidance.
  - **PATCH**: Clarifications, formatting, or non-semantic refinements.

**Version**: 1.1.0 | **Ratified**: 2026-08-09 | **Last Amended**: 2026-08-09
