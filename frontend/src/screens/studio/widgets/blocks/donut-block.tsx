import { useState } from "react"
import { Cell, Label, Pie, PieChart } from "recharts"

import { ChartContainer, type ChartConfig } from "@/components/ui/chart"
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
  const config = Object.fromEntries(
    parts.map((p) => [p.label, { label: p.label, color: FILL[p.state] }])
  ) satisfies ChartConfig
  return (
    <div className="flex flex-col gap-2 px-2.5">
      <p className="type-label text-muted-foreground">{block.total}</p>
      <ChartContainer config={config} className="aspect-auto h-36 w-full">
        <PieChart accessibilityLayer>
          <Pie
            data={parts}
            dataKey="value"
            nameKey="label"
            innerRadius={44}
            outerRadius={64}
            strokeWidth={2}
            onMouseEnter={(_, i) => setPointed(i)}
            onClick={(_, i) => onPick?.(parts[i].label)}
          >
            {parts.map((p, i) => (
              <Cell
                key={p.label}
                fill={FILL[p.state]}
                fillOpacity={i === pointed ? 1 : 0.55}
              />
            ))}
            <Label
              content={({ viewBox }) => {
                if (!viewBox || !("cx" in viewBox)) return null
                const cx = Number(viewBox.cx ?? 0)
                const cy = Number(viewBox.cy ?? 0)
                return (
                  <text
                    x={cx}
                    y={cy}
                    textAnchor="middle"
                    dominantBaseline="middle"
                  >
                    <tspan
                      x={cx}
                      y={cy - 6}
                      className="fill-strong-foreground type-body-strong"
                    >
                      {shown.value.toLocaleString("en-GB")}
                    </tspan>
                    <tspan
                      x={cx}
                      y={cy + 12}
                      className="fill-muted-foreground type-micro"
                    >
                      {shown.label.toLowerCase()} · {share}%
                    </tspan>
                  </text>
                )
              }}
            />
          </Pie>
        </PieChart>
      </ChartContainer>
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
