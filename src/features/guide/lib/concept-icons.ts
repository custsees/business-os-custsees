import { Building2, Briefcase, ClipboardList, Bot, Clock3, Hammer, FolderKanban, SquareCheck, Link2, Radio, KeyRound, Zap, Cable, type LucideIcon } from 'lucide-react'
import type { ConceptId } from '../data/concepts'

export const CONCEPT_ICONS: Record<ConceptId, LucideIcon> = {
  department: Building2,
  job: Briefcase,
  blueprint: ClipboardList,
  automation: Clock3,
  agent: Bot,
  skill: Zap,
  equipment: Cable,
  connection: KeyRound,
  action: Zap,
  build: Hammer,
  project: FolderKanban,
  task: SquareCheck,
  evidence: Link2,
  live: Radio,
}
