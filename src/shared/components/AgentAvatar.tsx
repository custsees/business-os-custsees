import { resolveAgentVisual } from '@/shared/lib/agent-visual'

interface AgentAvatarProps {
  agent: { id: string; name: string; avatar?: string; color?: string }
  size?: number
  className?: string
}

/** Colored chip rendering an agent's configured avatar (emoji) or a derived initial+color fallback. */
export function AgentAvatar({ agent, size = 32, className = '' }: AgentAvatarProps) {
  const visual = resolveAgentVisual(agent)
  return (
    <span
      className={`inline-flex items-center justify-center rounded-full shrink-0 font-semibold select-none ${className}`}
      style={{
        width: size,
        height: size,
        fontSize: Math.round(size * 0.45),
        backgroundColor: `${visual.color}26`, // ~15% alpha tint
        color: visual.color,
      }}
      aria-hidden
    >
      {visual.glyph ?? visual.initial}
    </span>
  )
}
