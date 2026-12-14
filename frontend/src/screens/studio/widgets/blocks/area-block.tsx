import { useState } from "react"

import type { BlockOf } from "@/data/agent/widget-spec"
import { cn } from "@/lib/utils"

import { SERIES_BG, seriesVar } from "../series-colour"

/** The drawing's own units; the SVG stretches to the block's width. */
const W = 300
const H = 120

/**
 * Change over time (Figma `118:123`): one point per edition or year, one to
 * three series stacked, never drawn over each other; Unknown is the top band
 * in its orange, so the top edge is the whole. Pointing shows a line at the
 * nearest edition and what each series holds there. Drawn in plain SVG; the
 * head's Table switch reads the same numbers to a screen reader.
 */
export function AreaBlock({ block }: { block: BlockOf<"area"> }) {
  const [pointed, setPointed] = useState<number | null>(null)
  const { points, series } = block
  const totals = points.map((p) =>
    series.reduce((sum, s) => sum + (p.values[s.key] ?? 0), 0)
  )
  const most = Math.max(1, ...totals)
  const x = (i: number) =>
    points.length < 2 ? W / 2 : (i / (points.length - 1)) * W
  const y = (v: number) => H - (v / most) * H
  // Each series' band: from the sum below it to the sum with it.
  const bands = series.map((s, k) => {
    const below = points.map((p) =>
      series.slice(0, k).reduce((sum, t) => sum + (p.values[t.key] ?? 0), 0)
    )
    const top = points.map((p, i) => below[i] + (p.values[s.key] ?? 0))
    const upper = top.map((v, i) => `${x(i)},${y(v)}`)
    const lower = below.map((v, i) => `${x(i)},${y(v)}`).reverse()
    return {
      s,
      area: `M${[...upper, ...lower].join("L")}Z`,
      edge: `M${upper.join("L")}`,
    }
  })
  const point = pointed === null ? null : points[pointed]
  return (
    <div className="flex flex-col gap-1.5 px-2.5">
      <div
        className="relative h-36"
        role="img"
        aria-label={`${series.map((s) => s.label).join(" and ")} in ${block.unit}, from ${points[0]?.at ?? ""} to ${points.at(-1)?.at ?? ""}`}
        onMouseMove={(e) => {
          const box = e.currentTarget.getBoundingClientRect()
          const at = (e.clientX - box.left) / Math.max(1, box.width)
          setPointed(Math.round(at * Math.max(0, points.length - 1)))
        }}
        onMouseLeave={() => setPointed(null)}
      >
        <svg
          viewBox={`0 0 ${W} ${H}`}
          preserveAspectRatio="none"
          aria-hidden
          className="size-full overflow-visible"
        >
          {[0.5, 1].map((f) => (
            <line
              key={f}
              x1={0}
              x2={W}
              y1={H - f * H}
              y2={H - f * H}
              className="stroke-border-subtle"
              vectorEffect="non-scaling-stroke"
            />
          ))}
          {bands.map(({ s, area, edge }) => (
            <g key={s.key}>
              <path d={area} fill={seriesVar(s.colour)} fillOpacity={0.35} />
              <path
                d={edge}
                fill="none"
                stroke={seriesVar(s.colour)}
                strokeWidth={1.5}
                vectorEffect="non-scaling-stroke"
              />
            </g>
          ))}
          {pointed !== null ? (
            <line
              x1={x(pointed)}
              x2={x(pointed)}
              y1={0}
              y2={H}
              className="stroke-muted-foreground"
              vectorEffect="non-scaling-stroke"
            />
          ) : null}
        </svg>
        {point && pointed !== null ? (
          <div
            className={cn(
              "pointer-events-none absolute top-0 flex animate-widget-fade flex-col gap-0.5 rounded-md border border-border bg-background px-2 py-1 shadow-popover",
              pointed > (points.length - 1) / 2
                ? "-ml-2 -translate-x-full"
                : "ml-2"
            )}
            style={{ left: `${(x(pointed) / W) * 100}%` }}
          >
            <span className="type-micro text-strong-foreground">
              {point.at} edition, {block.unit}
            </span>
            {series.map((s) => (
              <span
                key={s.key}
                className="flex items-center gap-1.5 type-micro text-muted-foreground"
              >
                <span
                  className={cn("size-2 rounded-sm", SERIES_BG[s.colour])}
                />
                {s.label}
                <span className="ml-auto pl-2 text-foreground tabular-nums">
                  {(point.values[s.key] ?? 0).toLocaleString("en-GB")}
                </span>
              </span>
            ))}
          </div>
        ) : null}
      </div>
      <div className="relative h-4 type-micro text-muted-foreground tabular-nums">
        {points.map((p, i) => (
          <span
            key={p.at}
            className={cn(
              "absolute",
              i === 0
                ? "left-0"
                : i === points.length - 1
                  ? "right-0"
                  : "-translate-x-1/2"
            )}
            style={
              i === 0 || i === points.length - 1
                ? undefined
                : { left: `${(x(i) / W) * 100}%` }
            }
          >
            {p.at}
          </span>
        ))}
      </div>
      <ul className="flex flex-wrap justify-center gap-x-3 gap-y-1">
        {series.map((s) => (
          <li key={s.key} className="flex items-center gap-1.5 type-label">
            <span
              aria-hidden
              className={cn("size-2 rounded-sm", SERIES_BG[s.colour])}
            />
            {s.label}
          </li>
        ))}
      </ul>
    </div>
  )
}
