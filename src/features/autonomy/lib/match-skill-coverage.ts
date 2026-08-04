import type { Skill } from '../data'
import { getJobsBySkill } from '../data'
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

export interface SkillCoverageResult {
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

export function matchSkillCoverage(
  skill: Skill,
  inventory?: DeckInventory | null,
  jobStateMap?: Map<string, { status: string; linkedRef?: string | null; linkedKind?: string | null }> | null
): SkillCoverageResult {
  const links: FulfillmentLink[] = []
  let isDeployed = false
  let isPlanned = false

  // 1. Check Autonomy Jobs that require this skill
  const relatedJobs = getJobsBySkill(skill.id)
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

  // 2. Check Fleet Inventory (Local skills, agents, crons)
  if (inventory) {
    const skillTokens = tokenize(`${skill.name} ${skill.id}`)

    // Local Deck Skills
    for (const deckSkill of inventory.skills) {
      const nameTokens = tokenize(deckSkill.name)
      if (
        deckSkill.name.toLowerCase() === skill.name.toLowerCase() ||
        deckSkill.name.toLowerCase() === skill.id.toLowerCase() ||
        intersection(skillTokens, nameTokens) >= 2
      ) {
        isDeployed = true
        links.push({
          kind: 'skill',
          ref: deckSkill.name,
          label: deckSkill.name,
          invocations: deckSkill.invocations,
        })
      }
    }

    // Local Deck Agents
    for (const agent of inventory.agents) {
      const agentSkills = agent.skills || []
      const agentTokens = tokenize(`${agent.name} ${agent.personaExcerpt}`)
      if (
        agentSkills.some((s) => s.toLowerCase().includes(skill.id.toLowerCase())) ||
        intersection(skillTokens, agentTokens) >= 2
      ) {
        isDeployed = true
        links.push({
          kind: 'agent',
          ref: agent.id,
          label: agent.name,
          detail: agent.model,
        })
      }
    }

    // Local Deck Crons
    for (const cron of inventory.crons) {
      const cronTokens = tokenize(`${cron.label || ''} ${cron.prompt}`)
      if (intersection(skillTokens, cronTokens) >= 2) {
        if (cron.status === 'active' || cron.status === 'running') {
          isDeployed = true
        } else {
          isPlanned = true
        }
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
