# Implementation Plan: Skills Supabase Backbone

**Branch**: `001-skills-supabase-backbone` | **Date**: 2026-08-09 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/001-skills-supabase-backbone/spec.md`

## Summary

Establishes a database-backed persistence layer (`public.daemon_skills`) and daemon remote-sync mechanism (`daemon/src/agent/skills-config.ts`, `/api/openclaw/skills-config`) for custom skills. Custom database skills co-exist permanently alongside shipped file-based skills (`daemon/skills/`), with the remote database checked first and local files serving as fallbacks. Includes atomic local caching (`skills-cache.json`) for network resilience, dynamic catalog classification (`shipped` vs `custom`), and manifest integrity fixes.

## Technical Context

**Language/Version**: TypeScript 5.0+ / Node.js 20+ (Next.js App Router + Node daemon workspace)  
**Primary Dependencies**: Next.js (App Router), `@supabase/supabase-js`, Zod (`zod`), Node.js `fs`/`path`  
**Storage**: Supabase PostgreSQL (`public.daemon_skills`) + atomic local JSON file cache (`DATA_DIR/skills-cache.json`)  
**Testing**: `node:test` (Daemon test runner via `cd daemon && npm test`) + `npm run typecheck`  
**Target Platform**: Node.js server (Daemon) + Next.js App Router API server (`/api/openclaw/skills-config`)  
**Project Type**: Web application + background agent daemon workspace  
**Performance Goals**: Remote skills fetch < 200ms; in-memory skill resolution < 1ms; fail-safe startup under 100ms when API is unreachable  
**Constraints**: Service-role only data access (`createServiceClient()`), gateway bearer token authorization (`OPENCLAW_GATEWAY_TOKEN`), zero client RLS policies for `daemon_skills`, zero hardcoded model dependencies, strict TypeScript  
**Scale/Scope**: ~10-100 skills per installation, seamless co-existence of file-based shipped skills and DB-backed custom skills  

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

- **I. Agent-First Architecture**: PASS — Custom skills are persisted in Supabase and retrieved via API routes (`/api/openclaw/skills-config`) and daemon background routines without requiring manual UI interactions.
- **II. Single Source of Truth & Stateless Business Layer**: PASS — Supabase PostgreSQL is the sole authoritative data store for custom skills. Local disk holds only an ephemeral atomic fallback cache (`skills-cache.json`). Service role (`createServiceClient()`) is used for API operations.
- **III. Modular Surface Isolation & White-Label Extensibility**: PASS — Feature contracts are exposed cleanly via `/api/openclaw/skills-config`.
- **IV. Mandatory Bilingual UI**: PASS — Backend API and daemon architecture only; no UI text introduced in this foundational PRP.
- **V. Strict Type Safety & Append-Only Database Integrity**: PASS — Idempotent migration `supabase/migrations/<ts>_daemon_skills.sql` with strict Zod validation schemas (`remoteSkillSchema`) and zero unverified `any` types.

## Project Structure

### Documentation (this feature)

```text
specs/001-skills-supabase-backbone/
├── plan.md              # This file (/speckit-plan command output)
├── research.md          # Phase 0 output (/speckit-plan command)
├── data-model.md        # Phase 1 output (/speckit-plan command)
├── quickstart.md        # Phase 1 output (/speckit-plan command)
└── contracts/           # Phase 1 output (/speckit-plan command)
    └── skills-config-api.md
```

### Source Code Layout

```text
supabase/migrations/
└── <timestamp>_daemon_skills.sql                   # Database table & schema

src/app/api/openclaw/skills-config/
└── route.ts                                        # Gateway-authenticated API route

daemon/src/agent/
├── skills-config.ts                                # Remote fetch, cache & fallback logic
├── skills.ts                                       # Remote schema, skillSource, dual resolution
├── registry-core.ts                                # Thread remote skills map into buildProfile
└── registry.ts                                     # Sync fetch cycle & getSkillsMap getter

daemon/src/http/routes/
└── agents.ts                                       # Capabilities skills endpoint (disk ∪ database)

daemon/src/deck/
└── inventory.ts                                    # Dynamic skillSource, iterate dual sources

daemon/skills/autonomy-map/
└── skill.json                                      # Manifest metadata fix (add name field)

daemon/test/
├── skills.test.ts                                  # Extended unit tests for resolution & fallback
└── registry.test.ts                                # Extended unit tests for profile threading
```

**Structure Decision**: Monorepo split between `src/app/api/` (Next.js App Router API endpoint), `supabase/migrations/` (Postgres schema), and `daemon/src/` (Agent engine TypeScript workspace).

## Complexity Tracking

*No constitution violations. Table left empty.*

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| *None* | N/A | N/A |
