import type { Catalog, Blueprint, Locale } from '../data'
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
 * narrows what counts as 'deployed' — a fleet-inventory name/id coincidence
 * is never enough on its own, only a genuine declared link. Two things earn
 * 'deployed': job-board evidence (an explicit LinkPicker link reaching
 * `status: 'live'`), and — as of PRP 03 — an agent that explicitly declares
 * this blueprint in `agent_fleet_config.blueprint_ids`. Everything else in
 * the fleet-inventory section (an exact name match, a fuzzy token overlap)
 * is a suggestion, capped at 'planned': "something similar exists, not yet
 * confirmed" — never presenting a guess as fact
 * (docs/AGENT-TAXONOMY.md §1).
 */
export function suggestBlueprintCoverage(
  catalog: Catalog,
  blueprint: Blueprint,
  inventory?: DeckInventory | null,
  jobStateMap?: Map<string, { status: string; linkedRef?: string | null; linkedKind?: string | null }> | null,
  /** agent id -> its declared blueprint_ids (agent-blueprint-taxonomy PRP 03).
   * Sourced separately from `GET /api/settings/agents` — `DeckInventory`
   * (the daemon's own view of the fleet) has no reason to carry this,
   * it's a pure app-side coverage-matching concern. Absent/null = no
   * agent has declared anything yet, same as before PRP 03 shipped. */
  agentBlueprintIds?: Map<string, { name: string; blueprintIds: string[]; isActive: boolean }> | null,
): BlueprintCoverageResult {
  const links: FulfillmentLink[] = []
  let isDeployed = false
  let isPlanned = false

  // 1. Check Autonomy Jobs owned by this blueprint. This is real evidence —
  // a job only reaches 'live' via an explicit LinkPicker link (or a flagged
  // selfReported: true) — so it's one of the two paths allowed to set
  // 'deployed'.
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

  // 2. Check explicit fleet declarations (PRP 03) — the other path allowed
  // to set 'deployed'. An owner declaring "this agent is built from this
  // blueprint" from Settings is a real, human-authored link, not a guess —
  // but only once the agent is actually live (`isActive`). A freshly-hired
  // draft (agent-blueprint-hiring-flow PRP 01, `is_active: false` until the
  // review screen's Activate) has declared the link but isn't running yet;
  // counting it as 'deployed' would hide the Hire button and mark the
  // blueprint "filled" before anyone reviewed the draft. It still caps at
  // 'planned' — real signal that hiring is under way, same bucket a job in
  // `in_development` lands in above.
  if (agentBlueprintIds) {
    for (const [agentId, agent] of agentBlueprintIds) {
      if (agent.blueprintIds.includes(blueprint.id)) {
        if (agent.isActive) {
          isDeployed = true
        } else {
          isPlanned = true
        }
        links.push({
          kind: 'agent',
          ref: agentId,
          label: agent.name,
        })
      }
    }
  }

  // 3. Check Fleet Inventory (Local skills, agents, crons) — suggestions
  // only, per the module comment above. Every match here, even a name/id
  // coincidence that used to read as "exact", caps at 'planned' — pass 2
  // above is the real "deployed" signal from the fleet side now.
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

/**
 * agent-blueprint-hiring-flow PRP 03 — Hire button visibility on the
 * blueprint drawer. Hidden (not disabled) once `canEdit` is false, per this
 * repo's "absent, not forbidden" convention for member sessions. `status ===
 * 'deployed'` alone is enough to also hide it: since taxonomy epic PRP 02/03,
 * nothing reaches 'deployed' except real job-board evidence or an explicit
 * `agent_fleet_config.blueprint_ids` declaration — a fuzzy fleet-inventory
 * coincidence caps at 'planned' — so there's no separate "via an explicit
 * link" check to make on top of the status itself.
 */
export function shouldShowHireButton(canEdit: boolean, status: CoverageStatus | undefined): boolean {
  return canEdit && status !== 'deployed'
}

export interface DepartmentHiringReport {
  departmentId: string
  /** null for the catalog's "General / Cross-functional" bucket — the UI
   * supplies its own translated label for that case (BlueprintsView.tsx
   * already has one, `generalCategory`), same as elsewhere in this file. */
  departmentName: string | null
  total: number
  filled: number
  inProgress: number
  open: number
}

/**
 * agent-blueprint-hiring-flow PRP 04 — the per-department hiring-report
 * rollup docs/AGENT-TAXONOMY.md §4 describes: "Back office: 11 positions.
 * 2 filled, 3 in progress, 6 open." Pure status-mapping only — 'deployed' /
 * 'planned' / 'unfulfilled' stay the internal CoverageStatus vocabulary
 * (suggestBlueprintCoverage's own data model, unchanged); this maps that
 * data to the display vocabulary decision 6 in the epic README fixed:
 * deployed -> filled, planned -> in progress, unfulfilled -> open.
 */
export function computeHiringReport(
  catalog: Catalog,
  locale: Locale,
  // Structural match to Map<string, BlueprintCoverageResult> (only `.status`
  // is read) so BlueprintsView.tsx's existing coverageMap can be passed
  // straight through with no transformation.
  coverageByBlueprintId: ReadonlyMap<string, { status: CoverageStatus }>,
): DepartmentHiringReport[] {
  const byDept = new Map<string, DepartmentHiringReport>()
  for (const blueprint of catalog.getBlueprints(locale)) {
    const dept = catalog.getBlueprintDepartment(blueprint.id, locale)
    const key = dept?.id ?? 'general'
    let entry = byDept.get(key)
    if (!entry) {
      entry = { departmentId: key, departmentName: dept?.name ?? null, total: 0, filled: 0, inProgress: 0, open: 0 }
      byDept.set(key, entry)
    }
    entry.total++
    const status = coverageByBlueprintId.get(blueprint.id)?.status ?? 'unfulfilled'
    if (status === 'deployed') entry.filled++
    else if (status === 'planned') entry.inProgress++
    else entry.open++
  }
  return Array.from(byDept.values())
}
