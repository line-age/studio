import { Skeleton } from "@/components/ui/skeleton"

/**
 * The right panel while the network is read: the Details and History tabs
 * where they will be, then a name and a few facts pulsing.
 */
export function DetailsLoading() {
  return (
    <div aria-hidden="true" className="flex min-h-0 flex-1 flex-col">
      <div className="flex h-bar shrink-0 items-center gap-4 border-b px-3">
        <span className="type-label text-muted-foreground">Details</span>
        <span className="type-label text-muted-foreground">History</span>
      </div>
      <div className="flex flex-col gap-3 px-3 pt-3">
        <Skeleton className="h-4 w-40" />
        <Skeleton className="h-3 w-24" />
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="flex items-center gap-3">
            <Skeleton className="h-3 w-20 shrink-0" />
            <Skeleton className="h-3 flex-1" />
          </div>
        ))}
      </div>
    </div>
  )
}
