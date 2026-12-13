import {
  firstSeenEditionId,
  formatCount,
  lengthKm,
  type ListedSection,
} from "@/data/derive"
import type { NetworkWords } from "@/data/network-words"
import type { Network } from "@/data/schema"
import type { StatesLookup } from "@/data/us-states"

/*
 * The table's columns (Figma Table, `6:686`): one per fact a section has,
 * in the order the Figma table lists them. A column says what its cell
 * shows, how it sorts, what its footer sums up, and whether a person may
 * edit it where it is. Unknown is null here and the orange word on the
 * screen, never a blank.
 */

/** What a column needs beyond the section to word it. */
export interface ColumnContext {
  network: Network
  words: NetworkWords
  editionYears: ReadonlyMap<string, number>
  statesOf: StatesLookup
}

/** What a column's footer sums up (Figma TableFooter, `6:410`). */
type Footer = "unique" | "unknown" | "sum-km" | "years"

export interface TableColumn {
  /** The fact's key: the sort and the address name it so. */
  id: string
  /** The head's words. */
  label: (w: NetworkWords) => string
  /** The head's badge: text, or a number or year. */
  type: "text" | "number"
  /** Width in pixels, as Figma draws it. */
  width: number
  /** The name column: tinted head, the section's name, a click goes to it. */
  name?: boolean
  /** What the cell shows; null is Unknown. */
  text: (s: ListedSection, ctx: ColumnContext) => string | null
  /** What it sorts by; undefined sorts last both ways (Unknown, a conflict). */
  sortValue: (
    s: ListedSection,
    ctx: ColumnContext
  ) => number | string | undefined
  footer: Footer
  /** The claim row a cell edit writes; absent for a fact nobody types. */
  attribute?: (w: NetworkWords) => string | null
  /** Why a cell does not edit, in one sentence, for one that does not. */
  fixed?: string
  /** Proposals waiting on the cell's fact. */
  proposals?: (s: ListedSection, w: NetworkWords) => number
  /** A column a set already says: gone on Unplaced and on one pipeline. */
  onAllOnly?: boolean
}

const rowOf = (s: ListedSection, attribute: string | null | undefined) =>
  attribute ? s.values.find((v) => v.attribute === attribute) : undefined

/** A column for one of a section's claim rows, by its name. */
function claimColumn(
  id: string,
  attribute: (w: NetworkWords) => string | null,
  width: number,
  type: "text" | "number" = "text"
): TableColumn {
  return {
    id,
    label: (w) => attribute(w) ?? id,
    type,
    width,
    text: (s, { words }) => rowOf(s, attribute(words))?.value ?? null,
    sortValue: (s, { words }) => {
      const row = rowOf(s, attribute(words))
      if (!row?.value || row.conflict) return undefined
      return type === "number" ? row.num : row.value.toLocaleLowerCase()
    },
    footer: "unknown",
    attribute,
    proposals: (s, w) => rowOf(s, attribute(w))?.proposals ?? 0,
  }
}

const firstYear = (s: ListedSection, ctx: ColumnContext) => {
  const first = firstSeenEditionId(s, ctx.editionYears)
  return first === null ? undefined : ctx.editionYears.get(first)
}

const pipelineName = (s: ListedSection, network: Network) => {
  const line = network.pipelines.find((p) => p.id === s.pipelineId)
  return line ? (line.name ?? line.code) : null
}

export const COLUMNS: readonly TableColumn[] = [
  {
    id: "name",
    label: () => "Section",
    type: "text",
    width: 214,
    name: true,
    // A section no source names goes by its code (the issue's decision 15).
    text: (s) => s.name ?? s.code,
    sortValue: (s) => (s.name ?? s.code).toLocaleLowerCase(),
    footer: "unique",
    fixed: "A click on the name goes to the section on the map.",
  },
  {
    id: "code",
    label: () => "Code",
    type: "text",
    width: 116,
    text: (s) => s.code,
    sortValue: (s) => s.code,
    footer: "unique",
    fixed: "A code is given by Lineage, not by a source.",
  },
  {
    id: "pipeline",
    label: (w) => w.Line,
    type: "text",
    width: 176,
    onAllOnly: true,
    text: (s, { network }) => pipelineName(s, network),
    sortValue: (s, { network }) =>
      pipelineName(s, network)?.toLocaleLowerCase() ?? undefined,
    footer: "unique",
  },
  claimColumn("owner", () => "Owner", 176),
  claimColumn("operator", () => "Operator", 150),
  claimColumn("size", (w) => w.size?.attribute ?? null, 100, "number"),
  {
    id: "first_seen",
    label: () => "First seen",
    type: "number",
    width: 110,
    text: (s, ctx) => {
      const year = firstYear(s, ctx)
      return year === undefined ? null : String(year)
    },
    sortValue: firstYear,
    footer: "years",
    fixed: "First seen is worked out from the maps that show the section.",
  },
  claimColumn("last_seen", () => "Last seen", 110, "number"),
  {
    id: "length",
    label: () => "Length",
    type: "number",
    width: 100,
    text: (s) => `${formatCount(Math.round(lengthKm(s)))} km`,
    sortValue: (s) => lengthKm(s),
    footer: "sum-km",
    fixed: "Length is worked out from the line as traced.",
  },
  {
    id: "state",
    label: () => "State",
    type: "text",
    width: 140,
    text: (s, { statesOf }) => {
      const states = statesOf.get(s.id) ?? []
      return states.length === 0 ? null : states.join(", ")
    },
    sortValue: (s, { statesOf }) => statesOf.get(s.id)?.[0],
    footer: "unique",
    fixed: "State is worked out from where the line runs.",
  },
  {
    id: "traced_by",
    label: () => "Traced by",
    type: "text",
    width: 140,
    text: (s) => s.tracedBy?.name ?? null,
    sortValue: (s) => s.tracedBy?.name.toLocaleLowerCase(),
    footer: "unique",
    fixed: "Who traced a section comes with its line.",
  },
]

/** The columns this network has: no size column where it has no size fact. */
export const columnsFor = (w: NetworkWords) =>
  COLUMNS.filter((column) => column.id !== "size" || w.size !== null)

/** One column's footer over the sections shown, in words. */
export function footerOf(
  column: TableColumn,
  sections: readonly ListedSection[],
  ctx: ColumnContext
): string {
  const texts = sections.map((s) => column.text(s, ctx))
  switch (column.footer) {
    case "unique":
      return `Unique values: ${formatCount(new Set(texts.filter((t) => t !== null)).size)}`
    case "unknown":
      return `Unknown: ${formatCount(texts.filter((t) => t === null).length)}`
    case "sum-km": {
      const km = sections.reduce((sum, s) => sum + lengthKm(s), 0)
      return `Sum: ${formatCount(Math.round(km))} km`
    }
    case "years": {
      const years = sections.flatMap((s) => {
        const value = column.sortValue(s, ctx)
        return typeof value === "number" ? [value] : []
      })
      if (years.length === 0) return `Unknown: ${formatCount(sections.length)}`
      const low = Math.min(...years)
      const high = Math.max(...years)
      return low === high ? String(low) : `${low} to ${high}`
    }
  }
}
