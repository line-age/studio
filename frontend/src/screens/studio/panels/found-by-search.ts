import {
  ATTRIBUTE_LABEL,
  type AgentFinding,
  type AgentStatement,
} from "@/data/agent/answer"
import { BUILD_DATE_ATTRIBUTE } from "@/data/derive"
import { factLabel } from "@/data/fact-catalogue"

/** One fact with one value, and every page that gives it, the surest first. */
export type FoundGroup = {
  key: string
  attribute: string
  label: string
  value: string
  findings: AgentFinding[]
  /** The one Accept saves: the surest that may be saved. None for a lead. */
  best: AgentFinding | undefined
}

const labelOf = (attribute: string) =>
  attribute === "built"
    ? BUILD_DATE_ATTRIBUTE
    : (ATTRIBUTE_LABEL[attribute] ?? factLabel(attribute))

const valueOf = (f: AgentFinding) =>
  f.attribute === "built" ? f.date_words : f.value

/** One value for its spellings: "Alder Gas Company" and "Alder Gas Co.", "18-inch" and "18 inches". */
const spelling = (value: string) =>
  value
    .toLocaleLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .replace(/\bcompany\b/g, "co")
    .replace(/\bcorporation\b/g, "corp")
    .replace(/\binch(es)?\b/g, "in")
    .trim()

/** What a search found, a group per fact and value, in the order it was found. */
export function foundGroups(
  statements: readonly AgentStatement[]
): FoundGroup[] {
  const groups = new Map<string, AgentFinding[]>()
  for (const { finding } of statements) {
    if (!finding) continue
    const key = `${finding.attribute} ${spelling(valueOf(finding))}`
    groups.set(key, [...(groups.get(key) ?? []), finding])
  }
  return [...groups].map(([key, found]) => {
    const findings = found.toSorted((a, b) => b.confidence - a.confidence)
    const best = findings.find((f) => f.proposable && !f.in_store)
    const shown = best ?? findings[0]
    return {
      key,
      attribute: shown.attribute,
      label: labelOf(shown.attribute),
      value: valueOf(shown),
      findings,
      best,
    }
  })
}
