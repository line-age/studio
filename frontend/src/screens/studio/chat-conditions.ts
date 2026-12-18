import {
  NO_CRITERIA,
  rowsOf,
  type FilterRow,
  type SectionCriteria,
} from "@/data/derive"
import type { Section } from "@/data/schema"
import { keysOf } from "@/lib/records"

import { FILTERS, type FilterState, type FilterWords } from "./filters"
import { factWords, type FilterFact } from "./table/filter-facts"
import { leaves, SCOPE_WORD } from "./view-change"

/*
 * The filter the chat set, as its widget reads it (Figma `121:246`): one
 * condition per part still on the screen, each a fact, how it compares and
 * a value, and the state that takes it away. Read from the screen's own
 * filters, never from a copy: a condition the person took away elsewhere is
 * gone here too. Pure.
 */

interface ChatCondition {
  fact: string
  comparison: string
  /** null is Unknown; "" is no value at all ("has a claim waiting for review"). */
  value: string | null
  /** The filters with this condition taken away. */
  remove: Partial<FilterState>
}

/** Two rows are one condition whether or not they keep Unknown values. */
export const sameRow = (a: FilterRow, b: FilterRow) =>
  JSON.stringify({ ...a, keepsUnknown: false }) ===
  JSON.stringify({ ...b, keepsUnknown: false })

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

interface Words extends FilterWords {
  /** The table's facts, for their labels and units. */
  facts: readonly FilterFact[]
}

/** The network's size fact, by the table's key or store's ("diameter"). */
const isSize = (fact: string, words: Words) =>
  fact === "size" || fact === words.size?.key

/** A fact's name as the table's filter builder shows it. */
function factLabel(fact: string, words: Words): string {
  if (fact === "*") return "A section"
  if (isSize(fact, words) && words.size) return words.size.attribute
  return words.facts.find((f) => f.key === fact)?.label ?? factWords(fact)
}

/** One row as a sentence in three parts. */
function conditionOf(
  row: FilterRow,
  words: Words
): Omit<ChatCondition, "remove"> {
  const fact = factLabel(row.fact, words)
  const unit = isSize(row.fact, words)
    ? words.size?.unit
    : words.facts.find((f) => f.key === row.fact)?.unit
  const end = (v: number | string | null) =>
    v === null ? "" : unit ? `${v} ${unit}` : String(v)
  const named = row.values.map((v) =>
    row.fact === "first_seen"
      ? words.editionLabel(v)
      : row.fact === "pipeline" && words.pipelineName
        ? words.pipelineName(v)
        : row.fact === "traced_by"
          ? "a person chosen in Studio"
          : v
  )
  switch (row.comparison) {
    case "unknown":
      return { fact, comparison: "is", value: null }
    case "cited":
      return { fact, comparison: "is", value: "cited" }
    case "proposal-waiting":
      return { fact, comparison: "has a claim waiting for review", value: "" }
    case "between":
      return {
        fact,
        comparison: "between",
        value: `${end(row.low)} and ${end(row.high)}`,
      }
    case "at-least":
      return { fact, comparison: "at least", value: end(row.low) }
    case "at-most":
      return { fact, comparison: "at most", value: end(row.high) }
    case "is-not":
      return { fact, comparison: "is not", value: named.join(", ") }
    case "contains":
      return { fact, comparison: "contains", value: named.join(", ") }
    case "is":
    case "any-of":
      return {
        fact,
        comparison: named.length > 1 ? "is any of" : "is",
        value: named.join(", "),
      }
  }
}

/**
 * The conditions of what the chat set (`set`) that the screen still holds,
 * in the order the plan has them: the switch, the panel's filters, then the
 * Agent's rows.
 */
export function conditionsOf(
  set: Partial<FilterState>,
  state: FilterState,
  words: Words
): ChatCondition[] {
  const out: ChatCondition[] = []
  if (set.scope && state.scope === set.scope)
    out.push({
      fact: "Left list",
      comparison: "on",
      value: SCOPE_WORD[set.scope],
      remove: { scope: "all" },
    })
  for (const filter of FILTERS) {
    const keys = keysOf(filter.off)
    if (!keys.some((key) => key in set)) continue
    if (!keys.every((key) => !(key in set) || same(set[key], state[key])))
      continue
    // The panel's filter as the rows it asks for: "First seen is 1931".
    const asked = rowsOf({ ...NO_CRITERIA, ...filter.criteria(state) })
    for (const row of asked)
      out.push({ ...conditionOf(row, words), remove: filter.off })
  }
  for (const mine of set.rows ?? []) {
    const held = state.rows.find((row) => sameRow(row, mine))
    if (!held) continue
    out.push({
      ...conditionOf(held, words),
      remove: { rows: state.rows.filter((row) => row !== held) },
    })
  }
  return out
}

/** Comparisons an Unknown value can never pass on its own. */
const ON_A_VALUE = new Set([
  "is",
  "any-of",
  "contains",
  "between",
  "at-least",
  "at-most",
])

interface UnknownLeftOut {
  /** The Agent's row on the screen whose Unknown sections the band is about. */
  row: FilterRow
  fact: string
  /** Sections the screen shows that pass every other condition and are Unknown on it. */
  count: number
  kept: boolean
}

/**
 * The first of the chat's rows on a value that leaves out sections whose
 * value is Unknown (or keeps them in): which, and how many. None when no
 * section is Unknown on it.
 */
export function unknownLeftOut(
  set: Partial<FilterState>,
  state: FilterState,
  sections: readonly Section[],
  criteria: SectionCriteria,
  inSwitch: (section: Section) => boolean,
  words: Words
): UnknownLeftOut | null {
  for (const mine of set.rows ?? []) {
    const row = state.rows.find((r) => sameRow(r, mine))
    if (!row || !ON_A_VALUE.has(row.comparison)) continue
    const asUnknown: FilterRow = {
      ...row,
      comparison: "unknown",
      values: [],
      low: null,
      high: null,
      keepsUnknown: false,
    }
    const count = leaves(
      { ...state, rows: state.rows.map((r) => (r === row ? asUnknown : r)) },
      sections,
      criteria,
      inSwitch
    ).length
    if (count > 0)
      return {
        row,
        fact: factLabel(row.fact, words),
        count,
        kept: row.keepsUnknown ?? false,
      }
  }
  return null
}
