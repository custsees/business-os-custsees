# Feature Specification: Skills Supabase Backbone

**Feature Branch**: `001-skills-supabase-backbone`  
**Created**: 2026-08-09  
**Status**: Completed & Verified (2026-08-09)
**Input**: User description: `@[c:\repos\business-os-pedrod2g\PRPs\completed\epics\fleet-self-service-authoring\01-skills-supabase-backbone.md] /speckit-specify create spec for this PRP`

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Custom Skills Storage and Fleet Equipping (Priority: P1)

As a system operator or administrator, I need custom skills created in the system to be persisted in the primary database and served to the agent daemon, so that AI agents in the fleet can dynamically equip user-defined prompt instructions and tool allowlists without requiring application redeployments or daemon code edits.

**Why this priority**: Core foundation of the self-service fleet authoring initiative. Without database-backed skills, custom skills cannot be authored dynamically via app UI or agent tools.

**Independent Test**: Can be fully tested by creating a custom skill entry in the database, assigning it to an agent, triggering a fleet reload, and verifying that the agent's effective tool allowlist and persona incorporate the custom skill.

**Acceptance Scenarios**:

1. **Given** an active custom skill stored in the database, **When** the daemon fetches skills configuration during registry initialization/refresh, **Then** the custom skill is loaded into the remote skills registry.
2. **Given** an agent configured with a custom skill identifier in its skills list, **When** the agent profile is assembled, **Then** the custom skill's prompt fragment and tool allowlist are merged into the agent's runtime capabilities.
3. **Given** a custom skill and a file-based shipped skill with distinct identifiers, **When** the daemon resolves skills, **Then** both skills are accessible to agents across the fleet.
4. **Given** an agent referencing a skill identifier that exists in neither the database nor disk files, **When** skill resolution executes, **Then** the system fails fast with a descriptive resolution error.

---

### User Story 2 - Fault-Tolerant Skill Caching & Offline Fallback (Priority: P2)

As a system operator, I need the daemon to cache remote skills locally so that transient network disconnections or app server unreachability do not cause daemon startup failures or prevent agents from utilizing previously loaded custom skills.

**Why this priority**: Ensures system resilience and prevents daemon crashes during intermittent API unavailability.

**Independent Test**: Can be fully tested by populating custom skills, triggering a successful sync to populate local cache, disconnecting the app API server, reloading the daemon, and verifying that agents initialize successfully from the local skills cache.

**Acceptance Scenarios**:

1. **Given** a successfully fetched remote skills list, **When** the fetch completes, **Then** the skills data is atomically written to a local cache file.
2. **Given** an unreachable app server API during daemon refresh, **When** skills are fetched, **Then** the daemon logs a warning and falls back to loading skills from the local cache file without throwing an unhandled exception.
3. **Given** an authoritative empty skills list returned by an operational app server API, **When** skills are fetched, **Then** the system treats zero custom skills as valid and does not trigger fallback cache restoration.

---

### User Story 3 - Capabilities Inventory Integrity & Classification (Priority: P3)

As an administrator viewing system capabilities and deck inventory, I need all skills (file-based shipped skills and database-backed custom skills) to be accurately inventoried and categorized so that the UI reflects full fleet capabilities without metadata errors.

**Why this priority**: Maintains visual clarity and catalog completeness across administrative control surfaces.

**Independent Test**: Can be fully tested by querying the capabilities inventory endpoint and confirming that file-based skills are classified as `shipped`, database-backed skills are classified as `custom`, and all manifests render complete metadata.

**Acceptance Scenarios**:

1. **Given** file-based shipped skills on disk, **When** the system inventory is built, **Then** each file-based skill is classified with source `shipped`.
2. **Given** database-backed custom skills, **When** the system inventory is built, **Then** each database skill is classified with source `custom`.
3. **Given** shipped skill manifests on disk, **When** the inventory reads skill manifests, **Then** all required metadata fields (such as `name`) are present and no illegible manifest warnings are generated.

---

### Edge Cases

- What happens when a custom database skill shares the same identifier slug as an existing file-based shipped skill? (Database-backed definition takes precedence).
- What happens when a remote skill record is malformed in the database payload? (The system logs a warning and skips the individual invalid skill without failing the entire fleet reload).
- What happens when the app API returns an internal error code (e.g., HTTP 500) during skills fetch? (Treated as unreachable, triggering local cache recovery).

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: System MUST provide a database store (`daemon_skills`) for custom skills containing slug identifier, human-readable name, description, category, tool allowlist array, prompt text, activation status, creation provenance, and timestamps.
- **FR-002**: System MUST restrict direct client access to `daemon_skills` via Row Level Security while allowing service-role execution for administrative endpoints.
- **FR-003**: System MUST provide an API endpoint (`/api/openclaw/skills-config`) protected by gateway bearer token authentication to expose active custom skills to the daemon.
- **FR-004**: Daemon MUST fetch remote custom skills during initialization and refresh cycles, combining database skills with file-based shipped skills.
- **FR-005**: Daemon MUST write an atomic local cache (`skills-cache.json`) upon successful remote skills retrieval and read from cache when the app API is unreachable.
- **FR-006**: Daemon MUST thread the resolved skills map through agent profile compilation, expanding tool allowlists and prompt fragments for equipped skills.
- **FR-007**: System MUST provide unified skill inventory listing combining both file-based and database-backed skills with clear `shipped` vs `custom` provenance classification.
- **FR-008**: System MUST ensure all shipped file-based skill manifests conform to required schema specifications, including mandatory name attributes.

### Key Entities

- **Daemon Skill**: Represents a discrete skill capability, storing slug `id` (primary key), `name`, `description`, `category`, `tools` (array of string tool names), `prompt` (markdown prompt instructions), `is_active` (boolean flag), `created_by` (provenance tracking), and timestamps.
- **Skill Inventory Item**: Combined representation of a skill exposed to administrative surfaces, detailing identifier, manifest metadata, source type (`shipped` or `custom`), and allowed tools.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Agents can equip newly registered database skills immediately following a fleet reload signal with zero daemon process restarts required.
- **SC-002**: 100% of existing shipped file-based skills continue to resolve and function identically when no database skills are configured.
- **SC-003**: In the event of API server unreachability, daemon successfully initializes 100% of agents using cached skills without process failure.
- **SC-004**: System capabilities inventory renders 100% of available skills with complete metadata and zero manifest parsing errors.

## Assumptions

- Gateway token (`OPENCLAW_GATEWAY_TOKEN`) is shared securely between application environment and daemon runtime.
- Existing file-based shipped skills in `daemon/skills/` co-exist permanently as baseline capabilities.
- Skills are global across installation modules and are not restricted by autonomy mode settings.
