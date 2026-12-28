import { type ListedSection } from "@/data/derive"
import { valueWords } from "@/data/evidence"

interface SharedValues {
  /** Every value known with how many sections have it, most common first. */
  known: { value: string; count: number }[]
  /** How many sections have none. */
  unknown: number
  /** The one value every section has, as kept; null when they differ or one is Unknown. */
  one: string | null
}

/**
 * What a section holds of an attribute, as kept; null for Unknown. Its name is
 * the one it goes by, which may be older than any claim of it.
 */
export function heldValue(
  section: Pick<ListedSection, "values" | "name">,
  attribute: string
): string | null {
  const row = section.values.find((v) => v.attribute === attribute)
  return row?.value ?? (attribute === "Name" ? section.name : null)
}

/** What several sections say about one attribute, taken together. */
export function sharedValues(
  attribute: string,
  sections: readonly Pick<ListedSection, "values" | "name">[]
): SharedValues {
  const counts = new Map<string, number>()
  let unknown = 0
  for (const section of sections) {
    const value = heldValue(section, attribute)
    if (value === null) unknown += 1
    else counts.set(value, (counts.get(value) ?? 0) + 1)
  }
  const sorted = [...counts].sort(
    ([a, n], [b, m]) => m - n || a.localeCompare(b, "en", { numeric: true })
  )
  return {
    known: sorted.map(([value, count]) => ({
      value: valueWords(attribute, value),
      count,
    })),
    unknown,
    one: sorted.length === 1 && unknown === 0 ? sorted[0][0] : null,
  }
}
