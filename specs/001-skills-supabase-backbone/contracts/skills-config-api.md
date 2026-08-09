# API Contract: `/api/openclaw/skills-config`

**Feature**: `001-skills-supabase-backbone`  
**Protocol**: HTTP GET  
**Authentication**: Bearer token (`OPENCLAW_GATEWAY_TOKEN`)  

---

## Endpoint Specification

### Request

```http
GET /api/openclaw/skills-config HTTP/1.1
Host: localhost:3000
Authorization: Bearer <OPENCLAW_GATEWAY_TOKEN>
Accept: application/json
```

### Headers

| Header | Type | Required | Description |
|---|---|---|---|
| `Authorization` | String | Yes | `Bearer <token>` matching server `OPENCLAW_GATEWAY_TOKEN` environment variable |

---

## Responses

### 200 OK (Success)

Returned when the request is authorized and skills data is queried successfully from `public.daemon_skills`.

```http
HTTP/1.1 200 OK
Content-Type: application/json

{
  "skills": [
    {
      "id": "custom-lead-scorer",
      "name": "Custom Lead Scorer",
      "description": "Evaluates inbound sales leads dynamically",
      "category": "sales",
      "tools": ["query_tasks", "log_activity"],
      "prompt": "You are a specialized lead scoring assistant. Evaluate incoming details and record task items..."
    }
  ]
}
```

#### Response Schema

| Field | Type | Required | Description |
|---|---|---|---|
| `skills` | Array of Objects | Yes | List of active custom skills stored in database |
| `skills[].id` | String | Yes | Skill slug identifier |
| `skills[].name` | String | Yes | Skill display name |
| `skills[].description` | String | No | Short description of skill functionality |
| `skills[].category` | String | No | Functional category |
| `skills[].tools` | Array of Strings | Yes | Allowed tool identifiers |
| `skills[].prompt` | String | Yes | Prompt instructions fragment |

---

### 401 Unauthorized

Returned when the authorization header is missing or does not match `OPENCLAW_GATEWAY_TOKEN`.

```http
HTTP/1.1 401 Unauthorized
Content-Type: application/json

{
  "error": "Unauthorized"
}
```

---

### 500 Internal Server Error

Returned when a database query failure occurs.

```http
HTTP/1.1 500 Internal Server Error
Content-Type: application/json

{
  "error": "Database error message"
}
```
