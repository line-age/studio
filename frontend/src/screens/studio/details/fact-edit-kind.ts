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
