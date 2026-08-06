import { Bot, Wrench, Clock, Terminal, Globe } from 'lucide-react'
import type { AutonomyLinkedKind } from '../../hooks/useAutonomyState'

interface LinkedArtifactProps {
  kind: AutonomyLinkedKind
  label: string
}

const ICON_BY_KIND: Record<AutonomyLinkedKind, typeof Bot> = {
  agent: Bot,
  cron: Clock,
  skill: Wrench,
  // 'tool'/'api' (agent-blueprint-taxonomy PRP 04) — manually linked, no
  // fleet inventory backs them, so they get their own icons rather than
  // silently falling into 'skill''s Wrench.
  tool: Terminal,
  api: Globe,
}

export function LinkedArtifact({ kind, label }: LinkedArtifactProps) {
  const Icon = ICON_BY_KIND[kind]
  return (
    <span className="chip text-[11px] font-medium px-2 py-1 rounded-md bg-card-hover text-muted inline-flex items-center gap-1.5" title={label}>
      <Icon size={12} />
      <span className="truncate max-w-[120px]">{label}</span>
    </span>
  )
}
