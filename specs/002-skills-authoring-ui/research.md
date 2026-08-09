# Research: Skills Authoring UI (002-skills-authoring-ui)

## Decisions & Technical Rationale

### 1. API Route Architecture & Authorization
- **Decision**: Implement `/api/settings/skills` (`GET`, `POST`) and `/api/settings/skills/[id]` (`PATCH`, `DELETE`) mirroring `src/app/api/settings/agents/route.ts`.
- **Rationale**: Service-role execution via `createServiceClient()` ensures server-side authorization check (`isOwnerOrAdmin()`) without exposing privileged keys to the browser client or violating RLS.
- **Alternatives Considered**: Direct Supabase client calls from browser. Rejected per Constitution Principle II & Technical Constraints (browser RLS client should not perform owner administrative mutations directly).

### 2. Custom Skill Deletion & Dependency Safety
- **Decision**: `DELETE /api/settings/skills/[id]` defaults to soft-disabling (`is_active = false`). Hard delete (`?hard=true`) is rejected with HTTP `400 Bad Request` if `usedByAgents` count > 0.
- **Rationale**: Prevents equipped agents from failing silently on missing skill dependencies on their next reload cycle while allowing soft-disabling with clear UI warnings.
- **Alternatives Considered**: Hard deletion without reference check. Rejected due to fleet instability risk.

### 3. Tool Checklist & Capabilities Reuse
- **Decision**: Source available tools from daemon `GET /agents/config` capabilities payload (`capabilities.tools`), reusing existing validation helpers in `src/lib/agent-fleet-validation.ts`.
- **Rationale**: Avoids maintaining a second hardcoded tool list in the web app and ensures compatibility with new daemon tools as they land.

### 4. Category Input & Grouping
- **Decision**: Free-text category input with auto-suggestions derived from existing custom and shipped skill categories in the Deck overview.
- **Rationale**: Maintains zero-migration flexibility for new skill categories while keeping category chip filtering consistent in `CatalogToolbar`.
