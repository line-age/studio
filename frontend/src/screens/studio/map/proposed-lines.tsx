import { useMemo } from "react"
import { Layer, Source } from "react-map-gl/mapbox"

import { useSectionDetail } from "@/data/detail-store"
import { proposedEndsFor } from "@/data/evidence"

import { useStudioData } from "../studio-data"
import { factInDetails, useStudio } from "../studio-store"
import type { MapColors } from "./map-colors"
import { LINE_WIDTH } from "./map-line"

const NO_ENDS: never[] = []
/** Dashed, in units of the line width. */
const DASHED = [3, 3]

/** The lines that wait for a person: proposed paths, and the ends being read. */
export function ProposedLines({ colors }: { colors: MapColors }) {
  const { network } = useStudioData()
  const openFact = useStudio(factInDetails)

  // The lines traced as gone behind the proposal being read: an end on Last
  // seen, a cut on Geometry. Drawn only while that claim is open.
  const readingSection = useMemo(
    () => network.sections.find((s) => s.id === openFact?.sectionId),
    [network, openFact]
  )
  // Their routes come with the section's detail, read when it was opened.
  const readingDetail = useSectionDetail(readingSection).detail
  const readingEnds = useMemo(() => {
    if (!readingSection || !openFact || !readingDetail) return NO_ENDS
    const ends = proposedEndsFor(
      { ...readingSection, proposedEnds: readingDetail.proposedEnds },
      openFact.attribute
    ).flatMap((end) =>
      end.geometry ? [{ ...end, geometry: end.geometry }] : []
    )
    return ends.length > 0 ? ends : NO_ENDS
  }, [readingSection, openFact, readingDetail])

  const proposed = useMemo(
    () => ({
      type: "FeatureCollection" as const,
      features: [
        ...network.proposedPaths.map((p) => ({
          type: "Feature" as const,
          geometry: p.geometry,
          properties: { id: p.id },
        })),
        ...readingEnds.map((end) => ({
          type: "Feature" as const,
          geometry: end.geometry,
          properties: { id: end.id },
        })),
      ],
    }),
    [network, readingEnds]
  )

  return (
    <Source id="proposed" type="geojson" data={proposed}>
      <Layer
        id="proposed-paths"
        type="line"
        paint={{
          "line-color": colors.proposed,
          "line-width": LINE_WIDTH.proposed,
          "line-dasharray": DASHED,
        }}
      />
    </Source>
  )
}
