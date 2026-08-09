# Research & Technology Decisions: Skills Supabase Backbone

**Feature**: `001-skills-supabase-backbone`  
**Date**: 2026-08-09  

## Research Task 1: Database Table Naming and Primary Key Design

### Decision
Name the Supabase table `public.daemon_skills` and use a `text` primary key `id` representing the skill slug (e.g., `finance-analyst`, `custom-webhook-caller`).

### Rationale
- `docs/AGENT-TAXONOMY.md` §1 explicitly resolved the naming collision between agent skills (`daemon/skills/<name>/`) and autonomy catalog blueprints (formerly named `skills[]`). Naming the table `daemon_skills` guarantees zero ambiguity.
- The `id` primary key matches `agent_fleet_config`'s pattern (`id text primary key`) and aligns directly with how `agent.skills[]` arrays reference skills by string slugs.

### Alternatives Considered
- `public.skills`: Rejected due to generic collision risk with autonomy catalog blueprints or future domain entities.
- UUID primary key with a separate `slug` column: Rejected because `agent.skills[]` references skills by string slug; using a surrogate UUID adds unnecessary joins and complexity without benefit.

---

## Research Task 2: Remote Skill Schema Parsing & Fail-Soft Validation

### Decision
Implement a Zod schema (`remoteSkillSchema`) in `daemon/src/agent/skills.ts` with fail-soft parsing for database skills, while maintaining strict fail-fast validation for file-based shipped skills.

### Rationale
- Remote database payload items might occasionally contain invalid field types or draft edits. A single malformed custom skill should log a warning and be skipped rather than taking down the entire daemon registry.
- File-based shipped skills (`daemon/skills/<name>/skill.json`) are committed to source control; malformed shipped skills represent developer errors and must fail fast via `SkillError`.

### Alternatives Considered
- Strict fail-fast for remote skills: Rejected because a bad DB row in one custom skill would crash the entire daemon startup.
- Unvalidated raw JSON casting: Rejected because missing required fields (`tools`, `prompt`) would cause runtime crashes during tool execution or agent prompt construction.

---

## Research Task 3: Remote Fetching, Caching, and Unreachable API Fallback

### Decision
Mirror `daemon/src/agent/agents-config.ts` pattern in a new `daemon/src/agent/skills-config.ts` module. Perform atomic writes (`writeCachedSkills`) to `DATA_DIR/skills-cache.json` on successful `GET /api/openclaw/skills-config` responses, and read from cache (`readCachedSkills`) strictly when the network status is `'unreachable'`.

### Rationale
- Maintains consistent resilience architecture across all daemon remote dependencies.
- An HTTP 200 response with an empty skills array (`{ skills: [] }`) is authoritative; it indicates zero custom skills exist and must NOT trigger local cache restoration. Cache restoration occurs only when the HTTP API is offline or returning server errors (`status: 'unreachable'`).

### Alternatives Considered
- Direct Supabase client calls inside daemon: Rejected by Constitution Principle II (Supabase is single source of truth, but daemon talks strictly via app HTTP API routes with gateway token authorization).
- In-memory cache only: Rejected because daemon restarts during app outage would lose last-known custom skill configurations.

---

## Research Task 4: Inventory Integration and Provenance Classification

### Decision
Eliminate the hardcoded `SHIPPED_SKILLS` Set in `daemon/src/deck/inventory.ts` and introduce a dynamic `skillSource(name, skillsDir, remoteSkills)` helper.

### Rationale
- Disk-based skills (`daemon/skills/<name>/`) are inherently `'shipped'`.
- Database-backed skills (`daemon_skills` table) are inherently `'custom'`.
- This removes hand-maintained lists, automatically fixes the `statement-ingestion` misclassification bug, and ensures newly created custom skills appear correctly in administrative control surfaces.

### Alternatives Considered
- Retaining hardcoded `SHIPPED_SKILLS` array: Rejected as fragile and error-prone (already resulted in `statement-ingestion` being misclassified as custom).
