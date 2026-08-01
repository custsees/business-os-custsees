import { Bot, Wrench, Clock } from 'lucide-react'
import type { AutonomyLinkedKind } from '../../hooks/useAutonomyState'

interface LinkedArtifactProps {
  kind: AutonomyLinkedKind
  label: string
}

export function LinkedArtifact({ kind, label }: LinkedArtifactProps) {
  const Icon = kind === 'agent' ? Bot : kind === 'cron' ? Clock : Wrench
  return (
    <span className="chip text-[11px] font-medium px-2 py-1 rounded-md bg-card-hover text-muted inline-flex items-center gap-1.5" title={label}>
      <Icon size={12} />
      <span className="truncate max-w-[120px]">{label}</span>
    </span>
  )
}
