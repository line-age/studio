import { BUILD_DATE_ATTRIBUTE } from "@/data/derive"
import { emptyWords } from "@/components/empty-words"
import { isTyped, ruleFor } from "@/data/edit-rules"
import type { Network } from "@/data/schema"
import { attributeStoreKey } from "@/data/store/to-network"

/**
 * What field a fact edits in: a number with its unit beside it, a year, a
 * name with the names already used offered, or plain text. Read from
 * Studio's rules file, so a fact edits the same way wherever it shows.
 */
export type FactEditKind =
  | { type: "text" }
  | { type: "name"; suggestions: readonly string[] }
  | { type: "quantity"; units: readonly string[]; unit: string }
  | { type: "year" }

export function notTypedWords(attribute: string): string | null {
  if (attribute === BUILD_DATE_ATTRIBUTE)
    return "Build date is read from the status."
  if (attribute === "First seen")
    return "First seen is worked out from the maps that show the section."
  const key = attributeStoreKey(attribute)
  const rule = key ? ruleFor(key) : undefined
  return rule && !isTyped(rule) ? emptyWords.notOffered : null
}

/** Names: a person or company, typed again and again. */
const NAME_KEYS = new Set(["name", "owner", "operator"])

/** The field for one fact; `used` are the values the network already holds for it. */
export function factEditKind(
  attribute: string,
  used: readonly string[] = []
): FactEditKind {
  if (attribute === BUILD_DATE_ATTRIBUTE) return { type: "year" }
  const key = attributeStoreKey(attribute)
  const rule = key ? ruleFor(key) : undefined
  if (rule?.value_type === "quantity") {
    const units = rule.units ?? []
    return { type: "quantity", units, unit: rule.base_unit ?? units[0] ?? "" }
  }
  if (key && NAME_KEYS.has(key)) return { type: "name", suggestions: used }
  return { type: "text" }
}

type Holder = Pick<Network, "pipelines" | "sections">

const held = new WeakMap<Holder, ReadonlyMap<string, string[]>>()

function valuesByFact(network: Holder): ReadonlyMap<string, string[]> {
  const sets = new Map<string, Set<string>>()
  const add = (attribute: string, value: string | null) => {
    if (!value) return
    const set = sets.get(attribute)
    if (set) set.add(value)
    else sets.set(attribute, new Set([value]))
  }
  for (const p of network.pipelines)
    for (const c of p.claims) add(c.attribute, c.value)
  for (const s of network.sections)
    for (const v of s.values) if (!v.fromPipeline) add(v.attribute, v.value)
  return new Map(
    [...sets].map(([attribute, set]) => [
      attribute,
      [...set].sort((a, b) => a.localeCompare(b)),
    ])
  )
}

/** Every value the network holds for a fact, on its pipelines and sections, once each. */
export function usedValues(network: Holder, attribute: string): string[] {
  const known = held.get(network) ?? valuesByFact(network)
  held.set(network, known)
  return known.get(attribute) ?? []
}

const QUANTITY = /^(-?\d+(?:\.\d+)?)\s*(\S+)$/

/** A number and its unit apart, where a person can choose between units. */
export function valueParts(
  kind: FactEditKind,
  shown: string | null
): { value: string | null; unit?: string } {
  if (kind.type !== "quantity" || kind.units.length < 2) return { value: shown }
  const match = QUANTITY.exec(shown ?? "")
  return match && kind.units.includes(match[2])
    ? { value: match[1], unit: match[2] }
    : { value: shown }
}
