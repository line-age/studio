import { useState, type CSSProperties } from "react"

import { StatusWord } from "@/components/status-word"
import type { BlockOf } from "@/data/agent/widget-spec"
import { cn } from "@/lib/utils"

import { ChartTooltip } from "../chart-tooltip"
import { amount, NOTHING_TO_SHOW } from "../chart-words"
import { foldBars, mostBars, type Bar } from "../fold-bars"
import { useWidth } from "../use-width"

/** A row's place, for the arrival's 30 ms stagger (`animate-widget-row`). */
function rowStyle(i: number): CSSProperties & { "--row": number } {
  return { "--row": i }
}

/** A bar's fill: the chart's blue, or Unknown's own orange, never paled. */
const fill = (bar: Bar) => (bar.unknown ? "bg-state-unknown" : "bg-chart-1")

/**
 * The longest name an upright bar can say under itself, in characters:
 * about 56 px of small text. A longer name lays the bars down.
 */
const UPRIGHT_NAME = 8

/** The horizontal grid lines behind upright bars: no axis lines. */
const GRID = [1 / 3, 2 / 3]

/**
 * Compare groups (Figma `118:7`, shadcn's Bar Chart with labels): a bar per
 * group, upright when the names are short, lying down when they are long;
 * at most seven, the rest folded into "n others"; Unknown its own orange bar,
 * last, with its word. Grid lines only, 4 px corners, small muted names.
 * Pointing at a bar shows the stock tooltip, dims the others and lights its
 * sections on the map; a click picks it, and the bar picked keeps a quiet
 * mark (its name strong) while its sections stay selected.
 */
export function BarsBlock({
  block,
  arrive = false,
  onPick,
  onPoint,
  isPicked,
}: {
  block: BlockOf<"bars">
  /** First shown: rows follow 30 ms apart and each bar grows from zero. */
  arrive?: boolean
  /**
   * A bar clicked, by its label ("Unknown" for the Unknown bar); a folded
   * "n others" also gives the groups it stands for.
   */
  onPick?: (label: string, keys?: string[]) => void
  /** A bar pointed at or focused, by the groups it stands for; null when left. */
  onPoint?: (keys: string[] | null) => void
  /** Whether a bar's groups are the ones picked and still selected. */
  isPicked?: (keys: readonly string[]) => boolean
}) {
  // Upright bars take the chat's width: a wide chat has room for more.
  const [measure, width] = useWidth<HTMLDivElement>()
  // Upright only while every name fits under its bar; else lying down.
  const across =
    block.direction === "across" ||
    block.rows.some((r) => (r.label?.length ?? 0) > UPRIGHT_NAME)
  const bars = foldBars(block.rows, across ? undefined : mostBars(width))
  const [pointed, setPointed] = useState<number | null>(null)
  const most = Math.max(1, ...bars.map((b) => b.value))
  const dim = (i: number) => pointed !== null && pointed !== i
  const point = (i: number | null) => {
    setPointed(i)
    onPoint?.(i === null ? null : bars[i].keys)
  }
  const pick = (bar: Bar) =>
    bar.keys.length > 1 ? onPick?.(bar.label, bar.keys) : onPick?.(bar.label)
  const name = (bar: Bar, className: string) =>
    bar.unknown ? (
      <StatusWord kind="unknown" className={className} />
    ) : (
      <span className={cn("truncate", className)}>{bar.label}</span>
    )
  const tip = (bar: Bar, className: string) => (
    <ChartTooltip
      className={className}
      title={bar.unknown ? <StatusWord kind="unknown" /> : bar.label}
      rows={[
        {
          key: "value",
          swatch: fill(bar),
          label: block.unit,
          value: amount(bar.value),
        },
      ]}
    />
  )
  const marked = (bar: Bar) => isPicked?.(bar.keys) ?? false
  const handlers = (bar: Bar, i: number) => ({
    "aria-current": marked(bar) || undefined,
    onClick: () => pick(bar),
    onMouseEnter: () => point(i),
    onFocus: () => point(i),
    onBlur: () => point(null),
  })

  if (bars.length === 0) {
    return (
      <p className="px-2.5 type-label text-muted-foreground">
        {NOTHING_TO_SHOW}
      </p>
    )
  }
  if (across) {
    return (
      <ul
        className="flex flex-col gap-2 px-2.5"
        onMouseLeave={() => point(null)}
      >
        {bars.map((bar, i) => (
          <li
            key={i}
            className={cn("relative", arrive && "animate-widget-row")}
            style={rowStyle(i)}
          >
            <button
              type="button"
              {...handlers(bar, i)}
              className="flex w-full items-center gap-2 rounded-sm py-0.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
            >
              <span className="flex w-20 shrink-0 type-label text-foreground @md/widget:w-32">
                {name(
                  bar,
                  marked(bar)
                    ? "type-label-strong text-strong-foreground"
                    : "type-label"
                )}
              </span>{" "}
              <span aria-hidden className="flex h-3.5 min-w-0 flex-1">
                <span
                  className={cn(
                    "h-full min-w-1 rounded-sm transition-opacity duration-100 ease-out",
                    arrive && "animate-widget-bar",
                    fill(bar),
                    dim(i) && "opacity-30"
                  )}
                  style={{
                    ...rowStyle(i),
                    width: `${(bar.value / most) * 100}%`,
                  }}
                />
              </span>
              <span className="min-w-10 shrink-0 text-right type-label text-muted-foreground tabular-nums">
                {amount(bar.value)}
                <span className="sr-only"> {block.unit}</span>
              </span>
            </button>
            {pointed === i
              ? tip(bar, "top-full left-22 mt-1 @md/widget:left-34")
              : null}
          </li>
        ))}
      </ul>
    )
  }
  return (
    <div ref={measure} className="px-2.5">
      <div className="relative h-40">
        {GRID.map((at) => (
          <span
            key={at}
            aria-hidden
            className="absolute inset-x-0 border-t border-border-subtle"
            style={{ bottom: `calc((100% - 1rem) * ${at})` }}
          />
        ))}
        <ul
          className="relative flex h-full items-end gap-2.5 px-1"
          onMouseLeave={() => point(null)}
        >
          {bars.map((bar, i) => (
            <li
              key={i}
              className={cn(
                "relative flex h-full max-w-14 min-w-8 flex-1",
                bar.unknown && i > 0 && "ml-4"
              )}
            >
              <button
                type="button"
                {...handlers(bar, i)}
                className="flex h-full w-full flex-col items-center justify-end gap-0.5 rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
              >
                <span className="sr-only">{bar.label} </span>
                <span className="type-micro text-foreground tabular-nums">
                  {amount(bar.value)}
                  <span className="sr-only"> {block.unit}</span>
                </span>{" "}
                <span
                  aria-hidden
                  className={cn(
                    "w-full rounded-t-sm transition-opacity duration-100 ease-out",
                    arrive && "animate-widget-bar-up",
                    fill(bar),
                    dim(i) && "opacity-30"
                  )}
                  style={{
                    ...rowStyle(i),
                    // The number above takes 1rem of the column.
                    height: `calc((100% - 1rem) * ${bar.value / most})`,
                  }}
                />
              </button>
              {pointed === i
                ? tip(
                    bar,
                    i < bars.length / 2
                      ? "top-0 left-full ml-1"
                      : "top-0 right-full mr-1"
                  )
                : null}
            </li>
          ))}
        </ul>
      </div>
      {/* The names, small and muted, under the bars: no axis line. */}
      <ul aria-hidden className="mt-1.5 flex gap-2.5 px-1">
        {bars.map((bar, i) => (
          <li
            key={i}
            className={cn(
              "flex max-w-14 min-w-8 flex-1 justify-center",
              bar.unknown && i > 0 && "ml-4"
            )}
          >
            {name(
              bar,
              bar.unknown || marked(bar)
                ? "type-micro-strong text-strong-foreground"
                : "type-micro text-muted-foreground"
            )}
          </li>
        ))}
      </ul>
    </div>
  )
}
