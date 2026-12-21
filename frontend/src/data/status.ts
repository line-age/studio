import { GAS_WORDS, type NetworkWords } from "./network-words"
import type { Section } from "./schema"

/*
 * The status of a section: how far the work on it has come. Computed from its
 * claims and from whether it is in a pipeline; never stored.
 *
 *  - Not started: none of the required attributes is cited.
 *  - In progress: some are cited, not all.
 *  - Sufficient: all are cited, and the section is not in a pipeline.
 *  - Done: all are cited, and the section is in a pipeline.
 *
 * An attribute that was looked for and not found stays Unknown, so it counts
 * as not cited. Which attributes are required is the network's rule (requiredFor).
 */

export const STATUSES = [
  "not-started",
  "in-progress",
  "sufficient",
  "done",
] as const

export type SectionStatus = (typeof STATUSES)[number]

/** Whether a value read from outside is a status. */
export const isSectionStatus = (value: unknown): value is SectionStatus =>
  STATUSES.some((status) => status === value)

export const STATUS_LABEL: Record<SectionStatus, string> = {
  "not-started": "Not started",
  "in-progress": "In progress",
  sufficient: "Sufficient",
  done: "Done",
}

/** The rule: the attributes that must be cited for sufficient data. */
export type StatusRule = readonly string[]

/** The rule on a network: its size fact, and when it was built. */
export const requiredFor = (w: NetworkWords): StatusRule => [
  ...(w.size ? [w.size.attribute] : []),
  "Build date",
]

/** The rule on natural gas. */
export const DEFAULT_REQUIRED: StatusRule = requiredFor(GAS_WORDS)

/**
 * Claims the Edit sections window does not change: they are the pipeline's,
 * changed in Edit pipeline.
 */
export const NOT_EDITABLE_ON_SECTION: readonly string[] = [
  "Name",
  "Owner",
  "Operator",
]

export type StatusCounts = Record<SectionStatus, number>

const noCounts = (): StatusCounts => ({
  "not-started": 0,
  "in-progress": 0,
  sufficient: 0,
  done: 0,
})

/** The required attributes the section has no cited value for. */
export function missingRequired(section: Section, rule: StatusRule): string[] {
  return rule.filter(
    (attribute) =>
      !section.values.some(
        (claim) => claim.attribute === attribute && claim.value !== null
      )
  )
}

export function sectionStatus(
  section: Section,
  rule: StatusRule = DEFAULT_REQUIRED
): SectionStatus {
  const missing = missingRequired(section, rule).length
  if (missing === 0) {
    return section.pipelineId === null ? "sufficient" : "done"
  }
  // An empty rule never gets here: nothing can be missing from it.
  return missing === rule.length ? "not-started" : "in-progress"
}

/** Whether a claim of the section's own waits for a person: "Waiting for review". */
export function claimWaiting(section: Pick<Section, "values">): boolean {
  return section.values.some((claim) => claim.proposals > 0)
}

/** A proposal is waiting on a claim of the section. A mark, not a status. */
export function needsDecision(section: Section): boolean {
  return (
    section.proposedEnds.length > 0 ||
    section.proposedMemberships.length > 0 ||
    section.values.some((claim) => claim.proposals > 0)
  )
}

export function statusCounts(
  sections: readonly Section[],
  rule: StatusRule = DEFAULT_REQUIRED
): StatusCounts {
  const counts = noCounts()
  for (const section of sections) counts[sectionStatus(section, rule)] += 1
  return counts
}

/**
 * One word for a group of sections. Done only when every section is done,
 * Not started only when none has begun; Sufficient when every one has
 * sufficient data and none is in a pipeline. Anything mixed is In progress.
 */
export function groupStatus(counts: StatusCounts): SectionStatus {
  const total = STATUSES.reduce((sum, status) => sum + counts[status], 0)
  // No sections at all counts as none begun: 0 not started of 0.
  if (counts["not-started"] === total) return "not-started"
  if (counts.done === total) return "done"
  if (counts.sufficient === total) return "sufficient"
  return "in-progress"
}

/** For each required attribute, how many of the sections have it Unknown. */
export function unknownByAttribute(
  sections: readonly Section[],
  rule: StatusRule = DEFAULT_REQUIRED
): Record<string, number> {
  const out: Record<string, number> = {}
  for (const attribute of rule) out[attribute] = 0
  for (const section of sections) {
    for (const attribute of missingRequired(section, rule)) out[attribute] += 1
  }
  return out
}
