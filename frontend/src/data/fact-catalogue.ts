import contract from "./attribute-rules.json"
import type { NetworkWords } from "./network-words"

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
  /** The one unit a number is compared in, the rules file's first. */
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

const STATED_TYPES = new Set(["text", "enum", "quantity"])
const READ_AS_BUILT = "status"

function statedOn(kind: string, network?: string): readonly string[] {
  return contract.attributes.flatMap((a) => {
    const networks: readonly string[] | null = a.networks
    const words: readonly string[] | null = a.enum_values
    const stated =
      a.feature_kinds.includes(kind) &&
      STATED_TYPES.has(a.value_type) &&
      (a.value_type !== "enum" || (words?.length ?? 0) > 0) &&
      (networks === null || network === undefined || networks.includes(network))
    return stated ? [a.key] : []
  })
}

export const statedFacts = (network?: string): readonly string[] =>
  statedOn("section", network).filter((key) => key !== READ_AS_BUILT)

export const lineFacts = (network?: string): readonly string[] => [
  ...statedOn("line", network).filter((key) => key !== READ_AS_BUILT),
  READ_AS_BUILT,
]

export const quantitiesOf = (network: string): readonly string[] =>
  statedFacts(network).filter((key) => factOf(key)?.type === "number")

export function factKeyIn(key: string, w: NetworkWords): string {
  if (key !== "size") return key
  const quantities = quantitiesOf(w.key)
  const size = w.size?.key
  return (size && quantities.includes(size) ? size : quantities[0]) ?? key
}

export function factLabel(key: string): string {
  const words = key.replaceAll("_", " ")
  return words.charAt(0).toLocaleUpperCase() + words.slice(1)
}

const READ_FROM_MAPS = ["First seen", "Last seen", "Geometry"]

export const sectionAttributes = (network: string): readonly string[] => [
  ...statedFacts(network)
    .filter((key) => key !== "name")
    .map(factLabel),
  factLabel(READ_AS_BUILT),
  "Build date",
  ...READ_FROM_MAPS,
]

export const lineAttributes = (network: string): readonly string[] =>
  lineFacts(network).map(factLabel)

const STATED_LABELS = new Map(statedFacts().map((key) => [factLabel(key), key]))

export const statedKeyOf = (label: string): string | undefined =>
  STATED_LABELS.get(label)
