# API Contract: `/api/settings/skills`

## Endpoints Overview

All endpoints are authenticated via Next.js session cookies and gated to `owner` or `admin` roles via `isOwnerOrAdmin()`. Non-owner/non-admin calls receive `403 Forbidden`.

---

### `GET /api/settings/skills`
List all custom skill records stored in `daemon_skills`.

**Response `200 OK`**:
```json
{
  "skills": [
    {
      "id": "finance-analyst-custom",
      "name": "Finance Analyst Custom",
      "description": "Customized financial analysis instructions",
      "category": "finances",
      "tools": ["query_finances", "add_movement"],
      "prompt": "Analyze cash flow and report summary.",
      "is_active": true,
      "created_at": "2026-08-09T10:00:00Z",
      "updated_at": "2026-08-09T10:00:00Z"
    }
  ]
}
```

---

### `POST /api/settings/skills`
Create a new custom skill.

**Request Body**:
```json
{
  "id": "my-custom-skill",
  "name": "My Custom Skill",
  "description": "Optional summary",
  "category": "operations",
  "tools": ["create_task", "query_tasks"],
  "prompt": "Custom prompt fragment for operator agent."
}
```

**Response `201 Created`**:
```json
{
  "ok": true,
  "skill": { ... }
}
```

**Response `400 Bad Request`**:
```json
{
  "error": "Invalid skill ID slug format or unknown tool IDs"
}
```

---

### `PATCH /api/settings/skills/[id]`
Update an existing custom skill.

**Request Body**:
```json
{
  "name": "Updated Skill Name",
  "tools": ["create_task"],
  "prompt": "Updated prompt fragment."
}
```

**Response `200 OK`**:
```json
{
  "ok": true,
  "skill": { ... }
}
```

---

### `DELETE /api/settings/skills/[id]`
Soft-disable a skill (`is_active = false`) or hard-delete (`?hard=true`).

**Query Parameters**:
- `hard` (optional, boolean): Set to `true` to delete the row permanently. Rejected if `usedByAgents` count > 0.

**Response `200 OK`**:
```json
{
  "ok": true
}
```

**Response `400 Bad Request`** (hard delete attempted when equipped):
```json
{
  "error": "Cannot hard delete skill equipped by 2 active agent(s)"
}
```
