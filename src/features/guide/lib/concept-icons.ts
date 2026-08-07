import { Building2, Briefcase, ClipboardList, Bot, Hammer, FolderKanban, SquareCheck, Link2, Radio, type LucideIcon } from 'lucide-react'
import type { ConceptId } from '../data/concepts'

export const CONCEPT_ICONS: Record<ConceptId, LucideIcon> = {
  department: Building2,
  job: Briefcase,
  blueprint: ClipboardList,
  agent: Bot,
  build: Hammer,
  project: FolderKanban,
  task: SquareCheck,
  evidence: Link2,
  live: Radio,
}
