import {
  firstSeenEditionId,
  lengthKm,
  plural,
  type ListedSection,
  yearsWords,
} from "@/data/derive"
import { valueWords } from "@/data/evidence"
import { factLabel, factOf, statedFacts } from "@/data/fact-catalogue"
import {
  fromKm,
  KM_PER,
  wholeLength,
  type LengthUnit,
} from "@/data/length-unit"
import type { NetworkWords } from "@/data/network-words"
import type { Network } from "@/data/schema"
import type { StatesLookup } from "@/data/us-states"
import { formatDateRange } from "@/lib/date-range"

import type { FilterFactType } from "./filter-facts"

/*
 * The table's columns: one per fact a section has. This is the one catalogue
 * of a section's facts in the table: the filter's fact menu and the Group
 * menu are made from it too. A column shows at first only when a section of
 * the network has its value; what Studio works out itself (a length, a state,
 * a build date, a tracer) is asked about in a filter and has no column. A
 * column says what its cell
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
  /** The unit a length is said in; km, as it is measured, when none. */
  lengthUnit?: LengthUnit
}

/**
 * What a column's footer says, each a figure a
 * person acts on: how many sections (once, under Section), how many are
 * Unknown (a click filters to them), the range of years.
 * How many different values there are is left out: it gave the same number under every
 * name and code and told nobody what to do next (the owner, 2026-12-13).
 */
type Footer = "count" | "none" | "unknown" | "years"

export interface TableColumn {
  /** The fact's key: the sort and the address name it so. */
  id: string
  /** The head's words. */
  label: (w: NetworkWords) => string
  /** The head's badge: text, or a number or year. */
  type: "text" | "number"
  /**
   * Width in pixels at first, or wider where the head's name would
   * not fit in it. A person may drag it wider or narrower.
   */
  width: number
  /** The name column: tinted head, the section's name, a click goes to it. */
  name?: boolean
  /** What the cell shows; null is Unknown. */
  text: (s: ListedSection, ctx: ColumnContext) => string | null
  /** What a section with no value says, where that is not Unknown. */
  none?: (w: NetworkWords) => string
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
  /** Whether something is proposed for a fact that is not a claim: a link. */
  proposed?: (s: ListedSection) => boolean
  /**
   * Where a column that is not an attribute is read from: the section's
   * record, a link, or the maps that show it. Absent for an attribute.
   */
  origin?: "record" | "link" | "maps"
  /** A column a set already says: gone on Unplaced and on one pipeline. */
  onAllOnly?: boolean
  /** A fact a filter and the Group menu ask about, with no column of its own. */
  askedOnly?: boolean
  /**
   * The fact as a filter row asks about it: its type (which comparisons)
   * and its values in a sentence. Every column has one, so the filter and
   * the Group menu offer what the table shows.
   */
  filter: {
    type: FilterFactType
    /** The fact a row asks about, where it is not the column's id. */
    key?: string
    plural: (w: NetworkWords) => string
    /** The unit a typed number is in, as the cells write it ("mi", "in"). */
    unit?: (w: NetworkWords, lengthUnit: LengthUnit) => string | undefined
    /** How many of the unit the fact is compared in one typed unit is. */
    perUnit?: (lengthUnit: LengthUnit) => number
  }
  /**
   * The group a section is in, grouped by this fact; null for Unknown.
   * Without it, its cell's value, in the order the column sorts.
   */
  group?: (s: ListedSection, ctx: ColumnContext) => Group | null
}

/** One group of the table, grouped: its id, its words and its place. */
export interface Group {
  id: string
  label: string
  order: number | string
}

const STATED = Symbol("stated")

/** Lengths fall into these bands, in the unit they are said in. */
const BANDS = [
  { below: 10, label: (unit: LengthUnit) => `Under 10 ${unit}` },
  { below: 50, label: (unit: LengthUnit) => `10 to 50 ${unit}` },
  { below: 100, label: (unit: LengthUnit) => `50 to 100 ${unit}` },
  { below: Infinity, label: (unit: LengthUnit) => `100 ${unit} and over` },
]

/** The group a section is in by a column's fact; null for Unknown. */
export function groupOfColumn(
  column: TableColumn,
  s: ListedSection,
  ctx: ColumnContext
): Group | null {
  if (column.group) return column.group(s, ctx)
  const text = column.text(s, ctx)
  if (text === null) return null
  return { id: text, label: text, order: column.sortValue(s, ctx) ?? text }
}

const rowOf = (s: ListedSection, attribute: string | null | undefined) =>
  attribute ? s.values.find((v) => v.attribute === attribute) : undefined

/** The first year a value names ("1931 edition, not on 1937" is 1931). */
function yearIn(text: string): number | undefined {
  const year = /\b(1[6-9]\d\d|2\d\d\d)\b/.exec(text)
  return year ? Number(year[1]) : undefined
}

/**
 * How a claim row sorts: as words, by its quantity's number (in its first
 * unit, so 8 before 10), or by the year it names (Last seen).
 */
type SortBy = "text" | "number" | "year"

/** A column for one of a section's claim rows, by its name. */
function claimColumn(
  id: string,
  attribute: (w: NetworkWords) => string | null,
  width: number,
  sortBy: SortBy = "text"
): Omit<TableColumn, "filter"> {
  return {
    id,
    label: (w) => attribute(w) ?? id,
    type: sortBy === "text" ? "text" : "number",
    width,
    text: (s, { words }) => {
      const row = rowOf(s, attribute(words))
      return row?.value ? valueWords(row.attribute, row.value) : null
    },
    sortValue: (s, { words }) => {
      const row = rowOf(s, attribute(words))
      // Unknown and sources that disagree have no place: last, both ways.
      if (!row?.value || row.conflict) return undefined
      if (sortBy === "number") return row.num
      if (sortBy === "year") return yearIn(row.value)
      return row.value.toLocaleLowerCase()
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

const COLUMNS: readonly (TableColumn | typeof STATED)[] = [
  {
    id: "name",
    label: () => "Section",
    type: "text",
    width: 214,
    name: true,
    // A section no source names goes by its code (the issue's decision 15).
    text: (s) => s.name ?? s.code,
    sortValue: (s) => (s.name ?? s.code).toLocaleLowerCase(),
    footer: "count",
    filter: { type: "words", key: "name_or_code", plural: () => "sections" },
    fixed: "A click on the name goes to the section on the map.",
  },
  {
    id: "added",
    origin: "record",
    label: () => "Created",
    type: "text",
    width: 160,
    text: (s) => (s.addedAt ? formatDateRange(s.addedAt, s.addedAt) : null),
    sortValue: (s) => s.addedAt,
    footer: "none",
    filter: { type: "date", plural: () => "days" },
    fixed: "Created is the day the section was added to Lineage.",
  },
  {
    id: "pipeline",
    label: (w) => w.Line,
    none: (w) => `In no ${w.line}`,
    type: "text",
    width: 176,
    onAllOnly: true,
    proposed: (s) => s.proposedMemberships.length > 0,
    origin: "link",
    text: (s, { network }) => pipelineName(s, network),
    sortValue: (s, { network }) =>
      pipelineName(s, network)?.toLocaleLowerCase() ?? undefined,
    footer: "unknown",
    filter: { type: "enum", plural: (w) => w.lines },
    // Two pipelines may share a name: a group is one pipeline.
    group: (s, { network }) => {
      const name = pipelineName(s, network)
      return s.pipelineId === null || name === null
        ? null
        : { id: s.pipelineId, label: name, order: name.toLocaleLowerCase() }
    },
  },
  STATED,
  {
    ...claimColumn("status", () => "Status", 130),
    filter: { type: "enum", plural: () => "statuses" },
  },
  {
    ...claimColumn("build_date", () => "Build date", 150, "year"),
    filter: { type: "year", plural: () => "years" },
    askedOnly: true,
  },
  {
    id: "first_seen",
    origin: "maps",
    label: () => "First seen",
    type: "number",
    width: 176,
    text: (s, ctx) => {
      const year = firstYear(s, ctx)
      return year === undefined ? null : String(year)
    },
    sortValue: firstYear,
    footer: "years",
    filter: { type: "year", plural: () => "years" },
    fixed: "First seen is worked out from the maps that show the section.",
  },
  {
    ...claimColumn("last_seen", () => "Last seen", 176, "year"),
    origin: "maps",
    footer: "years",
    filter: { type: "text", plural: () => "values" },
  },
  {
    id: "length",
    askedOnly: true,
    label: () => "Length",
    type: "number",
    width: 110,
    text: (s, { lengthUnit = "km" }) => wholeLength(lengthKm(s), lengthUnit),
    sortValue: (s) => lengthKm(s),
    footer: "none",
    filter: {
      type: "number",
      plural: () => "lengths",
      unit: (_, lengthUnit) => lengthUnit,
      perUnit: (lengthUnit) => KM_PER[lengthUnit],
    },
    // Grouped in bands: every length is a group of its own otherwise.
    group: (s, { lengthUnit = "km" }) => {
      const length = fromKm(lengthKm(s), lengthUnit)
      const i = BANDS.findIndex((band) => length < band.below)
      return { id: String(i), label: BANDS[i].label(lengthUnit), order: i }
    },
    fixed: "Length is worked out from the line as traced.",
  },
  {
    id: "state",
    askedOnly: true,
    label: () => "State",
    type: "text",
    width: 140,
    text: (s, { statesOf }) => {
      const states = statesOf.get(s.id) ?? []
      return states.length === 0 ? null : states.join(", ")
    },
    sortValue: (s, { statesOf }) => statesOf.get(s.id)?.[0],
    footer: "unknown",
    filter: { type: "text", plural: () => "states" },
    fixed: "State is worked out from where the line runs.",
  },
  {
    id: "traced_by",
    askedOnly: true,
    label: () => "Traced by",
    type: "text",
    width: 140,
    text: (s) => s.tracedBy?.name ?? null,
    sortValue: (s) => s.tracedBy?.name.toLocaleLowerCase(),
    footer: "unknown",
    filter: { type: "text", plural: () => "tracers" },
    // By who, not by name: two people may share one.
    group: (s) =>
      s.tracedBy
        ? { id: s.tracedBy.id, label: s.tracedBy.name, order: s.tracedBy.name }
        : null,
    fixed: "Who traced a section comes with its line.",
  },
  {
    ...claimColumn("geometry", () => "Geometry", 140),
    filter: { type: "enum", plural: () => "geometries" },
    footer: "none",
  },
]

function quantityColumn(key: string, w: NetworkWords): TableColumn {
  const label = factLabel(key)
  const named = w.size?.key === key ? w.size : null
  return {
    ...claimColumn(key, () => named?.attribute ?? label, 124, "number"),
    filter: {
      type: "number",
      plural: () => named?.words ?? `${label.toLocaleLowerCase()} values`,
      unit: () => named?.unit ?? factOf(key)?.unit,
    },
  }
}

const NAMED_COLUMNS: Record<string, { width: number; plural: string }> = {
  owner: { width: 176, plural: "owners" },
  operator: { width: 150, plural: "operators" },
}

function statedColumn(key: string, w: NetworkWords): TableColumn {
  const type = factOf(key)?.type
  if (type === "number") return quantityColumn(key, w)
  const label = factLabel(key)
  const named = NAMED_COLUMNS[key]
  return {
    ...claimColumn(key, () => label, named?.width ?? 140),
    filter: {
      type: type === "enum" ? "enum" : "text",
      plural: () => named?.plural ?? `${label.toLocaleLowerCase()} values`,
    },
  }
}

/**
 * Every fact of a section the table knows, in its order, with the ones only
 * the Agent or a link asks about (`askedOnly`): no menu offers those.
 */
export const factsFor = (w: NetworkWords): TableColumn[] =>
  COLUMNS.flatMap((column) =>
    column === STATED
      ? statedFacts(w.key)
          .filter((key) => key !== "name")
          .map((key) => statedColumn(key, w))
      : [column]
  )

/**
 * The columns the table can show: every fact but those only asked about,
 * the section's name first, then the ones that are not attributes.
 */
export function columnsFor(w: NetworkWords): TableColumn[] {
  const columns = factsFor(w).filter((column) => !column.askedOnly)
  return [
    ...columns.filter((column) => column.name || column.origin),
    ...columns.filter((column) => !column.name && !column.origin),
  ]
}

/**
 * What a column that is not an attribute says of itself: a word for its
 * head, and a sentence naming where in the database it is read from.
 */
export function originWords(
  column: Pick<TableColumn, "origin">,
  w: NetworkWords
): { word: string; note: string } | undefined {
  switch (column.origin) {
    case "record":
      return {
        word: "record",
        note: "Part of the section's record (feature), not an attribute.",
      }
    case "link":
      return {
        word: "link",
        note: `A link to the section's ${w.line} (feature_link), not an attribute.`,
      }
    case "maps":
      return {
        word: "maps",
        note: "Read from the dates of the maps cited for the section (source), not an attribute.",
      }
    default:
      return undefined
  }
}

/**
 * Whether any of the sections has the column's value, or a proposal for it:
 * a column shows at first only when one does. A section always has a name.
 */
export const heldBy = (
  column: TableColumn,
  sections: readonly ListedSection[],
  ctx: ColumnContext
): boolean =>
  column.name === true ||
  sections.some(
    (s) =>
      column.text(s, ctx) !== null ||
      (column.proposals?.(s, ctx.words) ?? 0) > 0 ||
      column.proposed?.(s) === true
  )

/**
 * One column's footer over the sections shown, in words; null for none.
 * An "unknown" footer is counted by the filter itself (`is Unknown`), so
 * its figure and the rows a click leaves always agree: not here.
 */
export function footerOf(
  column: TableColumn,
  sections: readonly ListedSection[],
  ctx: ColumnContext
): string | null {
  switch (column.footer) {
    case "count":
      return plural(sections.length, "section")
    case "none":
    case "unknown":
      return null
    case "years": {
      const years = sections.flatMap((s) => {
        const value = column.sortValue(s, ctx)
        return typeof value === "number" ? [value] : []
      })
      return yearsWords(years)
    }
  }
}
