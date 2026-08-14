# Active epics

| Epic | What it is | Status |
|---|---|---|
| [`mcp-app-connections`](mcp-app-connections/README.md) | Turn `Capabilities → MCP` from a placeholder into a real app catalog: connect Gmail/Slack/Notion/etc. through Composio's hosted OAuth, pick which actions the fleet may use, and register them as remote MCP servers on the daemon | PRPs 01-05 shipped and merged to `main` 2026-08-12/13. PRP 06 superseded by `dapta-mcp-integration` PRP 05 — do not implement. PRP 07 (Calendar migration) not started. |
| [`agent-mcp-equipment`](agent-mcp-equipment/README.md) | Per-agent MCP tool grants: choose which connections **and which actions** an agent gets while creating or hiring it, instead of the current all-or-nothing connection grant. Plus default-agent delegation awareness, Deck map edges, a Guide tour/concept, and tool-level Autonomy equipment | Scoped 2026-08-14. 6 PRPs, none started. Branch `feat/agent-mcp-equipment`. |

Completed work lives under [`../completed/epics/`](../completed/epics/).
