# Capabilities Navigation UI Contract

## Stable destinations

| URL | Group after change | Required result |
|---|---|---|
| /capabilities | Primary | Opens Automations when no destination is supplied. |
| /capabilities?tab=automations | Primary | Opens existing Automations content. |
| /capabilities?tab=agents | Primary | Opens existing Agents content. |
| /capabilities?tab=skills | Primary | Opens existing Skills content. |
| /capabilities?tab=integrations | Setup/access | Opens existing Integrations content. |
| /capabilities?tab=mcp | Setup/access | Opens existing MCP content. |
| /capabilities?tab=credentials | Setup/access | Opens existing Credentials content. |

Unknown destinations fall back to Automations. Explicit destinations are neither
renamed nor granted new permission.

## Navigation and orientation semantics

- Primary order is Automations → Agents → Skills.
- Secondary order is Integrations → MCP → Credentials.
- Both groups share one navigation landmark but have distinct accessible names.
- User pointer and keyboard actions are the only events that select content.
- Persistent text explains the work flow regardless of motion preference.
- The decorative rail, arrow, and dot are hidden from assistive technology.
- Intro movement occurs no more than once per browser session, crosses only
  primary stops, ends at a static selected stop, and never changes a route.
- Reduced motion shows the static state immediately.
- Browser-session storage failure never prevents navigation.

## Responsive behavior

Every destination remains readable and reachable at narrow widths. The
setup/access group may wrap inside the same navigation area, but stays separate
from the primary directional rail.

