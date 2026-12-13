import { Icon } from "@/components/icons/icon"
import { IconButton } from "@/components/icon-button"
import { AttributeRow } from "@/components/attribute-row"
import {
  firstSeenEditionId,
  formatCount,
  lengthKm,
  unionBounds,
  geometryBounds,
  type ListedSection,
} from "@/data/derive"
import { formatLength } from "@/data/section-facts"

import { useStudioData } from "../studio-data"
import { useStudio } from "../studio-store"
import { useWords } from "../words-context"
import { GroupHead } from "./group-head"
import { PanelName } from "./panel-name"

/** "1 section", "38 sections". */
export const sectionsWords = (n: number) =>
  n === 1 ? "1 section" : `${formatCount(n)} sections`

/**
 * What a set of sections comes to, as rows (R14, R15): how many, how long,
 * the first year a map shows one, and per fact how many have it Unknown.
 * Every number is worked out from the sections; none is a claim.
 */
export function SectionsSummary({
  title,
  sections,
  pipelines,
}: {
  /** The group's heading: "Its sections", "Summary". */
  title: string
  sections: readonly ListedSection[]
  /** How many pipelines they are in, where the set may span several. */
  pipelines?: number
}) {
  const w = useWords()
  const { editionYears } = useStudioData()
  const km = sections.reduce((sum, s) => sum + lengthKm(s), 0)
  const years = sections.flatMap((s) => {
    const id = firstSeenEditionId(s, editionYears)
    const year = id ? editionYears.get(id) : undefined
    return year === undefined ? [] : [year]
  })
  const facts = [
    "Owner",
    "Operator",
    ...(w.size ? [w.size.attribute] : []),
    "First seen",
    "Last seen",
  ]
  const unknown = facts.flatMap((fact) => {
    const n = sections.filter(
      (s) =>
        (s.values.find((v) => v.attribute === fact)?.value ?? null) === null
    ).length
    return n > 0 ? [{ fact, n }] : []
  })
  return (
    <>
      <GroupHead title={title}>
        <AttributeRow label="Sections" value={formatCount(sections.length)} />
        {pipelines !== undefined && (
          <AttributeRow label={w.Lines} value={formatCount(pipelines)} />
        )}
        <AttributeRow
          label="Length"
          value={formatLength(km)}
          meta="worked out"
        />
        <AttributeRow
          label="First seen"
          value={years.length > 0 ? String(Math.min(...years)) : null}
        />
      </GroupHead>
      {unknown.length > 0 && (
        <GroupHead title="Unknown">
          {unknown.map(({ fact, n }) => (
            <AttributeRow
              key={fact}
              label={fact}
              value={`${sectionsWords(n)} of ${formatCount(sections.length)}`}
            />
          ))}
        </GroupHead>
      )}
    </>
  )
}

/**
 * Details for a set of sections no one thing names: All sections,
 * Unplaced, or the selection (R15). Its name, how many it holds, then its
 * summary.
 */
export function SetSummary({
  name,
  kind,
  sections,
}: {
  /** "All sections", "Unplaced", "Selection". */
  name: string
  /** "Set", "Selection". */
  kind: string
  sections: readonly ListedSection[]
}) {
  const requestFit = useStudio((s) => s.requestFit)
  const pipelines = new Set(
    sections.flatMap((s) => (s.pipelineId ? [s.pipelineId] : []))
  ).size
  return (
    <>
      <PanelName
        name={name}
        kind={`${kind} · ${sectionsWords(sections.length)}`}
        actions={
          sections.length > 0 && (
            <IconButton
              label="Zoom to"
              kind="tile"
              onClick={() =>
                requestFit(
                  unionBounds(sections.map((s) => geometryBounds(s.geometry))),
                  true
                )
              }
            >
              <Icon name="focus" />
            </IconButton>
          )
        }
      />
      <SectionsSummary
        title="Summary"
        sections={sections}
        pipelines={pipelines}
      />
    </>
  )
}
