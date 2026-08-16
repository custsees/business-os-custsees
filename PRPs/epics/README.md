# Active epics

| Epic | What it is | Status |
|---|---|---|
| [`mcp-app-connections`](mcp-app-connections/README.md) | Turn `Capabilities → MCP` from a placeholder into a real app catalog: connect Gmail/Slack/Notion/etc. through Composio's hosted OAuth, pick which actions the fleet may use, and register them as remote MCP servers on the daemon | PRPs 01-05 shipped and merged to `main` 2026-08-12/13. PRP 06 superseded by `dapta-mcp-integration` PRP 05 — do not implement. PRP 07 (Calendar migration) not started. |
| [`guide-glossary`](guide-glossary/README.md) | Give `/guide` a second tab — a searchable AI/agent-industry glossary (10 core ideas + ~51 terms) — alongside the existing Concepts tab, which this epic also gives its own tab for the first time | Shipped 2026-08-14 (PRs #110-#113). |
| [`mc-custom-layout`](mc-custom-layout/README.md) | Let the owner freely drag-resize and reposition Mission Control's five Day-at-a-Glance tiles (+ Widgets' momentum rings), per skin, persisted in `localStorage` — adds `react-grid-layout` | Scoped 2026-08-16, 4 PRPs, three decisions fixed by the owner (free resize, all 3 skins, localStorage). PRPs 01-03 (grid core + Widgets, Paper, HUD) shipped 2026-08-15. PRP 04 not started. |

Completed work lives under [`../completed/epics/`](../completed/epics/).
