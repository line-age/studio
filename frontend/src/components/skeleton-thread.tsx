import { Skeleton } from "@/components/ui/skeleton"
import { cn } from "@/lib/utils"

/**
 * The Agent's thread while it is read: a question on the right, then the
 * lines of an answer, in the thread's own spacing. Hidden from screen
 * readers; `label` is said instead, once.
 */
export function SkeletonThread({
  label = "Reading the conversation",
  className,
}: {
  /** What a screen reader hears while the thread is read. */
  label?: string
  className?: string
}) {
  return (
    <div role="status" className={cn("flex flex-col gap-2.5", className)}>
      <span className="sr-only">{label}</span>
      <div aria-hidden="true" className="flex flex-col gap-2.5">
        <Skeleton className="h-8 w-48 self-end rounded-2xl" />
        <Skeleton className="h-3 w-56" />
        <Skeleton className="h-3 w-full" />
        <Skeleton className="h-3 w-4/5" />
        <Skeleton className="h-3 w-2/3" />
      </div>
    </div>
  )
}
