import type { BlockOf } from "@/data/agent/widget-spec"

import { foldBars } from "./fold-bars"

type ChartBlock = BlockOf<"bars"> | BlockOf<"area"> | BlockOf<"donut">

const n = (v: number) => v.toLocaleString("en-GB")

/**
 * The numbers behind a chart, as the table block draws them (Figma
 * `119:31`): the same groups in the same order, Unknown last as its own row,
 * its name the Unknown word (a null cell).
 * A chart is never the only way to read its numbers.
 */
export function chartAsTable(block: ChartBlock): BlockOf<"table"> {
  switch (block.kind) {
    case "bars":
      return {
        kind: "table",
        columns: ["Group", block.unit],
        rows: foldBars(block.rows).map((b) => [
          b.unknown ? null : b.label,
          n(b.value),
        ]),
      }
    case "area":
      return {
        kind: "table",
        columns: ["When", ...block.series.slice(0, 3).map((s) => s.label)],
        rows: block.points.map((p) => [
          p.at,
          ...block.series
            .slice(0, 3)
            .map((s) =>
              p.values[s.key] === undefined ? null : n(p.values[s.key])
            ),
        ]),
      }
    case "donut":
      return {
        kind: "table",
        columns: ["Part", "Sections"],
        rows: [
          ...block.parts.filter((p) => p.state !== "unknown"),
          ...block.parts.filter((p) => p.state === "unknown"),
        ].map((p) => [p.state === "unknown" ? null : p.label, n(p.value)]),
      }
  }
}
