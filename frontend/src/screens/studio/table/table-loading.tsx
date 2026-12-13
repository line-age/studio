import { Skeleton } from "@/components/ui/skeleton"

/** Column widths of the rows pulsing, roughly as the table's columns are. */
const CELLS = ["w-16", "w-32", "w-24", "w-20", "w-16", "w-20"]

/**
 * The table while the network is read: its bar, its head and rows as high
 * as the real ones (`table-head`, `table-row`), cells pulsing.
 */
export function TableLoading() {
  return (
    <div aria-hidden="true" className="flex min-h-0 flex-1 flex-col">
      <div className="flex h-table-head shrink-0 items-center gap-1.5 border-b pr-2 pl-3">
        <Skeleton className="h-3 w-24" />
      </div>
      <div className="min-h-0 flex-1 overflow-hidden">
        {Array.from({ length: 9 }, (_, row) => (
          <div
            key={row}
            data-slot="skeleton-row"
            className={
              row === 0
                ? "flex h-table-head items-center gap-6 border-b px-3"
                : "flex h-table-row items-center gap-6 border-b px-3"
            }
          >
            {CELLS.map((width, cell) => (
              <Skeleton key={cell} className={`h-3 shrink-0 ${width}`} />
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}
