import type { ReactNode } from 'react'

/** Tiny uppercase tracked section label — "the move worth stealing"
 * (chart-spec §3): what makes the drawer read as a spec sheet. */
export function DrawerLabel({ children }: { children: ReactNode }) {
  return (
    <div className="text-[10px] font-extrabold uppercase tracking-[0.11em] text-muted mb-1.5">
      {children}
    </div>
  )
}
