import type { ReactNode } from "react"

import { cn } from "@/lib/utils"

/** One line of a chart's tooltip: a colour, its name and its number. */
type TooltipRow = {
  key: string
  /** The swatch's colour, as a Tailwind class (`SERIES_BG`, or a state's). */
  swatch: string
  label: ReactNode
  value: string
}

/**
 * The tooltip a chart shows while it is pointed at (shadcn's ChartTooltip, as
 * Figma `118:157` draws it): what is pointed at, then each colour with its
 * name and its number. It says again what the chart and its Table already
 * say, so a screen reader is not read it twice.
 */
export function ChartTooltip({
  title,
  rows,
  className,
}: {
  /** What is pointed at: "1950 edition, km", "16 in". */
  title: ReactNode
  rows: readonly TooltipRow[]
  /** Where it stands, from its chart. */
  className?: string
}) {
  return (
    <div
      aria-hidden
      data-testid="chart-tooltip"
      className={cn(
        "pointer-events-none absolute z-10 flex min-w-32 animate-widget-tip flex-col gap-1 rounded-lg border border-border bg-background px-2 py-1.5 shadow-popover",
        className
      )}
    >
      <span className="type-label-strong whitespace-nowrap text-strong-foreground">
        {title}
      </span>
      {rows.map((row) => (
        <span key={row.key} className="flex items-center gap-1.5 type-label">
          <span className={cn("size-2 shrink-0 rounded-sm", row.swatch)} />
          <span className="whitespace-nowrap text-muted-foreground">
            {row.label}
          </span>
          <span className="ml-auto pl-2 type-label-strong text-strong-foreground tabular-nums">
            {row.value}
          </span>
        </span>
      ))}
    </div>
  )
}
