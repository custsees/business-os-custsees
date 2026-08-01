/** 4-segment progress meter — appears on stage headers, job cards, and the
 * drawer (chart-spec §5). One component so the three copies never drift. */
export function Pips({ n }: { n: number | null }) {
  return (
    <span className="inline-flex items-center gap-0.5" aria-hidden="true">
      {[1, 2, 3, 4].map((i) => (
        <span
          key={i}
          className={`size-1.5 rounded-full ${n !== null && i <= n ? 'bg-primary' : 'bg-border'}`}
        />
      ))}
    </span>
  )
}
