import { useState } from "react"

import type { BlockOf } from "@/data/agent/widget-spec"
import { cn } from "@/lib/utils"

import { across, AREA_WIDTH, labelled } from "../area-axis"
import { ChartLegend } from "../chart-legend"
import { ChartTooltip } from "../chart-tooltip"
import { amount, NOTHING_TO_SHOW } from "../chart-words"
import { SERIES_BG, seriesVar } from "../series-colour"
import { useWidth } from "../use-width"

/** The drawing's height in its own units; its width is the block's, measured. */
const H = 120
/** The horizontal grid lines, as shares of the tallest stack: no axis lines. */
const GRID = [1 / 3, 2 / 3]
/**
 * Change over time (Figma `118:123`, shadcn's Area Chart, stacked): one point
 * per edition or year, at its real year; one to three series stacked, never
 * drawn over each other; Unknown is the top band in its orange, so the top
 * edge is the whole. Grid lines only, the years small and muted. Pointing
 * shows a line at the nearest edition, its points and the stock tooltip, and
 * lights that edition's sections on the map; a click picks the edition. Each
 * edition is also a button, for the keyboard. The head's Table switch reads
 * the same numbers.
 */
export function AreaBlock({
  block,
  onPick,
  onPoint,
}: {
  block: BlockOf<"area">
  /** An edition clicked, by its `at`. */
  onPick?: (at: string) => void
  /** An edition pointed at, by its `at`; null when left. */
  onPoint?: (keys: string[] | null) => void
}) {
  const [pointed, setPointed] = useState<number | null>(null)
  // Drawn at the chat's width: a wider chat draws a wider chart, never a
  // stretched one, and has room for more years under it.
  const [measure, measured] = useWidth<HTMLDivElement>()
  const W = measured || AREA_WIDTH
  const { points, series } = block
  const xs = across(points)
  const totals = points.map((p) =>
    series.reduce((sum, s) => sum + (p.values[s.key] ?? 0), 0)
  )
  const most = Math.max(1, ...totals)
  const x = (i: number) => xs[i] * W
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
      top,
      area: `M${[...upper, ...lower].join("L")}Z`,
      edge: `M${upper.join("L")}`,
    }
  })
  const said = labelled(xs, W)
  const point = (i: number | null) => {
    setPointed(i)
    onPoint?.(i === null ? null : [points[i].at])
  }
  const nearest = (share: number) =>
    xs.reduce(
      (best, at, i) =>
        Math.abs(at - share) < Math.abs(xs[best] - share) ? i : best,
      0
    )
  const shown = pointed === null ? null : points[pointed]
  // One edition alone has no line to draw: its points show without pointing.
  const marked = pointed ?? (points.length === 1 ? 0 : null)
  // What a point is: an edition unless the tool says ("year").
  const pointWord = block.point ?? "edition"
  if (points.length === 0) {
    return (
      <p className="px-2.5 type-label text-muted-foreground">
        {NOTHING_TO_SHOW}
      </p>
    )
  }
  return (
    <div className="flex flex-col gap-2 px-2.5">
      <div
        ref={measure}
        className="relative h-36 cursor-pointer @md/widget:h-44"
        onMouseMove={(e) => {
          const box = e.currentTarget.getBoundingClientRect()
          const at = nearest((e.clientX - box.left) / Math.max(1, box.width))
          if (at !== pointed) point(at)
        }}
        onMouseLeave={() => point(null)}
      >
        <svg
          viewBox={`0 0 ${W} ${H}`}
          preserveAspectRatio="none"
          role="img"
          aria-label={`${series.map((s) => s.label).join(" and ")} in ${block.unit}, from ${points[0]?.at ?? ""} to ${points.at(-1)?.at ?? ""}`}
          className="size-full overflow-visible"
        >
          {GRID.map((f) => (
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
              <path d={area} fill={seriesVar(s.colour)} fillOpacity={0.25} />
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
              className="stroke-border"
              vectorEffect="non-scaling-stroke"
            />
          ) : null}
        </svg>
        {/* The points on each band's edge at the edition pointed at. */}
        {marked !== null
          ? bands.map(({ s, top }) => (
              <span
                key={s.key}
                aria-hidden
                className={cn(
                  "pointer-events-none absolute size-1.5 -translate-1/2 rounded-full",
                  SERIES_BG[s.colour]
                )}
                style={{
                  left: `${xs[marked] * 100}%`,
                  top: `${(y(top[marked]) / H) * 100}%`,
                }}
              />
            ))
          : null}
        {/* Each edition as a button, its column the width between its neighbours. */}
        {points.map((p, i) => {
          const from = i === 0 ? 0 : (xs[i - 1] + xs[i]) / 2
          const to = i === points.length - 1 ? 1 : (xs[i] + xs[i + 1]) / 2
          return (
            <button
              key={p.at}
              type="button"
              aria-label={`${p.at} ${pointWord}: ${series
                .map((s) => `${s.label} ${amount(p.values[s.key] ?? 0)}`)
                .join(", ")} ${block.unit}`}
              onClick={() => onPick?.(p.at)}
              onFocus={() => point(i)}
              onBlur={() => point(null)}
              className="absolute inset-y-0 rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
              style={{ left: `${from * 100}%`, width: `${(to - from) * 100}%` }}
            />
          )
        })}
        {shown && pointed !== null ? (
          <ChartTooltip
            className={cn(
              "top-0",
              xs[pointed] > 0.5 ? "-ml-2 -translate-x-full" : "ml-2"
            )}
            title={`${shown.at} ${pointWord}, ${block.unit}`}
            rows={series.map((s) => ({
              key: s.key,
              swatch: SERIES_BG[s.colour],
              label: s.label,
              value: amount(shown.values[s.key] ?? 0),
            }))}
          />
        ) : null}
      </div>
      <div
        aria-hidden
        className="relative -mt-1 h-4 type-micro text-muted-foreground tabular-nums"
      >
        {points.map((p, i) =>
          said.has(i) ? (
            <span
              key={p.at}
              className={cn(
                "absolute",
                i === pointed && "text-strong-foreground",
                points.length < 2
                  ? "-translate-x-1/2"
                  : xs[i] === 0
                    ? ""
                    : xs[i] === 1
                      ? "-translate-x-full"
                      : "-translate-x-1/2"
              )}
              style={{ left: `${xs[i] * 100}%` }}
            >
              {p.at}
            </span>
          ) : null
        )}
      </div>
      <ChartLegend
        entries={series.map((s) => ({
          key: s.key,
          swatch: SERIES_BG[s.colour],
          label: s.label,
          unknown: s.colour === "unknown",
        }))}
      />
    </div>
  )
}
