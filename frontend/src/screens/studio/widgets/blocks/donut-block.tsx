import { useState } from "react"

import type { BlockOf } from "@/data/agent/widget-spec"
import { cn } from "@/lib/utils"

import { ChartLegend } from "../chart-legend"
import { amount } from "../chart-words"
import { shareWords } from "../share-words"

type Part = BlockOf<"donut">["parts"][number]

type Colour = { fill: string; swatch: string }

/** A state's own colour: its word says it too. */
const STATE: Record<Exclude<Part["state"], "other">, Colour> = {
  cited: { fill: "var(--state-cited)", swatch: "bg-state-cited" },
  proposed: { fill: "var(--state-proposed)", swatch: "bg-state-proposed" },
  unknown: { fill: "var(--state-unknown)", swatch: "bg-state-unknown" },
}
/**
 * The parts that are not a state (groups of any fact: owners, voltages), in
 * the order sent: the first the chart's grey-blue as Figma draws it, each
 * after it a colour of its own, so no two groups share one.
 */
const OTHERS: readonly Colour[] = [
  { fill: "var(--chart-3)", swatch: "bg-chart-3" },
  { fill: "var(--chart-1)", swatch: "bg-chart-1" },
  { fill: "var(--chart-2)", swatch: "bg-chart-2" },
  { fill: "var(--chart-4)", swatch: "bg-chart-4" },
]

/** Each part's colour: its state's, or the next of the others'. */
function coloursOf(parts: readonly Part[]): Colour[] {
  let other = 0
  return parts.map((p) =>
    p.state === "other" ? OTHERS[other++ % OTHERS.length] : STATE[p.state]
  )
}

/** A part's name in the middle: a state's word lowered ("cited"), a group's as sent. */
const middleName = (p: Part) =>
  p.state === "other" ? p.label : p.label.toLowerCase()

/** A ring's part from one angle to another (radians, clockwise from the top). */
function arc(from: number, to: number, outer: number, inner: number): string {
  // A whole ring cannot be one arc: stop just short of the start.
  const end = to - from >= Math.PI * 2 ? to - 0.0001 : to
  const at = (a: number, r: number) =>
    `${(Math.sin(a) * r).toFixed(3)},${(-Math.cos(a) * r).toFixed(3)}`
  const large = end - from > Math.PI ? 1 : 0
  return [
    `M${at(from, outer)}`,
    `A${outer},${outer} 0 ${large} 1 ${at(end, outer)}`,
    `L${at(end, inner)}`,
    `A${inner},${inner} 0 ${large} 0 ${at(from, inner)}`,
    "Z",
  ].join("")
}

/** The ring's two radii and the gap between parts, in the drawing's units. */
const OUTER = 64
const INNER = 48
const GAP = 0.03

/**
 * Parts of one whole (Figma `118:197`, shadcn's Pie Chart, donut with text):
 * one to four parts that add up, Unknown always a part, last. The middle
 * says the first part and its share ("1,640" over "cited · 71%"); the whole
 * is in the widget's head. Pointing at a part, here or in the legend, puts
 * its number in the middle, dims the others and lights its sections on the
 * map; a click picks it. Each state colour comes with its word and its number
 * in the legend.
 */
export function DonutBlock({
  block,
  onPick,
  onPoint,
}: {
  block: BlockOf<"donut">
  /** A part clicked, by its label. */
  onPick?: (label: string) => void
  /** A part pointed at, by its label; null when left. */
  onPoint?: (keys: string[] | null) => void
}) {
  const parts = [
    ...block.parts.filter((p) => p.state !== "unknown"),
    ...block.parts.filter((p) => p.state === "unknown"),
  ]
  const colours = coloursOf(parts)
  const whole = parts.reduce((sum, p) => sum + p.value, 0)
  const [pointed, setPointed] = useState<number | null>(null)
  const shown = parts[pointed ?? 0]
  const starts = parts.map((_, i) =>
    parts.slice(0, i).reduce((sum, p) => sum + p.value, 0)
  )
  const point = (i: number | null) => {
    setPointed(i)
    onPoint?.(i === null ? null : [parts[i].label])
  }
  return (
    // Wide, the legend stands beside the ring and lists one part a line.
    <div className="flex flex-col gap-2 px-2.5 @md/widget:flex-row @md/widget:items-center @md/widget:gap-6">
      <div className="relative mx-auto size-36 shrink-0 @md/widget:mx-0">
        <svg
          viewBox={`${-OUTER} ${-OUTER} ${OUTER * 2} ${OUTER * 2}`}
          aria-hidden
          className="size-full overflow-visible"
          onMouseLeave={() => point(null)}
        >
          {parts.map((p, i) => {
            const from = (starts[i] / (whole || 1)) * Math.PI * 2
            const to = ((starts[i] + p.value) / (whole || 1)) * Math.PI * 2
            const gap = parts.length > 1 && to - from > GAP * 2 ? GAP : 0
            return (
              <path
                key={i}
                d={arc(from + gap / 2, to - gap / 2, OUTER, INNER)}
                fill={colours[i].fill}
                fillOpacity={pointed === null || pointed === i ? 1 : 0.4}
                className={cn(
                  // The part pointed at grows about 3 px outward from the
                  // centre (Figma `114:1422`, strip 5); the others step back.
                  // In the view box the origin (0, 0) is the centre.
                  "origin-top-left cursor-pointer transition-[fill-opacity,scale] duration-100 ease-out [transform-box:view-box]",
                  pointed === i && "motion-safe:scale-[1.04]"
                )}
                onMouseEnter={() => point(i)}
                onClick={() => onPick?.(p.label)}
              />
            )
          })}
        </svg>
        <p
          data-testid="donut-middle"
          className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center"
        >
          <span className="type-heading text-strong-foreground tabular-nums">
            {amount(shown.value)}
          </span>
          {/* A long name is cut to stay inside the ring; the legend has it whole. */}
          <span className="flex max-w-26 type-micro whitespace-pre text-muted-foreground">
            <span className="truncate">{middleName(shown)}</span>
            <span className="shrink-0">
              {` · ${shareWords(shown.value, whole)}`}
            </span>
          </span>
        </p>
      </div>
      <ChartLegend
        entries={parts.map((p, i) => ({
          key: p.label,
          swatch: colours[i].swatch,
          label: p.label,
          unknown: p.state === "unknown",
          value: amount(p.value),
        }))}
        onPick={onPick}
        className="@md/widget:flex-1 @md/widget:flex-col @md/widget:items-start @md/widget:gap-y-1.5"
        onPoint={(key) =>
          point(key === null ? null : parts.findIndex((p) => p.label === key))
        }
      />
    </div>
  )
}
