import {
  heldOf,
  type Comparison,
  type FilterRow,
  type ListedSection,
  type SectionCriteria,
} from "@/data/derive"
import type { NetworkWords } from "@/data/network-words"

/*
 * The facts a filter row can ask about in the table (Figma FactMenu,
 * `13:1199`), each with its type: the type says which comparisons the row
 * offers. Section and Code are left to the search, which finds both.
 */

export type FilterFactType = "text" | "enum" | "number" | "year"

export interface FilterFact {
  key: string
  label: string
  type: FilterFactType
  /** Its values in a sentence: "owners". */
  plural: string
}

/** The facts in the order the menu lists them; the size fact when the network has one. */
export function filterFacts(w: NetworkWords): FilterFact[] {
  return [
    { key: "pipeline", label: w.Line, type: "enum", plural: w.lines },
    { key: "owner", label: "Owner", type: "text", plural: "owners" },
    { key: "operator", label: "Operator", type: "text", plural: "operators" },
    ...(w.size
      ? [
          {
            key: "size",
            label: w.size.attribute,
            type: "number" as const,
            plural: w.size.words,
          },
        ]
      : []),
    { key: "first_seen", label: "First seen", type: "year", plural: "years" },
    { key: "last_seen", label: "Last seen", type: "text", plural: "values" },
    { key: "length", label: "Length", type: "number", plural: "lengths" },
    { key: "traced_by", label: "Traced by", type: "text", plural: "tracers" },
    { key: "state", label: "State", type: "text", plural: "states" },
  ]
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

export const COMPARISON_WORDS: Record<Comparison, string> = {
  is: "is",
  "is-not": "is not",
  "any-of": "is any of",
  contains: "contains",
  between: "is between",
  "at-least": "at least",
  "at-most": "at most",
  unknown: "is Unknown",
  cited: "is cited",
  "proposal-waiting": "has a proposal waiting",
}

/** A new row for a fact: the comparison it most often wants, nothing chosen yet. */
export function newRow(fact: FilterFact, inAnyGroup = false): FilterRow {
  return {
    fact: fact.key,
    comparison:
      fact.type === "number" || fact.type === "year" ? "between" : "any-of",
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

/**
 * Whether a fact tells the sections apart: two of them hold different
 * values, or one holds a value and another none. One that does not is not
 * offered; Pipeline always is (a person may want it whatever it does).
 */
export function factNarrows(
  fact: FilterFact,
  sections: readonly ListedSection[],
  criteria: SectionCriteria
): boolean {
  if (fact.key === "pipeline") return true
  let first: string | null = null
  for (const section of sections) {
    const held = factHeld(section, fact.key, criteria)
    const key = `${held.texts.join("|")}#${held.num ?? ""}`
    if (first === null) first = key
    else if (key !== first) return true
  }
  return false
}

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
