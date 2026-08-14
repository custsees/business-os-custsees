# Active epics

| Epic | What it is | Status |
|---|---|---|
| [`mcp-app-connections`](mcp-app-connections/README.md) | Turn `Capabilities → MCP` from a placeholder into a real app catalog: connect Gmail/Slack/Notion/etc. through Composio's hosted OAuth, pick which actions the fleet may use, and register them as remote MCP servers on the daemon | PRPs 01-05 shipped and merged to `main` 2026-08-12/13. PRP 06 superseded by `dapta-mcp-integration` PRP 05 — do not implement. PRP 07 (Calendar migration) not started. |
| [`dapta-mcp-integration`](dapta-mcp-integration/README.md) | Generalize the Composio-only connection core into a provider-neutral one, then add Dapta as the first direct remote-MCP provider (workspace API key, capability packs, tool-risk policy), and surface Dapta equipment on Agent Blueprints and the Autonomy board | PRP 01-05/6 implemented (PRP 05's live Dapta acceptance run blocked on an owner-supplied key) — awaiting review/merge before PRP 06 |

Completed work lives under [`../completed/epics/`](../completed/epics/).
