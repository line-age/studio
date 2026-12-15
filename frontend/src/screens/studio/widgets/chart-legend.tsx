import type { ReactNode } from "react"

import { StatusWord } from "@/components/status-word"
import { cn } from "@/lib/utils"

/** One entry of a chart's legend. */
type LegendEntry = {
  key: string
  /** The swatch's colour, as a Tailwind class. */
  swatch: string
  label: string
  /** Unknown: its name is the orange word. */
  unknown?: boolean
  /** Its number, muted after the name. */
  value?: string
}

/**
 * A chart's legend, centred under it (shadcn's ChartLegend, Figma `118:167`
 * and `118:216`): each colour with its word, Unknown as the orange word, and
 * a number where the chart has one. Given `onPick`, an entry is a button that
 * acts as its part of the chart does.
 */
export function ChartLegend({
  entries,
  onPick,
  onPoint,
  className,
}: {
  entries: readonly LegendEntry[]
  /** An entry pressed, by its key. */
  onPick?: (key: string) => void
  /** An entry pointed at or focused, by its key; null when left. */
  onPoint?: (key: string | null) => void
  /** Where it stands beside a chart rather than under it. */
  className?: string
}) {
  return (
    <ul
      className={cn(
        "flex flex-wrap justify-center gap-x-3.5 gap-y-1",
        className
      )}
    >
      {entries.map((entry, i) => {
        const inner: ReactNode = (
          <>
            <span
              aria-hidden
              className={cn("size-2 shrink-0 rounded-sm", entry.swatch)}
            />
            {entry.unknown ? (
              <StatusWord kind="unknown">{entry.label}</StatusWord>
            ) : (
              <span className="text-foreground">{entry.label}</span>
            )}
            {entry.value !== undefined ? (
              <span className="text-muted-foreground tabular-nums">
                {entry.value}
              </span>
            ) : null}
          </>
        )
        return (
          // By place: two entries may share a name.
          <li key={i}>
            {onPick ? (
              <button
                type="button"
                onClick={() => onPick(entry.key)}
                onMouseEnter={() => onPoint?.(entry.key)}
                onMouseLeave={() => onPoint?.(null)}
                onFocus={() => onPoint?.(entry.key)}
                onBlur={() => onPoint?.(null)}
                className="flex items-center gap-1.5 rounded-sm type-label outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
              >
                {inner}
              </button>
            ) : (
              <span className="flex items-center gap-1.5 type-label">
                {inner}
              </span>
            )}
          </li>
        )
      })}
    </ul>
  )
}
