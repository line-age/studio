import { sectionLabel } from "@/data/derive"
import type { DetailLookup } from "@/data/detail"
import { citationSourceWords, valueWords } from "@/data/evidence"
import { entriesOf } from "@/data/facts"
import type { Section } from "@/data/schema"

/**
 * One claim waiting for review, as a row of the table while "Waiting for
 * review" is on (Figma `224:1508`, frame E).
 */
export interface WaitingRow {
  key: string
  sectionId: string
  /** The section, by name or code. */
  section: string
  attribute: string
  /** What the row holds now; null is Unknown. */
  now: string | null
  /** The value proposed; null while the section's detail is being read. */
  proposed: string | null
  /** Its first source in words, with where in it: "Trade journal, p. 41". */
  source: string | null
  /** The tool that found it, and the day it was made, where the data says. */
  foundBy: string | null
  madeAt: string | null
}

/**
 * Every claim waiting on these sections, one row each, oldest first; the
 * ones with no date after, in the sections' order. A section whose detail
 * is not read yet gives one row per fact with a proposal, its value to come.
 */
export function waitingRows(
  sections: readonly Section[],
  details: DetailLookup
): WaitingRow[] {
  const rows: WaitingRow[] = []
  for (const section of sections) {
    const detail = details(section)
    for (const value of section.values) {
      if (value.proposals === 0) continue
      const now =
        value.value === null ? null : valueWords(value.attribute, value.value)
      const base = {
        sectionId: section.id,
        section: sectionLabel(section),
        attribute: value.attribute,
        now,
      }
      const claim = detail?.claims.find(
        (c) => c.attribute === value.attribute && !c.fromPipeline
      )
      if (!detail) {
        rows.push({
          ...base,
          key: `${section.id}-${value.attribute}`,
          proposed: null,
          source: null,
          foundBy: null,
          madeAt: null,
        })
        continue
      }
      const waiting = claim
        ? entriesOf(claim).filter((e) => e.state === "proposed")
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
          foundBy: entry.foundBy ?? null,
          madeAt: entry.madeAt ?? null,
        })
      })
    }
  }
  // Oldest first; undated after, in the order they came (a stable sort).
  return rows.sort((a, b) =>
    a.madeAt === b.madeAt
      ? 0
      : a.madeAt === null
        ? 1
        : b.madeAt === null
          ? -1
          : a.madeAt.localeCompare(b.madeAt)
  )
}
