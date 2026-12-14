import { Area, AreaChart, CartesianGrid, XAxis } from "recharts"

import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart"
import type { BlockOf } from "@/data/agent/widget-spec"

import { seriesVar } from "../series-colour"

/**
 * Change over time (Figma `118:123`): one point per edition or year, one to
 * three series stacked, never drawn over each other; Unknown is the top band
 * in its orange, so the top edge is the whole. Pointing shows a line at the
 * nearest edition with the stock tooltip.
 */
export function AreaBlock({ block }: { block: BlockOf<"area"> }) {
  const config = Object.fromEntries(
    block.series.map((s) => [
      s.key,
      { label: s.label, color: seriesVar(s.colour) },
    ])
  ) satisfies ChartConfig
  const data = block.points.map((p) => ({ at: p.at, ...p.values }))
  return (
    <div className="px-2.5">
      <ChartContainer config={config} className="aspect-auto h-44 w-full">
        <AreaChart
          accessibilityLayer
          data={data}
          margin={{ left: 0, right: 0 }}
        >
          <CartesianGrid vertical={false} />
          <XAxis
            dataKey="at"
            tickLine={false}
            axisLine={false}
            tickMargin={6}
            interval={0}
            padding={{ left: 14, right: 14 }}
          />
          <ChartTooltip
            cursor
            content={
              <ChartTooltipContent
                indicator="line"
                labelFormatter={(at) => `${String(at)} edition, ${block.unit}`}
              />
            }
          />
          {block.series.map((s) => (
            <Area
              key={s.key}
              dataKey={s.key}
              type="linear"
              stackId="a"
              fill={`var(--color-${s.key})`}
              fillOpacity={0.35}
              stroke={`var(--color-${s.key})`}
            />
          ))}
          <ChartLegend content={<ChartLegendContent />} />
        </AreaChart>
      </ChartContainer>
    </div>
  )
}
