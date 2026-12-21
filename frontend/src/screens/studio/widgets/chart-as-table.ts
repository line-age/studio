import type { BlockOf } from "@/data/agent/widget-spec"

type ChartBlock = BlockOf<"bars"> | BlockOf<"area"> | BlockOf<"donut">

const n = (v: number) => v.toLocaleString("en-GB")

/**
 * A word as a column's head says it: the tool sends its words lowercase
 * ("owner", "first shown"), so the first letter is raised; a short unit keeps
 * its case ("km", "mi").
 */
const heading = (word: string) =>
  word.length > 2 ? word.charAt(0).toLocaleUpperCase() + word.slice(1) : word

/**
 * What a donut's parts count where the tool did not say (`unit`), from its
 * whole as the head says it: "46 lines" is Lines, "2,324 sections"
 * Sections, "412 km" km. A whole with no word after its number counts
 * sections.
 */
function unitOf(total: string): string {
  const word = /^[\d,.]+\s+(.+)$/.exec(total.trim())?.[1]
  return word ? heading(word) : "Sections"
}

/**
 * The numbers behind a chart, as the table block draws them (Figma
 * `119:31`): the same groups in the same order, Unknown last as its own row,
 * its name the Unknown word (a null cell). Bars a chart folds into "n others"
 * are each a row here.
 * A chart is never the only way to read its numbers.
 */
export function chartAsTable(block: ChartBlock): BlockOf<"table"> {
  switch (block.kind) {
    case "bars":
      return {
        kind: "table",
        columns: [heading(block.group ?? "Group"), heading(block.unit)],
        // Every group, not folded as the bars are: the table is where the
        // groups a chart folds into "n others" are read.
        rows: [
          ...block.rows.filter((r) => r.label !== null),
          ...block.rows.filter((r) => r.label === null),
        ].map((r) => [r.label, n(r.value)]),
      }
    case "area":
      return {
        kind: "table",
        columns: [
          block.point ? heading(block.point) : "When",
          ...block.series.slice(0, 3).map((s) => s.label),
        ],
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
        columns: [
          heading(block.group ?? "Part"),
          block.unit ? heading(block.unit) : unitOf(block.total),
        ],
        rows: [
          ...block.parts.filter((p) => p.state !== "unknown"),
          ...block.parts.filter((p) => p.state === "unknown"),
        ].map((p) => [p.state === "unknown" ? null : p.label, n(p.value)]),
      }
  }
}
