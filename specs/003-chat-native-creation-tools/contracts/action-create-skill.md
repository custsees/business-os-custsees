# API Contract: `POST /api/openclaw/action` (`action: "create_skill"`)

## Protocol Overview
Server-to-server action route authenticated via `Authorization: Bearer $OPENCLAW_GATEWAY_TOKEN`.

---

### Request Body (`action: "create_skill"`)

```json
{
  "action": "create_skill",
  "id": "financial-report-scout",
  "name": "Financial Report Scout",
  "description": "Analyzes weekly cashflow and movements",
  "category": "finances",
  "tools": ["query_finances", "add_movement"],
  "prompt": "Analyze cash flow statements and summarize weekly net balances."
}
```

### Response `200 OK`

```json
{
  "ok": true,
  "id": "financial-report-scout"
}
```

### Response `400 Bad Request`

```json
{
  "error": "Skill with ID 'financial-report-scout' already exists"
}
```
or
```json
{
  "error": "tools desconocidas: invalid_tool_id"
}
```
