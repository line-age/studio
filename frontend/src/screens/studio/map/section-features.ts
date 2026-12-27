import {
  hasCriteria,
  isPlaced,
  sectionMatches,
  type ListedSection,
  type PipelineSummary,
  type SectionCriteria,
} from "@/data/derive"
import type { Geometry } from "@/data/schema"
import { sectionStatus } from "@/data/status"

export type SectionFeature = {
  type: "Feature"
  geometry: Geometry
  properties: {
    id: string
    /** In a pipeline: drawn heavy. In none: thin. */
    placed: boolean
    /** A fact the network asks for is Unknown: drawn dotted. */
    unknown: boolean
    /** Outside the set chosen in the left list: drawn faint, still clickable. */
    faint: boolean
    /** The line's colour: its pipeline's, or the plain line colour. */
    color: string
    /** The pipeline's name along its line, when Label is on; else empty. */
    label: string
  }
}

/** How one section's line looks, apart from where it is. */
export interface LineLook {
  color: string
  label: string
  /** Drawn faint whatever the left list chose: the chat faded it. */
  faint?: boolean
}

/**
 * The sections the map draws (MapLine, `14:1385`). Every section that
 * passes the filters is drawn: the ones the left list's choice shows at full
 * strength, the rest faint (on All nothing is faint). What the filters leave
 * out is not drawn, and a pipeline hidden on the map is not drawn either; it
 * stays listed. Weight says placement, dots say a fact is Unknown, colour is
 * the pipeline's (`look`).
 */
export function sectionFeatures({
  every,
  shows,
  criteria,
  hidden,
  look,
}: {
  /** Every section of the network, grouped as the data provider has it. */
  every: readonly PipelineSummary[]
  /** Whether the left list's choice shows a section. */
  shows: (sectionId: string) => boolean
  criteria: SectionCriteria
  /** Pipelines whose lines the map does not draw. */
  hidden: ReadonlySet<string>
  look: (section: ListedSection) => LineLook
}): SectionFeature[] {
  const filtering = hasCriteria(criteria)
  const seen = new Set<string>()
  const features: SectionFeature[] = []
  for (const summary of every) {
    for (const section of summary.sections) {
      if (seen.has(section.id)) continue
      seen.add(section.id)
      if (section.pipelineId !== null && hidden.has(section.pipelineId))
        continue
      if (filtering && !sectionMatches(section, criteria)) continue
      features.push(feature(section, criteria.rule, !shows(section.id), look))
    }
  }
  return features
}

/**
 * The selected sections, each as its line looks when it is not selected: its
 * colour, weight and dots. Drawn at full strength wherever they are, those the
 * filters, the left list's choice or a hidden pipeline leave out too.
 */
export function selectedFeatures({
  every,
  selected,
  rule,
  look,
}: {
  /** Every section of the network, grouped as the data provider has it. */
  every: readonly PipelineSummary[]
  selected: ReadonlySet<string>
  rule: SectionCriteria["rule"]
  look: (section: ListedSection) => LineLook
}): SectionFeature[] {
  const sections = new Map(
    every
      .flatMap((summary) => summary.sections)
      .filter((section) => selected.has(section.id))
      .map((section) => [section.id, section])
  )
  return [...sections.values()].map((section) =>
    feature(section, rule, false, (s) => ({ color: look(s).color, label: "" }))
  )
}

function feature(
  section: ListedSection,
  rule: SectionCriteria["rule"],
  faint: boolean,
  look: (section: ListedSection) => LineLook
): SectionFeature {
  const status = sectionStatus(section, rule)
  const { faint: faded = false, ...looks } = look(section)
  return {
    type: "Feature",
    geometry: section.geometry,
    properties: {
      id: section.id,
      placed: isPlaced(section),
      unknown: status === "not-started" || status === "in-progress",
      faint: faint || faded,
      ...looks,
    },
  }
}
