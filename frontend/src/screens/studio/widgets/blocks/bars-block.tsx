import { useState, type CSSProperties } from "react"

import type { BlockOf } from "@/data/agent/widget-spec"
import { cn } from "@/lib/utils"

import { foldBars } from "../fold-bars"

/** A row's place, for the arrival's 30 ms stagger (`animate-widget-row`). */
function rowStyle(i: number): CSSProperties & { "--row": number } {
  return { "--row": i }
}

/**
 * Compare groups (Figma `118:7`): a bar per group, upright or lying down, at
 * most seven, Unknown its own orange bar last with its word. Pointing at a
 * bar keeps its colour and dims the others; a click picks it.
 */
export function BarsBlock({
  block,
  arrive = false,
  onPick,
}: {
  block: BlockOf<"bars">
  /** First shown: rows follow 30 ms apart and each bar grows from zero. */
  arrive?: boolean
  /** A bar clicked, by its label ("Unknown" for the Unknown bar). */
  onPick?: (label: string) => void
}) {
  const bars = foldBars(block.rows)
  const [pointed, setPointed] = useState<number | null>(null)
  const most = Math.max(1, ...bars.map((b) => b.value))
  const dim = (i: number) => pointed !== null && pointed !== i
  if (block.direction === "across") {
    return (
      <ul
        className="flex flex-col gap-2 px-2.5"
        onMouseLeave={() => setPointed(null)}
      >
        {bars.map((bar, i) => (
          <li
            key={bar.label}
            className={cn(arrive && "animate-widget-row")}
            style={rowStyle(i)}
          >
            <button
              type="button"
              onClick={() => onPick?.(bar.label)}
              onMouseEnter={() => setPointed(i)}
              onFocus={() => setPointed(i)}
              onBlur={() => setPointed(null)}
              className="flex w-full items-center gap-2 rounded-sm text-left outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
            >
              <span
                className={cn(
                  "w-24 shrink-0 truncate type-label",
                  bar.unknown
                    ? "text-state-unknown-foreground"
                    : "text-foreground"
                )}
              >
                {bar.label}
              </span>{" "}
              <span aria-hidden className="flex h-2.5 min-w-0 flex-1">
                <span
                  className={cn(
                    "h-full rounded-sm transition-opacity duration-100 ease-out",
                    arrive && "animate-widget-bar",
                    bar.unknown ? "bg-state-unknown" : "bg-chart-1",
                    dim(i) && "opacity-30"
                  )}
                  style={{
                    ...rowStyle(i),
                    width: `${(bar.value / most) * 100}%`,
                  }}
                />
              </span>
              <span className="w-12 shrink-0 text-right type-label text-muted-foreground tabular-nums">
                {bar.value.toLocaleString("en-GB")}
                <span className="sr-only"> {block.unit}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    )
  }
  return (
    <ul
      className="flex h-48 items-end gap-1.5 px-2.5"
      onMouseLeave={() => setPointed(null)}
    >
      {bars.map((bar, i) => (
        <li key={bar.label} className="flex h-full min-w-0 flex-1">
          <button
            type="button"
            onClick={() => onPick?.(bar.label)}
            onMouseEnter={() => setPointed(i)}
            onFocus={() => setPointed(i)}
            onBlur={() => setPointed(null)}
            className="flex h-full w-full flex-col items-center gap-1 rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
          >
            <span className="flex min-h-0 w-full flex-1 flex-col items-center justify-end gap-1">
              <span className="type-micro text-muted-foreground tabular-nums">
                {bar.value.toLocaleString("en-GB")}
                <span className="sr-only"> {block.unit}</span>
              </span>{" "}
              <span
                aria-hidden
                className={cn(
                  "w-full rounded-t-sm transition-opacity duration-100 ease-out",
                  arrive && "animate-widget-bar-up",
                  bar.unknown ? "bg-state-unknown" : "bg-chart-1",
                  dim(i) && "opacity-30"
                )}
                style={{
                  ...rowStyle(i),
                  // The number above takes 1.25rem of the column.
                  height: `calc((100% - 1.25rem) * ${bar.value / most})`,
                }}
              />
            </span>{" "}
            <span
              className={cn(
                "w-full truncate text-center type-micro",
                bar.unknown
                  ? "text-state-unknown-foreground"
                  : "text-foreground"
              )}
            >
              {bar.label}
            </span>
          </button>
        </li>
      ))}
    </ul>
  )
}
