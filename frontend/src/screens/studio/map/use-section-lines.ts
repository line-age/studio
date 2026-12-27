import { useMemo } from "react"

import { pipelineLabel } from "@/data/derive"

import type { Colouring } from "../chat-colours"
import { useCriteria, useStudioData } from "../studio-data"
import { useStudio } from "../studio-store"
import type { MapColors } from "./map-colors"
import { usePipelineStyles } from "./pipeline-style"
import {
  sectionFeatures,
  selectedFeatures,
  type LineLook,
  type SectionFeature,
} from "./section-features"

/**
 * Every section's line as the map draws it now, and the selected ones. The
 * same lists until one of them changes: a new one makes Mapbox rebuild every
 * line.
 */
export function useSectionLines(
  colors: MapColors,
  /** The chat's colours, while they are on. */
  colouring: Colouring | null
): { lines: SectionFeature[]; selected: SectionFeature[] } {
  const { network, everySection, shows } = useStudioData()
  const criteria = useCriteria()

  // How each line looks apart from where it is: its colour, and the name
  // along it when Label is on.
  const styles = usePipelineStyles()
  // The chat's colours win over a pipeline's own while they are on.
  const look = useMemo(() => {
    const names = new Map(
      network.pipelines.map((p) => [p.id, pipelineLabel(p)])
    )
    return (section: { id: string; pipelineId: string | null }): LineLook => {
      const style = section.pipelineId ? styles[section.pipelineId] : undefined
      const chat = colouring?.colourOf.get(section.id)
      return {
        faint: colouring?.faint(section.id) ?? false,
        color: chat ? colors.series[chat] : (style?.color ?? colors.line),
        // The chat's labels win over a pipeline's name while they are on.
        label: colouring?.labelOf
          ? colouring.labelOf(section.id)
          : style?.label && section.pipelineId
            ? (names.get(section.pipelineId) ?? "")
            : "",
      }
    }
  }, [colors, styles, network, colouring])

  // Every section that passes the filters: what the left list chose at full
  // strength, the rest faint. A hidden pipeline is not drawn; it stays listed.
  const hidden = useStudio((s) => s.hiddenPipelines)
  const lines = useMemo(
    () =>
      sectionFeatures({ every: everySection, shows, criteria, hidden, look }),
    [everySection, shows, criteria, hidden, look]
  )
  const selection = useStudio((s) => s.selection)
  const { rule } = criteria
  const selected = useMemo(
    () =>
      selectedFeatures({
        every: everySection,
        selected: new Set(selection),
        rule,
        look,
      }),
    [everySection, selection, rule, look]
  )
  return { lines, selected }
}
