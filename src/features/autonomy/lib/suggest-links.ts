import type { Job } from '../data'
import type { DeckInventory } from '@/features/deck/types'

export type LinkedKind = 'skill' | 'agent' | 'cron' | 'tool'
export interface LinkSuggestion { 
  kind: LinkedKind
  ref: string
  label: string
  score: number
  because: string 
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

export function suggestLinks(job: Job, inventory: DeckInventory): LinkSuggestion[] {
  const suggestions: LinkSuggestion[] = []

  const jobNameTokens = tokenize(`${job.name} ${job.group}`)
  const jobDescTokens = tokenize(job.what_it_does)
  const jobBlueprintTokens = tokenize(job.blueprint_name ?? '')
  const jobDeptToken = job.department.toLowerCase()

  const evaluate = (
    kind: LinkedKind,
    ref: string,
    name: string,
    description: string | undefined,
    category: string | undefined,
  ) => {
    let score = 0
    const reasons: string[] = []

    const nameTokens = tokenize(name)
    const nameOverlap = intersection(jobNameTokens, nameTokens)
    if (nameOverlap > 0) {
      score += nameOverlap * 3
      reasons.push('Name overlap')
    }

    const descTokens = tokenize(description)
    const descOverlap = intersection(jobDescTokens, descTokens)
    if (descOverlap > 0) {
      score += descOverlap * 2
      reasons.push('Description overlap')
    }

    const blueprintOverlap = intersection(jobBlueprintTokens, nameTokens)
    if (blueprintOverlap > 0) {
      score += blueprintOverlap * 3
      reasons.push('Blueprint name match')
    }

    if (category && category.toLowerCase() === jobDeptToken) {
      score += 1
      reasons.push('Department match')
    }

    if (score > 0) {
      suggestions.push({
        kind,
        ref,
        label: name,
        score,
        because: reasons.join(', '),
      })
    }
  }

  inventory.skills.forEach(skill => evaluate('skill', skill.name, skill.name, skill.description, skill.category))
  inventory.agents.forEach(agent => evaluate('agent', agent.id, agent.name, agent.description, undefined))
  inventory.crons.forEach(cron => evaluate('cron', cron.id, cron.label || cron.id, cron.prompt, undefined))
  inventory.customActions?.filter((action) => action.isActive).forEach((action) => evaluate('tool', action.id, action.name, action.description, action.provider))

  return suggestions
    .filter(s => s.score >= 2)
    .sort((a, b) => b.score - a.score)
    .slice(0, 5)
}
