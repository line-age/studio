import { sectionLabel } from "@/data/derive"
import type { DetailLookup } from "@/data/detail"
import { citationSourceWords, foundWords, valueWords } from "@/data/evidence"
import { entriesOf } from "@/data/facts"
import type { Section } from "@/data/schema"

/**
 * One claim waiting for review, as a row of the table while "Waiting for
 * review" is on (Figma `224:1508`, frame E).
 */
interface WaitingRow {
  key: string
  sectionId: string
  /** The section, by name or code. */
  section: string
  attribute: string
  /** What the row holds now; null is Unknown. */
  now: string | null
  /** The value proposed; null while the section's detail is not read. */
  proposed: string | null
  /** Its first source in words, with where in it: "Trade journal, p. 41". */
  source: string | null
  /** Who found it and when: "cite, 3 Dec 2026"; null where the data does not say. */
  found: string | null
  /** When it was made, for the order. */
  madeAt: string | null
  /** The section's detail could not be read: the row offers to try again. */
  failed?: true
}

/**
 * Every claim waiting on these sections, one row each, oldest first; the
 * ones with no date after, in the sections' order. A proposal on a row read
 * from the pipeline is the section's own and is listed too. A section whose
 * detail is not read yet gives one row per fact with a proposal, its value to
 * come, or marked failed when the read failed.
 */
export function waitingRows(
  sections: readonly Section[],
  details: DetailLookup,
  failedRead: (id: string) => boolean = () => false
): WaitingRow[] {
  const rows: WaitingRow[] = []
  for (const section of sections) {
    const detail = details(section)
    for (const value of section.values) {
      if (value.proposals === 0) continue
      const base = {
        sectionId: section.id,
        section: sectionLabel(section),
        attribute: value.attribute,
        now:
          value.value === null
            ? null
            : valueWords(value.attribute, value.value),
      }
      if (!detail) {
        rows.push({
          ...base,
          key: `${section.id}-${value.attribute}`,
          proposed: null,
          source: null,
          found: null,
          madeAt: null,
          ...(failedRead(section.id) ? { failed: true as const } : {}),
        })
        continue
      }
      const claim = detail.claims.find((c) => c.attribute === value.attribute)
      const waiting = claim
        ? entriesOf(claim).filter(
            (e) => e.state === "proposed" && !e.fromPipeline
          )
        : []
      waiting.forEach((entry, i) => {
        const citation = entry.citations[0]
        rows.push({
          ...base,
          key: `${section.id}-${value.attribute}-${entry.id ?? i}`,
          proposed: valueWords(value.attribute, entry.value),
          source: citation
            ? citation.locator
              ? `${citationSourceWords(citation)}, ${citation.locator}`
              : citationSourceWords(citation)
            : null,
          found: entry.foundBy
            ? foundWords(entry.foundBy, entry.madeAt).replace(/^the /, "The ")
            : null,
          madeAt: entry.madeAt ?? null,
        })
      })
    }
  }
  // Oldest first; undated after, in the order they came (a stable sort).
  const UNDATED = "\uffff"
  return rows.sort((a, b) =>
    (a.madeAt ?? UNDATED).localeCompare(b.madeAt ?? UNDATED)
  )
}
