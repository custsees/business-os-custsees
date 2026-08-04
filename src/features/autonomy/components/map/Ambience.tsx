import { useEffect, useState, useMemo } from 'react'
import { useTheme } from '@/shared/contexts/theme-context'

export function Ambience() {
  const [lowFx, setLowFx] = useState(false)
  const { resolvedTheme } = useTheme()

  useEffect(() => {
    const mql = window.matchMedia('(max-width: 700px)')
    setLowFx(mql.matches)

    const handler = (e: MediaQueryListEvent) => setLowFx(e.matches)
    mql.addEventListener('change', handler)
    return () => mql.removeEventListener('change', handler)
  }, [])

  const stars = useMemo(() => {
    if (lowFx) return []
    // 150 stars is enough for the effect
    return Array.from({ length: 150 }).map((_, i) => ({
      id: i,
      x: Math.random() * 100,
      y: Math.random() * 100,
      size: Math.random() * 2 + 1,
      delay: Math.random() * 5,
      duration: Math.random() * 3 + 2,
    }))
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
          className="absolute rounded-full bg-foreground opacity-0 animate-in fade-in"
          style={{
            left: `${star.x}%`,
            top: `${star.y}%`,
            width: star.size,
            height: star.size,
            animation: `twinkle ${star.duration}s infinite alternate ${star.delay}s`,
          }}
        />
      ))}
      <style>{`
        @keyframes twinkle {
          0% { opacity: 0.1; transform: scale(0.8); }
          100% { opacity: 0.8; transform: scale(1.2); }
        }
      `}</style>
    </div>
  )
}
