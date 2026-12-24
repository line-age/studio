import { formatCount, type ListedSection } from "@/data/derive"
import { valueWords } from "@/data/evidence"

const SHOWN = 3

interface SharedValues {
  /** The values known, most common first: "12 in, 16 in and 2 more"; null when all are Unknown. */
  words: string | null
  /** "2 of 4 Unknown"; undefined when none is, or when all are. */
  unknown: string | undefined
  /** The one value every section has; null when they differ or one is Unknown. */
  one: string | null
}

/** What several sections say about one attribute, taken together. */
export function sharedValues(
  attribute: string,
  sections: readonly Pick<ListedSection, "values">[]
): SharedValues {
  const counts = new Map<string, number>()
  let missing = 0
  for (const section of sections) {
    const value = section.values.find((v) => v.attribute === attribute)?.value
    if (value == null) missing += 1
    else counts.set(value, (counts.get(value) ?? 0) + 1)
  }
  const known = [...counts]
    .sort(
      ([a, n], [b, m]) => m - n || a.localeCompare(b, "en", { numeric: true })
    )
    .map(([value]) => value)
  if (known.length === 0) return { words: null, unknown: undefined, one: null }
  const shown = known
    .slice(0, SHOWN)
    .map((value) => valueWords(attribute, value))
  const more = known.length - shown.length
  const words = shown.join(shown.some((v) => v.includes(",")) ? "; " : ", ")
  return {
    words: more > 0 ? `${words} and ${formatCount(more)} more` : words,
    unknown:
      missing > 0
        ? `${formatCount(missing)} of ${formatCount(sections.length)} Unknown`
        : undefined,
    one: known.length === 1 && missing === 0 ? known[0] : null,
  }
}
