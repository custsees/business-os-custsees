import { useEffect, useState } from 'react'
import { useTheme } from '@/shared/contexts/theme-context'
import { useMediaQuery } from '@/shared/hooks/useMediaQuery'

interface Star {
  id: number
  x: number
  y: number
  size: number
  delay: number
  duration: number
}

export function Ambience() {
  const lowFx = useMediaQuery('(max-width: 700px)')
  const { resolvedTheme } = useTheme()
  const [stars, setStars] = useState<Star[]>([])

  // Math.random() belongs here, not in render: this is a client component,
  // but Next still renders it once server-side for the initial HTML, then
  // again on the client during hydration. Generating positions in render
  // (previously useMemo) gave those two passes different random values —
  // a hydration mismatch on every load. Populating post-mount means both
  // the server output and the client's first paint agree on an empty field.
  useEffect(() => {
    if (lowFx) {
      setStars([])
      return
    }
    setStars(
      Array.from({ length: 150 }).map((_, i) => ({
        id: i,
        x: Math.random() * 100,
        y: Math.random() * 100,
        size: Math.random() * 2 + 1,
        delay: Math.random() * 5,
        duration: Math.random() * 3 + 2,
      }))
    )
  }, [lowFx])

  if (lowFx) return null
  // mix-blend-screen makes a near-black dot a no-op against the backdrop, so
  // the star field only reads correctly against the dark theme's near-white
  // --foreground; skip it in light mode rather than ship invisible stars.
  if (resolvedTheme !== 'dark') return null

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden mix-blend-screen">
      {stars.map((star) => (
        <div
          key={star.id}
          className="autonomy-map-twinkle absolute rounded-full bg-foreground opacity-0 animate-in fade-in"
          style={{
            left: `${star.x}%`,
            top: `${star.y}%`,
            width: star.size,
            height: star.size,
            animationDuration: `${star.duration}s`,
            animationDelay: `${star.delay}s`,
          }}
        />
      ))}
    </div>
  )
}
