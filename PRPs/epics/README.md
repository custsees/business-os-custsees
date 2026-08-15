# Active epics

| Epic | What it is | Status |
|---|---|---|
| [`mcp-app-connections`](mcp-app-connections/README.md) | Turn `Capabilities → MCP` from a placeholder into a real app catalog: connect Gmail/Slack/Notion/etc. through Composio's hosted OAuth, pick which actions the fleet may use, and register them as remote MCP servers on the daemon | PRPs 01-05 shipped and merged to `main` 2026-08-12/13. PRP 06 superseded by `dapta-mcp-integration` PRP 05 — do not implement. PRP 07 (Calendar migration) not started. |
| [`guide-glossary`](guide-glossary/README.md) | Give `/guide` a second tab — a searchable AI/agent-industry glossary (10 core ideas + ~51 terms) — alongside the existing Concepts tab, which this epic also gives its own tab for the first time | Shipped 2026-08-14 (PRs #110-#113). |
| [`mission-control`](mission-control/README.md) | A personal-workday dashboard at `/mission-control` over fictional workshop fixtures (Slack/Gmail/Calendar/tasks) plus the real board's in-progress tasks, and a three-palette theming system derived from its moodboard | Scoped 2026-08-15. Not started. |

Completed work lives under [`../completed/epics/`](../completed/epics/).
