/** Empty intersection — a dash, never a blank (chart-spec §4). Cheap, but
 * it's what stops the grid from reading as broken. */
export function EmptyCell() {
  return (
    <div className="flex items-center justify-center py-4 text-muted/30" aria-hidden="true">
      <span className="text-lg leading-none">–</span>
    </div>
  )
}
