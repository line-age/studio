import { Skeleton } from "@/components/ui/skeleton"
import { cn } from "@/lib/utils"

/** Name widths that vary from row to row, so the list reads as names. */
const NAME_WIDTHS = [
  "w-28",
  "w-20",
  "w-24",
  "w-32",
  "w-16",
  "w-36",
  "w-24",
  "w-28",
]

/**
 * Rows of the left list while the network is read: each as high as a
 * SetRow or PipelineRow (28), a name and a count where they will be, so
 * nothing moves when the rows come. Hidden from screen readers: the region
 * around it says it is loading.
 */
export function SkeletonList({
  rows = 8,
  className,
}: {
  /** How many rows to draw: about as many as the list opens with. */
  rows?: number
  className?: string
}) {
  return (
    <div aria-hidden="true" className={cn("flex flex-col gap-px", className)}>
      {Array.from({ length: rows }, (_, i) => (
        <div
          key={i}
          data-slot="skeleton-row"
          className="flex h-7 items-center gap-1.5 px-1.75"
        >
          <span className="min-w-0 flex-1">
            <Skeleton
              className={cn(
                "h-3 max-w-full",
                NAME_WIDTHS[i % NAME_WIDTHS.length]
              )}
            />
          </span>
          <Skeleton className="h-3 w-4 shrink-0" />
        </div>
      ))}
    </div>
  )
}
