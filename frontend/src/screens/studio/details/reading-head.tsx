import type { ReactNode } from "react"

import type { IconName } from "@/components/icons/icon"
import { StatusWord } from "@/components/status-word"
import {
  formatCount,
  lengthKm,
  pipelineLabel,
  sectionLabel,
  type ListedSection,
} from "@/data/derive"
import { formatLength } from "@/data/length-unit"
import type { NetworkWords } from "@/data/network-words"
import { noLine } from "@/data/section-facts"
import type { Pipeline } from "@/data/schema"

import { useStudioData } from "../studio-data"
import { useLengthUnit } from "../units/length-unit-store"
import { useWords } from "../words-context"
import { PanelName } from "./panel-name"
import type { Reading } from "./reading"

/** "1 section", "38 sections". */
export const sectionsWords = (n: number) =>
  n === 1 ? "1 section" : `${formatCount(n)} sections`

/** How long the sections are together. */
export const totalKm = (sections: readonly ListedSection[]) =>
  sections.reduce((sum, s) => sum + lengthKm(s), 0)

/** Which pipelines the sections are in: "Calder Valley", "2 pipelines, 1 section in none". */
export function placeWords(
  sections: readonly Pick<ListedSection, "pipelineId">[],
  pipelines: readonly Pipeline[],
  w: NetworkWords
): string {
  const ids = new Set(sections.flatMap((s) => s.pipelineId ?? []))
  if (ids.size === 0) return noLine(w)
  const only = pipelines.find((p) => ids.size === 1 && ids.has(p.id))
  const where = only
    ? pipelineLabel(only)
    : `${formatCount(ids.size)} ${ids.size === 1 ? w.line : w.lines}`
  const none = sections.filter((s) => s.pipelineId === null).length
  return none === 0 ? where : `${where}, ${sectionsWords(none)} in none`
}

/** The heading of Details and of History: what kind of thing is read, its name, then what tells it apart. */
export function ReadingHead({
  reading,
  actions,
}: {
  reading: Reading
  /** Icon buttons for the thing; History has none. */
  actions?: ReactNode
}) {
  const w = useWords()
  const unit = useLengthUnit()
  const { network } = useStudioData()
  const place = (sections: readonly Pick<ListedSection, "pipelineId">[]) =>
    placeWords(sections, network.pipelines, w)
  const head = (): {
    type?: string
    icon: IconName
    name: ReactNode
    about?: ReactNode
  } => {
    switch (reading.kind) {
      case "section":
        return {
          type: "Section",
          icon: "section",
          name: sectionLabel(reading.section),
          about:
            reading.section.name === null ? (
              <StatusWord kind="unknown">Unknown name</StatusWord>
            ) : (
              reading.section.code
            ),
        }
      case "pipeline": {
        const { pipeline, label } = reading.row
        return {
          type: w.Line,
          icon: "line",
          name:
            pipeline?.name === null ? (
              <StatusWord kind="unknown">Unknown name</StatusWord>
            ) : pipeline ? (
              pipelineLabel(pipeline)
            ) : (
              label
            ),
          about: pipeline?.name === null ? pipeline.code : undefined,
        }
      }
      case "set": {
        const lines = new Set(
          reading.sections.flatMap((s) => s.pipelineId ?? [])
        ).size
        return {
          icon: "layers",
          name: reading.id === "all" ? "All sections" : "Unplaced",
          about: [
            sectionsWords(reading.sections.length),
            ...(lines > 0
              ? [`${formatCount(lines)} ${lines === 1 ? w.line : w.lines}`]
              : []),
            formatLength(totalKm(reading.sections), unit),
          ].join(" · "),
        }
      }
      case "selection":
        return {
          type: "Selection",
          icon: "tool-select",
          name: sectionsWords(reading.sections.length),
          about: `${
            reading.sections.some((s) => s.pipelineId !== null)
              ? `In ${place(reading.sections)}`
              : noLine(w)
          } · ${formatLength(totalKm(reading.sections), unit)}`,
        }
    }
  }
  return <PanelName {...head()} actions={actions} />
}
