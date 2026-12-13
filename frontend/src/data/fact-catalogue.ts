import contract from "./attribute-rules.json"

/*
 * Every fact a filter row can ask about, with its type: the facts of
 * Studio's rules file (store's registry) a section can hold, and the facts
 * Studio works out itself. The type says which comparisons a row offers:
 * text and enum "is", "is any of"; a number or a year "is between", "at
 * least", "at most". Every fact also offers Unknown, cited and a proposal
 * waiting.
 */

type FactType = "text" | "number" | "year" | "enum" | "flag"

interface Fact {
  /** The rules file's key, or Studio's own for a worked-out fact. */
  key: string
  type: FactType
  /** Worked out by Studio, not a claim a source makes: never edited. */
  workedOut: boolean
  /** The one unit a number is compared in (diameter in inches). */
  unit?: string
}

const RULE_TYPES: Record<string, FactType | undefined> = {
  text: "text",
  enum: "enum",
  quantity: "number",
}

/** The rules file's facts a filter can read: no geometry, no links. */
const RULE_FACTS: Fact[] = contract.attributes.flatMap((attribute) => {
  const type = RULE_TYPES[attribute.value_type]
  if (!type) return []
  const unit = attribute.base_unit ?? attribute.units?.[0]
  return [{ key: attribute.key, type, workedOut: false, ...(unit && { unit }) }]
})

/** What Studio works out from a section's claims, line and record. */
const WORKED_OUT: Fact[] = [
  { key: "build_date", type: "year", workedOut: true },
  { key: "first_seen", type: "year", workedOut: true },
  { key: "length", type: "number", workedOut: true, unit: "km" },
  { key: "state", type: "text", workedOut: true },
  // The pipeline a section is confirmed part of: a link, set by a move.
  { key: "pipeline", type: "enum", workedOut: true },
  { key: "traced_by", type: "text", workedOut: true },
  { key: "added", type: "text", workedOut: true },
  { key: "proposed_end", type: "enum", workedOut: true },
  { key: "section_status", type: "enum", workedOut: true },
  { key: "changed_since_review", type: "flag", workedOut: true },
]

export const FACTS: readonly Fact[] = [...RULE_FACTS, ...WORKED_OUT]

/** A fact by its key; undefined for one no filter knows. */
export const factOf = (key: string): Fact | undefined =>
  FACTS.find((fact) => fact.key === key)
