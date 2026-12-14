import { useState } from "react"

import type { BlockOf } from "@/data/agent/widget-spec"
import { cn } from "@/lib/utils"

type Part = BlockOf<"donut">["parts"][number]

const FILL: Record<Part["state"], string> = {
  cited: "var(--state-cited)",
  proposed: "var(--state-proposed)",
  unknown: "var(--state-unknown)",
  other: "var(--chart-3)",
}
const SWATCH: Record<Part["state"], string> = {
  cited: "bg-state-cited",
  proposed: "bg-state-proposed",
  unknown: "bg-state-unknown",
  other: "bg-chart-3",
}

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
const INNER = 44
const GAP = 0.03

/**
 * Parts of one whole (Figma `118:197`): two to four parts that add up, Unknown
 * always a part, last. Each state colour comes with its word in the legend.
 * The middle says the first part's share; pointing at a part puts its number
 * there. A click picks the part.
 */
export function DonutBlock({
  block,
  onPick,
}: {
  block: BlockOf<"donut">
  /** A part clicked, by its label. */
  onPick?: (label: string) => void
}) {
  const parts = [
    ...block.parts.filter((p) => p.state !== "unknown"),
    ...block.parts.filter((p) => p.state === "unknown"),
  ]
  const whole = parts.reduce((sum, p) => sum + p.value, 0) || 1
  const [pointed, setPointed] = useState(0)
  const shown = parts[pointed] ?? parts[0]
  const share = Math.round((shown.value / whole) * 100)
  const starts = parts.map((_, i) =>
    parts.slice(0, i).reduce((sum, p) => sum + p.value, 0)
  )
  return (
    <div className="flex flex-col gap-2 px-2.5">
      <p className="type-label text-muted-foreground">{block.total}</p>
      <div className="relative mx-auto size-36">
        <svg
          viewBox={`${-OUTER} ${-OUTER} ${OUTER * 2} ${OUTER * 2}`}
          aria-hidden
          className="size-full"
          onMouseLeave={() => setPointed(0)}
        >
          {parts.map((p, i) => {
            const from = (starts[i] / whole) * Math.PI * 2
            const to = ((starts[i] + p.value) / whole) * Math.PI * 2
            const gap = parts.length > 1 && to - from > GAP * 2 ? GAP : 0
            return (
              <path
                key={p.label}
                d={arc(from + gap / 2, to - gap / 2, OUTER, INNER)}
                fill={FILL[p.state]}
                fillOpacity={i === pointed ? 1 : 0.55}
                className="cursor-pointer transition-[fill-opacity] duration-100 ease-out"
                onMouseEnter={() => setPointed(i)}
                onClick={() => onPick?.(p.label)}
              />
            )
          })}
        </svg>
        <p className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="type-body-strong text-strong-foreground tabular-nums">
            {shown.value.toLocaleString("en-GB")}
          </span>
          <span className="type-micro text-muted-foreground">
            {shown.label.toLowerCase()} · {share}%
          </span>
        </p>
      </div>
      <ul className="flex flex-wrap gap-x-3 gap-y-1">
        {parts.map((p, i) => (
          <li key={p.label}>
            <button
              type="button"
              onMouseEnter={() => setPointed(i)}
              onFocus={() => setPointed(i)}
              onClick={() => onPick?.(p.label)}
              className="flex items-center gap-1.5 rounded-sm type-label outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
            >
              <span
                aria-hidden
                className={cn("size-2 rounded-sm", SWATCH[p.state])}
              />
              <span className="text-foreground">{p.label}</span>
              <span className="text-muted-foreground tabular-nums">
                {p.value.toLocaleString("en-GB")}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
