# PRP 02: The App Catalog UI

> **Epic:** MCP App Connections (`mcp-app-connections`)
> **Status:** Not started.
> **Dependencies:** PRP 01 (`GET /api/composio/toolkits` and its
> `PublicToolkit` shape).
> **Branch:** `feat/mcp-app-catalog-ui`, off `main` after 01 merges. Commit by
> phase (feature scaffold + hook → grid/card components → `McpTab` swap +
> `IntegrationsTab` cleanup → i18n/docs), PR to `main` when done.

---

## Goal

Replace `McpTab.tsx`'s placeholder with the searchable, category-filtered app
grid from the reference screenshot, and delete the fake integration cards it
makes redundant.

At the end of this PRP the grid is **real but inert**: it renders live toolkit
data, search, and category chips, and every app shows its true state. The
`+ Connect` button is *not* rendered yet, because PRP 03 is what makes it do
something — and this repo's own rule (`IntegrationsTab.tsx`'s header comment)
is that *a card with an action button must do something today*.

## Ground truth

- `src/features/capabilities/components/tabs/McpTab.tsx` — the whole file
  being replaced: a `<ComingSoon>` plus two `<p>`s. Note its live tool count
  (`capabilities.tools.length + active actions`) — that line is real, useful
  information about the internal server and must survive the rewrite, moved
  into the new layout rather than deleted with the placeholder.
- `src/features/deck/components/library/CatalogToolbar.tsx` — **the search +
  chip-filter component to reuse, not fork.** Fully generic (`search`,
  `groups: ChipGroup[]`, `sort?`, `count`), state-controlled by the caller.
  `SkillsTab.tsx` is the wiring reference: `useMemo` for the filtered list,
  filter state in the URL via `useCapabilitiesParams()`. The reference
  screenshot's category chips are exactly a `ChipGroup`.
- `src/features/capabilities/hooks/useCapabilitiesParams.ts` — where the tab's
  URL state lives. Search and category selection go here, so a filtered view
  is linkable and survives a refresh.
- `src/features/capabilities/components/tabs/IntegrationsTab.tsx:206-213` —
  the `BACKLOG` array (Gmail, Slack, WhatsApp, Drive, Notion, Shopify) and its
  `BacklogCard` renderer at `:215-228`, plus the `backlogMatches` `useMemo` at
  `:244-247` and its render at `:285`. All of it goes.
- `src/features/custom-actions/components/ConnectedActionsSection.tsx` — the
  closest existing "list of connectable things with per-item state" component.
  Read it before designing card states so the two surfaces feel related rather
  than independently invented.
- `docs/I18N.md` — every string here goes through `useTranslations()` and both
  catalogs. `McpTab` is **not** on the lint allowlist, so `npm run i18n:lint`
  will fail on a literal. Toolkit names and descriptions come from Composio
  and are *data*, not UI copy — they are not translated and must not be
  routed through the catalogs.

## Design

### Feature folder

New `src/features/mcp-connections/`, following the repo's feature-folder
convention (`components` / `hooks` / `lib` / `types.ts`). `McpTab.tsx` stays a
thin wrapper that imports from it, matching how `IntegrationsTab` delegates to
`custom-actions`.

- `hooks/useComposioCatalog.ts` — fetches `GET /api/composio/toolkits`,
  exposes `{ configured, toolkits, categories, loading, error, refresh }`.
  `refresh` matters later: PRP 03's callback returns to this tab and needs the
  grid to re-read state.
- `components/AppCatalogGrid.tsx` — toolbar + grid + empty states.
- `components/AppCard.tsx` — one toolkit.
- `types.ts` — re-exports PRP 01's browser-safe view types; adds nothing
  secret-bearing.

### Layout

Top of tab, unchanged in spirit from today: one line naming the built-in
`business-os` server and its live tool count. This is the customer's only
reminder that MCP is a thing they already have, and it stays honest.

Below it, the catalog: `CatalogToolbar` (search + one `ChipGroup` of Composio
categories, `All` first, matching the screenshot) over a responsive grid —
`grid-cols-1 md:grid-cols-2`, matching `IntegrationsTab`'s app grid so the two
tabs look like one product.

Decision 11 makes this grid **~15–25 cards, in the curated order PRP 01's
`curated.ts` defines** — not an alphabetical sort, and not paginated or
virtualised, because at this size neither earns its complexity. Render the
route's array order directly.

Decision 13 makes that list **mode-aware**, but the filtering happens
server-side in PRP 01 — this component renders whatever it is given and must
not re-filter by mode itself. A connected app outside the current mode's
shortlist still arrives in the response and still renders; dropping it here
would hide a live connection the customer is paying for.

### Card states

The card renders one of four states, driven by `PublicToolkit.connection`:

| State | Renders |
|---|---|
| `null` (never connected) | Logo, name, description, category tags. **No button in this PRP** — PRP 03 adds `+ Connect` here. |
| `pending` | A muted "authorizing…" chip. Reachable only after PRP 03, but define it now so PRP 03 adds no card states. |
| `connected` + active | A `Connected` badge (green, matching the screenshot) and the enabled-action count. |
| `failed` / `expired` / `revoked` | A warning chip with the reason. Never silently blank — a connection that stopped working is the single most important thing this grid can tell someone. |

Use `next/image` for `logoUrl` with a lucide fallback icon; Composio serves
logos from their CDN, so add that host to `next.config.ts`'s image config —
and if that is unwanted, render the fallback icon everywhere rather than
loading remote images unoptimized.

### Empty and unconfigured states

Three distinct outcomes, none of which may look like a bug:

1. **`configured: false`** (no `COMPOSIO_API_KEY`) — keep `<ComingSoon>`, but
   with copy that says connecting external apps needs a key this installation
   does not have, and links to `Capabilities → Credentials`. This is the
   epic's containment rule 1 made visible.
2. **Configured, catalog empty or fetch failed** — an error state with a
   retry, distinct from (1).
3. **Configured, catalog fine, search matches nothing** — a plain "no results"
   inside the grid, toolbar still visible.

### Deleting the fake cards

Remove `BACKLOG`, `BacklogEntry`, `BacklogCard`, `backlogMatches`, and the
`{backlogMatches.map(...)}` render from `IntegrationsTab.tsx`. Drop the
now-unused lucide imports (`MessagesSquare`, `MessageCircle`, `HardDrive`,
`FileText`, `ShoppingBag`) — `Mail` stays, `EmailRow` still uses it. Remove
the `backlogBadge` i18n key if nothing else references it (grep both
catalogs; `notCheckable` is a different key and stays with `TodoistCard`).

`GoogleCalendarCard`, `LocalEventsCard`, `TodoistCard`, and the channel rows
are untouched — Calendar's fate belongs to PRP 06 and nothing before it.

Update `IntegrationsTab.tsx`'s header comment, which currently explains the
backlog-card rule at length. It should now point at the MCP tab for apps, and
keep the "a button must do something today" rule, which this PRP obeys rather
than repeals.

## Files to create / modify

| File | Change |
|---|---|
| `src/features/mcp-connections/hooks/useComposioCatalog.ts` | **create** |
| `src/features/mcp-connections/components/{AppCatalogGrid,AppCard}.tsx` | **create** |
| `src/features/mcp-connections/{types.ts,index.ts}` | **create** |
| `src/features/capabilities/components/tabs/McpTab.tsx` | **rewrite** — thin wrapper, keeps the internal-server line |
| `src/features/capabilities/components/tabs/IntegrationsTab.tsx` | **modify** — delete backlog, fix imports and header comment |
| `src/messages/{es,en}.json` | **modify** — new `capabilities.mcp.*` keys, drop `backlogBadge` |
| `next.config.ts` | **modify** — Composio logo host, if remote logos are used |
| `docs/CAPABILITIES.md` | **modify** — MCP row is no longer "honest placeholder" |

## Verification plan

**Automated**

- `npm run typecheck`, `npm run build`
- `npm run i18n:lint` — passes with `McpTab` still off the allowlist
- `grep -rn "BACKLOG\|BacklogCard" src/` returns nothing
- `grep -rn "backlogBadge" src/messages/` returns nothing

**Manual / by inspection**

- Unset key ⇒ state (1); bad key ⇒ state (2); real key ⇒ a populated grid
  whose chips match Composio's categories
- Typing in the search box filters live and updates the URL; reloading that
  URL restores the filtered view
- No `+ Connect` button exists anywhere in the diff (it is PRP 03's)
- The internal `business-os` tool count still renders and is still derived,
  never hardcoded — `fleet-self-service-authoring` PRP 05 fixed exactly this
  and it must not regress

**Cannot verify here:** the browser click-through (both themes, both locales,
mobile width) and a real populated catalog. Standing gaps, unchanged.
