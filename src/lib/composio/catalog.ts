import 'server-only'
import type { ToolkitRetrieveResponse } from '@composio/core'
import { getComposioClient, isComposioConfigured } from './client'
import { CURATED_TOOLKITS, curatedSlugsForMode } from './curated'
import type { ComposioCatalogResponse, PublicToolkit, PublicToolkitTool } from './types'

/**
 * Decision 7: read Composio's catalog live, cache short (in-process only,
 * never persisted to Supabase) — the toolkit/tool catalog is Composio's data
 * and changes on their release schedule, not ours.
 *
 * Decision 11's shortlist is a server-side gate here, not a display filter:
 * `listToolkits()` only ever fetches/returns curated slugs, and
 * `listToolkitTools()` 404s on an uncurated slug before making any Composio
 * call — a curated catalog anyone can bypass by typing a slug into the API
 * is a curated catalog in name only.
 */

const CATALOG_TTL_MS = 60_000

interface CatalogCacheEntry {
  fetchedAt: number
  toolkits: Map<string, PublicToolkit>
}

let cache: CatalogCacheEntry | null = null

function toPublicToolkit(raw: ToolkitRetrieveResponse): PublicToolkit {
  return {
    slug: raw.slug,
    name: raw.name,
    description: raw.meta?.description ?? '',
    categories: (raw.meta?.categories ?? []).map((c) => c.slug),
    logoUrl: raw.meta?.logo ?? null,
    connection: null,
  }
}

async function fetchCatalog(): Promise<CatalogCacheEntry> {
  const composio = getComposioClient()

  const toolkitResults = await Promise.all(
    CURATED_TOOLKITS.map(async (entry) => {
      try {
        const toolkit = await composio.toolkits.get(entry.slug)
        return toPublicToolkit(toolkit)
      } catch {
        // A curated slug that 404s (renamed/removed on Composio's side)
        // is dropped from the grid rather than crashing the whole catalog.
        return null
      }
    }),
  )

  const toolkits = new Map<string, PublicToolkit>()
  for (const t of toolkitResults) {
    if (t) toolkits.set(t.slug, t)
  }

  return { fetchedAt: Date.now(), toolkits }
}

async function getCachedCatalog(): Promise<CatalogCacheEntry> {
  if (cache && Date.now() - cache.fetchedAt < CATALOG_TTL_MS) return cache
  cache = await fetchCatalog()
  return cache
}

/** `installationMode` is `getModuleState('autonomy').mode` (or null) — decision 13's display-only mode filter. An already-connected app outside the current mode must still be joined in by the caller; this function only decides which slugs are fetched/shown. */
export async function listToolkits(installationMode: 'business' | 'family' | null): Promise<ComposioCatalogResponse> {
  if (!isComposioConfigured()) {
    return { configured: false, categories: [], toolkits: [] }
  }

  const { toolkits } = await getCachedCatalog()
  const allowedSlugs = new Set(curatedSlugsForMode(installationMode))
  const filtered = [...toolkits.values()].filter((t) => allowedSlugs.has(t.slug))

  // Category filter chips must reflect only the curated apps actually shown,
  // not Composio's ~1000-toolkit-wide taxonomy (hundreds of categories like
  // "field-service-management" that none of our 20 curated apps belong to).
  const categories = [...new Set(filtered.flatMap((t) => t.categories))].sort()

  return { configured: true, categories, toolkits: filtered }
}

export class ToolkitNotCuratedError extends Error {
  constructor(slug: string) {
    super(`toolkit_not_curated: ${slug}`)
  }
}

/** Rejects (throws ToolkitNotCuratedError) for any slug outside CURATED_TOOLKITS — routes must map this to 404, not proxy an arbitrary Composio toolkit. */
export async function listToolkitTools(slug: string): Promise<PublicToolkitTool[]> {
  const isCurated = CURATED_TOOLKITS.some((t) => t.slug === slug)
  if (!isCurated) throw new ToolkitNotCuratedError(slug)

  const composio = getComposioClient()
  const { isMutating } = await import('./mutating')
  const tools = await composio.tools.getRawComposioTools({ toolkits: [slug] })

  return tools.map((tool) => ({
    slug: tool.slug,
    name: tool.name,
    description: tool.description ?? '',
    isMutating: isMutating(tool.slug),
  }))
}
