import { factKeyIn } from "@/data/fact-catalogue"
import {
  heldOf,
  type Comparison,
  type FilterRow,
  type ListedSection,
  type SectionCriteria,
} from "@/data/derive"
import { asTypedAgain, type LengthUnit } from "@/data/length-unit"
import type { NetworkWords } from "@/data/network-words"
import { formatDateRange } from "@/lib/date-range"

import { factsFor, type TableColumn } from "./columns"

/*
 * The facts a filter row can ask about in the table, each with
 * its type: the type says which comparisons the row offers. They come from the
 * table's columns, so the filter offers what the table shows.
 */

/**
 * "words" is searched, never picked from a list (each section has its own);
 * "date" is a day. Every section has both, so neither asks about Unknown.
 */
export type FilterFactType =
  "text" | "enum" | "number" | "year" | "words" | "date"

export interface FilterFact {
  key: string
  label: string
  type: FilterFactType
  /** Its values in a sentence: "owners". */
  plural: string
  /** What no value says, where that is not Unknown: "In no pipeline". */
  none?: string
  /** The unit a typed number is in ("mi", "in"); none for a year. */
  unit?: string
  /**
   * How many of the unit a row keeps its numbers in one typed unit is: a
   * length is kept in km and typed in miles. One when it says none.
   */
  perUnit?: number
}

/**
 * The columns given as facts, in their order. With none given, every fact a
 * row can hold, the ones only the Agent or a link asks about too: for wording
 * a row, never for a menu.
 */
export function filterFacts(
  w: NetworkWords,
  lengthUnit: LengthUnit = "km",
  columns: readonly TableColumn[] = factsFor(w)
): FilterFact[] {
  return columns.map((c) => {
    const perUnit = c.filter.perUnit?.(lengthUnit) ?? 1
    return {
      key: c.filter.key ?? c.id,
      label: c.label(w),
      type: c.filter.type,
      plural: c.filter.plural(w),
      ...(c.none && { none: c.none(w) }),
      unit: c.filter.unit?.(w, lengthUnit),
      ...(perUnit !== 1 && { perUnit }),
    }
  })
}

type Measured = Pick<FilterFact, "unit" | "perUnit"> & { type?: FilterFactType }

/** A number a row keeps, as its fact's unit says it, and one typed, as kept. */
export const asTyped = (kept: number, fact: Measured) =>
  fact.perUnit ? asTypedAgain(kept / fact.perUnit) : kept
export const asKept = (typed: number, fact: Measured) =>
  fact.perUnit ? typed * fact.perUnit : typed

/** One end of a range as a sentence says it: "100 mi", "12 in", "1931". */
export const numberWords = (value: number | string, fact?: Measured) => {
  if (fact?.type === "date" && typeof value === "string")
    return formatDateRange(value, value) ?? value
  const said = typeof value === "number" && fact ? asTyped(value, fact) : value
  return fact?.unit ? `${said} ${fact.unit}` : String(said)
}

const VALUE_COMPARISONS: readonly Comparison[] = ["is", "is-not", "any-of"]
const RANGE_COMPARISONS: readonly Comparison[] = [
  "between",
  "at-least",
  "at-most",
]
const EVERY_FACT: readonly Comparison[] = [
  "unknown",
  "cited",
  "proposal-waiting",
]

/** The comparisons a fact offers, in the menu's groups. */
export function comparisonsFor(type: FilterFactType): {
  group: string
  comparisons: readonly Comparison[]
}[] {
  if (type === "words") return [{ group: "Text", comparisons: ["contains"] }]
  if (type === "date") return [{ group: "Day", comparisons: RANGE_COMPARISONS }]
  const own =
    type === "number" || type === "year"
      ? { group: "Number or year", comparisons: RANGE_COMPARISONS }
      : {
          group: "Text",
          comparisons:
            type === "text"
              ? [...VALUE_COMPARISONS, "contains" as const]
              : VALUE_COMPARISONS,
        }
  return [own, { group: "Every fact", comparisons: EVERY_FACT }]
}

const COMPARISON_WORDS: Record<Comparison, string> = {
  is: "is",
  "is-not": "is not",
  "any-of": "is any of",
  contains: "contains",
  between: "is between",
  "at-least": "at least",
  "at-most": "at most",
  unknown: "is Unknown",
  cited: "is cited",
  "proposal-waiting": "has a claim waiting for review",
}

const DAY_WORDS: Partial<Record<Comparison, string>> = {
  "at-least": "is on or after",
  "at-most": "is on or before",
}

export const comparisonWords = (
  c: Comparison,
  fact: { none?: string; type?: FilterFactType } = {}
) => {
  if (c === "unknown" && fact.none) return "is none"
  return (fact.type === "date" && DAY_WORDS[c]) || COMPARISON_WORDS[c]
}

const FIRST_COMPARISON: Record<FilterFactType, Comparison> = {
  text: "any-of",
  enum: "any-of",
  number: "between",
  year: "between",
  words: "contains",
  date: "between",
}

/** A new row for a fact: the comparison it most often wants, nothing chosen yet. */
export function newRow(fact: FilterFact, inAnyGroup = false): FilterRow {
  return {
    fact: fact.key,
    comparison: FIRST_COMPARISON[fact.type],
    values: [],
    low: null,
    high: null,
    inAnyGroup,
    from: "person",
  }
}

/** Whether a comparison is chosen among values (a menu of ticks). */
export const picksValues = (c: Comparison) => VALUE_COMPARISONS.includes(c)
/** Whether a comparison is typed as one or two numbers. */
export const typesNumbers = (c: Comparison) => RANGE_COMPARISONS.includes(c)

/**
 * What a section holds of a fact, as the filter compares it: its words, and
 * its number. The same reading the filter rows hold a section to.
 */
const factHeld = (
  section: ListedSection,
  fact: string,
  criteria: SectionCriteria
) => heldOf(section, fact, criteria)

export interface ValueOption {
  value: string
  label: string
  count: number
}

/**
 * Each value a fact holds among `all`, by label, with how many of
 * `passing` hold it; and how many of `passing` hold none (Unknown, listed
 * last). A value no passing section holds is still listed, at 0.
 */
export function valueOptions(
  fact: string,
  all: readonly ListedSection[],
  passing: readonly ListedSection[],
  criteria: SectionCriteria,
  labelOf: (value: string) => string
): { options: ValueOption[]; unknown: number } {
  const counts = new Map<string, number>()
  for (const section of all)
    for (const t of factHeld(section, fact, criteria).texts) counts.set(t, 0)
  let unknown = 0
  for (const section of passing) {
    const { texts } = factHeld(section, fact, criteria)
    if (texts.length === 0) unknown += 1
    for (const t of new Set(texts)) counts.set(t, (counts.get(t) ?? 0) + 1)
  }
  const options = [...counts]
    .map(([value, count]) => ({ value, label: labelOf(value), count }))
    .sort((a, b) =>
      a.label.localeCompare(b.label, undefined, { numeric: true })
    )
  return { options, unknown }
}

/** Why a row asks nothing of the sections yet, or null when it applies. */
export function rowNote(
  state: "whole" | "needs-value" | "cannot-be-true"
): string | null {
  if (state === "needs-value") return "Not applied yet"
  if (state === "cannot-be-true") return "From is after To"
  return null
}

/** A fact's key as the Group menu words it: "first_seen" is "First seen". */
export const factWords = (key: string) => {
  const words = key.replaceAll("_", " ")
  return words.charAt(0).toLocaleUpperCase() + words.slice(1)
}

export const factLabelIn = (w: NetworkWords) => {
  const facts = filterFacts(w)
  return (key: string) =>
    facts.find((f) => f.key === factKeyIn(key, w))?.label ?? factWords(key)
}

/** A filter row as the builder words it; a tracer is never named. */
export const rowWords = (
  row: FilterRow,
  /** A pipeline's name by its id, as the filter's own list shows it. */
  pipelineName?: (id: string) => string,
  label: (key: string) => string = factWords,
  /** The row's fact, for its unit; a number reads bare without it. */
  fact?: Measured
) => {
  const named =
    row.fact === "pipeline" && pipelineName
      ? row.values.map(pipelineName)
      : row.values
  const values =
    row.fact === "traced_by"
      ? ["a person chosen in Studio"]
      : named.length > 0
        ? [named.join(", ")]
        : [row.low, row.high]
            .filter((v) => v !== null)
            .map((v) => numberWords(v, fact))
  return [
    label(row.fact),
    comparisonWords(row.comparison, { type: fact?.type }),
    values.join(" and "),
    row.keepsUnknown ? "or Unknown" : "",
  ]
    .filter((part) => part !== "")
    .join(" ")
}
