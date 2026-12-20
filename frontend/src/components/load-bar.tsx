import { cn } from "@/lib/utils"

/**
 * Thin bar across the very top while the screen or network loads. It runs
 * most of the way while loading, completes and fades when done. Never blocks.
 */
export function LoadBar({
  loading,
  looping = false,
  className,
}: {
  loading: boolean
  /** While loading, a stripe runs across again and again: for a wait with no end in sight. */
  looping?: boolean
  className?: string
}) {
  return (
    <div
      role="progressbar"
      aria-label="Loading"
      aria-busy={loading}
      aria-valuetext={loading ? "Loading" : "Loaded"}
      className={cn(
        "pointer-events-none absolute inset-x-0 top-0 z-50 h-0.75 overflow-hidden",
        className
      )}
    >
      <div
        className={cn(
          "h-full origin-left bg-primary motion-reduce:transition-none",
          loading && looping
            ? "w-2/5 animate-[load-bar-run_1.4s_ease-in-out_infinite] motion-reduce:animate-none"
            : loading
              ? "w-3/5 transition-[width] duration-700 ease-out"
              : "w-full opacity-0 transition-[width,opacity] duration-300 ease-out"
        )}
      />
    </div>
  )
}
