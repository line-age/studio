import { useState } from "react"

import { AttributeRow } from "@/components/attribute-row"
import { Unfold } from "@/components/unfold"
import { sectionLabel } from "@/data/derive"
import { goneWords, goneYear } from "@/data/evidence"
import { factLabel } from "@/data/fact-catalogue"
import type { ProposedEnd, Section, SectionDetail } from "@/data/schema"

import { useRevealSection, useStudioData } from "../studio-data"
import { useStudio } from "../studio-store"
import { EndDecide } from "./end-decide"
import { GroupHead } from "./group-head"
import { ProposedEndCard } from "./proposed-end-card"
import { shownLinks } from "./shown-links"

const END_RELATION = { end: "same_as", cut: "overlaps" } as const
const SAYS = {
  end: "Ends this section",
  cut: "Covers part of this section",
} as const

function noteOf(end: ProposedEnd, year: number | null): string {
  if (end.citations.length === 0)
    return "The maps behind this proposal could not be read, so it is not decided here."
  if (end.kind === "cut")
    return "Confirming would cut this section in two. It cannot be decided here yet: the cut cannot be made at the proposed place."
  const at = year === null ? "" : ` at the ${year} map`
  return `Confirming ends this section${at} and keeps both lines' sources. Rejecting leaves it with no end.`
}

/**
 * A section's links in Details (Figma board H, `513:6581`): one row per
 * link to another section or to a line traced as gone, each with the
 * other's name and whether a person confirmed it. A proposed link to a line
 * traced as gone opens in place; one that would end the section is decided
 * there, once its maps are read: until the section's detail is, a proposed
 * row does not open, and one whose maps could not be read has no buttons.
 * An end decided leaves at once, though an older detail still holds it.
 * A section with no link has no such group; which pipeline it is in
 * stays the Pipeline row under Attributes.
 */
export function SectionLinks({
  section,
  detail,
}: {
  section: Section
  /** The section's detail: its links, and its proposed ends with their maps. */
  detail: SectionDetail | null | undefined
}) {
  const { network } = useStudioData()
  const selectSection = useStudio((s) => s.selectSection)
  const reveal = useRevealSection()
  const [open, setOpen] = useState<string | null>(null)
  const name = sectionLabel(section)
  const { ends, links, read } = shownLinks(section, detail)
  if (ends.length === 0 && links.length === 0) return null
  return (
    <GroupHead title="Links">
      {ends.map((end) => {
        const label = factLabel(END_RELATION[end.kind])
        const year = goneYear(end.citations)
        const gone = goneWords(year)
        const shown = open === end.id
        return (
          <div key={end.id}>
            <AttributeRow
              label={label}
              value={gone}
              meta={shown ? "Hide" : "proposed"}
              tone={shown ? "action" : "proposed"}
              open={shown}
              onOpen={read ? () => setOpen(shown ? null : end.id) : undefined}
            />
            <Unfold open={shown}>
              <div className="pt-1">
                <ProposedEndCard
                  label={label}
                  says={SAYS[end.kind]}
                  score={end.score}
                  citations={end.citations}
                  proposer={end.proposer}
                  note={noteOf(end, year)}
                >
                  {end.kind === "end" && end.citations.length > 0 && (
                    <EndDecide
                      sectionId={section.id}
                      endId={end.id}
                      section={name}
                      gone={gone}
                    />
                  )}
                </ProposedEndCard>
              </div>
            </Unfold>
          </div>
        )
      })}
      {links.map((link) => {
        const other = network.sections.find((s) => s.id === link.otherSectionId)
        return (
          <AttributeRow
            key={link.id}
            label={factLabel(link.relation)}
            value={other ? sectionLabel(other) : goneWords(link.goneYear)}
            meta={link.status}
            tone={link.status === "proposed" ? "proposed" : "muted"}
            onLink={
              other
                ? () => {
                    reveal(other.id)
                    selectSection(other.id)
                  }
                : undefined
            }
          />
        )
      })}
    </GroupHead>
  )
}
