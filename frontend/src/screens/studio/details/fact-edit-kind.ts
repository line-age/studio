import { BUILD_DATE_ATTRIBUTE } from "@/data/derive"
import { emptyWords } from "@/components/empty-words"
import { isTyped, ruleFor, wordsFor } from "@/data/edit-rules"
import { valueWords } from "@/data/evidence"
import type { Network } from "@/data/schema"
import { attributeStoreKey } from "@/data/store/to-network"
import { writableOnStore } from "@/data/store/write-edits"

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
  | { type: "word"; words: readonly FactWord[] }

/** One of the words a fact is picked from. */
export interface FactWord {
  /** Store's word, which is what is saved. */
  value: string
  /** The word as it reads. */
  label: string
  /** Said beside it in the list: "12 now". */
  note?: string
}

/** The period a status picked with a year holds for: from that year on. */
export const sinceValid = (year: string | undefined) =>
  year ? { valid: `${year}/..` } : {}

/**
 * Why a picked word needs its year: Studio shows the one that holds latest,
 * so one with no year would stay behind the one held now.
 */
export const sinceError = (
  kind: FactEditKind,
  since: string | undefined,
  held: boolean
) =>
  kind.type === "word" && held && !since
    ? "Give the year it holds from: there is a status already."
    : undefined

export function notTypedWords(attribute: string): string | null {
  if (attribute === BUILD_DATE_ATTRIBUTE)
    return "Build date is read from the status."
  if (attribute === "First seen")
    return "First seen is worked out from the maps that show the section."
  const key = attributeStoreKey(attribute)
  const rule = key ? ruleFor(key) : undefined
  return rule && !isTyped(rule) && wordsFor(rule.key).length === 0
    ? emptyWords.notOffered
    : null
}

/** Whether a person can type or pick this fact of a section, in Details as in the table. */
export const typedByHand = (attribute: string) =>
  notTypedWords(attribute) === null && writableOnStore(attribute)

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
  const words = key ? wordsFor(key) : []
  if (words.length > 0)
    return {
      type: "word",
      words: words.map((value) => ({
        value,
        label: valueWords(attribute, value),
      })),
    }
  if (key && NAME_KEYS.has(key)) return { type: "name", suggestions: used }
  return { type: "text" }
}

/** Every value the network holds for a fact, on its pipelines and sections, once each. */
export function usedValues(
  network: Pick<Network, "pipelines" | "sections">,
  attribute: string
): string[] {
  const values = [
    ...network.pipelines.flatMap((p) =>
      p.claims.flatMap((c) =>
        c.attribute === attribute && c.value ? [c.value] : []
      )
    ),
    ...network.sections.flatMap((s) =>
      s.values.flatMap((v) =>
        v.attribute === attribute && v.value && !v.fromPipeline ? [v.value] : []
      )
    ),
  ]
  return [...new Set(values)].sort((a, b) => a.localeCompare(b))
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
