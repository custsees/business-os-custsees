'use client'

import { PackageOpen } from 'lucide-react'

// Estado vacío compartido por las vistas de la Library.
export function EmptyCatalog({ message }: { message: string }) {
  return (
    <div className="deck-fade-in flex min-h-[240px] items-center justify-center">
      <div className="deck-card flex max-w-md flex-col items-center gap-3 px-8 py-10 text-center">
        <PackageOpen className="size-7 text-muted" aria-hidden="true" />
        <p className="text-xs text-muted">{message}</p>
      </div>
    </div>
  )
}
