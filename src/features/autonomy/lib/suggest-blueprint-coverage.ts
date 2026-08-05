import type { Catalog, Blueprint } from '../data'
import type { DeckInventory } from '@/features/deck/types'

export type CoverageStatus = 'deployed' | 'planned' | 'unfulfilled'

export interface FulfillmentLink {
  kind: 'skill' | 'agent' | 'cron' | 'job'
  ref: string
  label: string
  /** Pre-formatted technical detail (a model id, a cron schedule) — locale-
   * invariant, safe to render as-is. */
  detail?: string
  /** Raw invocation count for a 'skill' link. Kept as a number rather than
   * pre-rendered "N uses" prose so the UI (which owns i18n) formats it via
   * autonomy.link.stats.invocations, not this lib. */
  invocations?: number
}

export interface BlueprintCoverageResult {
  status: CoverageStatus
  links: FulfillmentLink[]
}

function tokenize(text: string | undefined): Set<string> {
  if (!text) return new Set()
  const words = text.toLowerCase().match(/\b\w+\b/g) || []
  return new Set(words.filter((w) => w.length > 2))
}

function intersection(a: Set<string>, b: Set<string>): number {
  let count = 0
  for (const item of a) {
    if (b.has(item)) count++
  }
  return count
}

/**
 * agent-blueprint-taxonomy PRP 02: renamed from matchSkillCoverage. Also
 * narrows what counts as 'deployed' — until PRP 03's explicit
 * `agent_fleet_config.blueprint_ids` link exists, NOTHING in the fleet
 * inventory section below is a genuine declared "this agent is built from
 * this blueprint" statement, only a name/id coincidence. Keeping any of
 * those at 'deployed' would be the exact honesty problem
 * docs/AGENT-TAXONOMY.md §1 opens with: a guess presenting itself as fact.
 * The only surviving 'deployed' source is job-board evidence (an explicit
 * LinkPicker link reaching `status: 'live'`) — that's real, independently
 * vetted evidence, not a guess. PRP 03 will give this function's fleet
 * section a real 'deployed' path back.
 */
export function suggestBlueprintCoverage(
  catalog: Catalog,
  blueprint: Blueprint,
  inventory?: DeckInventory | null,
  jobStateMap?: Map<string, { status: string; linkedRef?: string | null; linkedKind?: string | null }> | null
): BlueprintCoverageResult {
  const links: FulfillmentLink[] = []
  let isDeployed = false
  let isPlanned = false

  // 1. Check Autonomy Jobs owned by this blueprint. This is real evidence —
  // a job only reaches 'live' via an explicit LinkPicker link (or a flagged
  // selfReported: true) — so it's the one path allowed to set 'deployed'.
  const relatedJobs = catalog.getJobsByBlueprint(blueprint.id)
  for (const job of relatedJobs) {
    const state = jobStateMap?.get(job.id)
    if (state) {
      if (state.status === 'live') {
        isDeployed = true
        links.push({
          kind: 'job',
          ref: job.id,
          label: job.name,
          detail: state.linkedRef ? `${state.linkedKind}: ${state.linkedRef}` : undefined,
        })
      } else if (state.status === 'in_development') {
        isPlanned = true
        links.push({
          kind: 'job',
          ref: job.id,
          label: job.name,
        })
      }
    }
  }

  // 2. Check Fleet Inventory (Local skills, agents, crons) — suggestions
  // only, per the comment above. Every match here, even a name/id
  // coincidence that used to read as "exact", caps at 'planned' until an
  // owner explicitly declares blueprint_ids (PRP 03).
  if (inventory) {
    const blueprintTokens = tokenize(`${blueprint.name} ${blueprint.id}`)

    // Local Deck Skills (daemon/skills/ capability packs — a real, different
    // "skill" than this catalog's blueprints; see docs/AGENT-TAXONOMY.md §3).
    for (const deckSkill of inventory.skills) {
      const nameTokens = tokenize(deckSkill.name)
      const isNameMatch =
        deckSkill.name.toLowerCase() === blueprint.name.toLowerCase() ||
        deckSkill.name.toLowerCase() === blueprint.id.toLowerCase()
      const isFuzzyMatch = intersection(blueprintTokens, nameTokens) >= 2
      if (isNameMatch || isFuzzyMatch) {
        isPlanned = true
        links.push({
          kind: 'skill',
          ref: deckSkill.name,
          label: deckSkill.name,
          invocations: deckSkill.invocations,
        })
      }
    }

    // Local Deck Agents. An id listed in the agent's own configured `skills`
    // array (daemon capability packs) shares a string with this blueprint's
    // id at most by coincidence — it isn't a declared "built from" link
    // (that's blueprint_ids, PRP 03), so it no longer earns 'deployed'.
    for (const agent of inventory.agents) {
      const agentSkills = agent.skills || []
      const agentTokens = tokenize(`${agent.name} ${agent.personaExcerpt}`)
      const isIdMatch = agentSkills.some((s) => s.toLowerCase().includes(blueprint.id.toLowerCase()))
      const isFuzzyMatch = intersection(blueprintTokens, agentTokens) >= 2
      if (isIdMatch || isFuzzyMatch) {
        isPlanned = true
        links.push({
          kind: 'agent',
          ref: agent.id,
          label: agent.name,
          detail: agent.model,
        })
      }
    }

    // Local Deck Crons. No configured-skills field exists here (DeckCronInfo
    // has none) — every cron match is a schedule/label/prompt token guess.
    for (const cron of inventory.crons) {
      const cronTokens = tokenize(`${cron.label || ''} ${cron.prompt}`)
      if (intersection(blueprintTokens, cronTokens) >= 2) {
        isPlanned = true
        links.push({
          kind: 'cron',
          ref: cron.id,
          label: cron.label || cron.id,
          detail: cron.schedule,
        })
      }
    }
  }

  // Deduplicate links by kind + ref
  const uniqueLinksMap = new Map<string, FulfillmentLink>()
  for (const l of links) {
    const key = `${l.kind}:${l.ref}`
    if (!uniqueLinksMap.has(key)) {
      uniqueLinksMap.set(key, l)
    }
  }
  const uniqueLinks = Array.from(uniqueLinksMap.values())

  const status: CoverageStatus = isDeployed
    ? 'deployed'
    : isPlanned
    ? 'planned'
    : 'unfulfilled'

  return {
    status,
    links: uniqueLinks,
  }
}
