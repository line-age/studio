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
import type { Pipeline, Section } from "@/data/schema"

import { useStudioData } from "../studio-data"
import { useLengthUnit } from "../units/length-unit-store"
import { useWords } from "../words-context"
import { PanelName } from "./panel-name"
import type { Reading } from "./reading"

/** "1 section", "38 sections". */
export const sectionsWords = (n: number) =>
  n === 1 ? "1 section" : `${formatCount(n)} sections`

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

function sectionAbout(section: Section, place: string): ReactNode {
  return (
    <>
      {section.name === null ? (
        <StatusWord kind="unknown">Unknown name</StatusWord>
      ) : (
        section.code
      )}
      {` · ${place}`}
    </>
  )
}

/** The heading of Details and of History: what kind of thing is read, its name, then what it comes to. */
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
    type: string
    icon: IconName
    name: ReactNode
    about: ReactNode
  } => {
    switch (reading.kind) {
      case "section":
        return {
          type: "Section",
          icon: "section",
          name: sectionLabel(reading.section),
          about: sectionAbout(reading.section, place([reading.section])),
        }
      case "pipeline": {
        const { pipeline, label, sections } = reading.row
        const km = sections.reduce((sum, s) => sum + lengthKm(s), 0)
        return {
          type: w.Line,
          icon: "line",
          name:
            pipeline?.name === null ? (
              <span className="flex items-baseline gap-1.5">
                <StatusWord kind="unknown">Unknown name</StatusWord>
                <span className="type-meta text-muted-foreground">
                  {pipeline.code}
                </span>
              </span>
            ) : pipeline ? (
              pipelineLabel(pipeline)
            ) : (
              label
            ),
          about: `${sectionsWords(sections.length)} · ${formatLength(km, unit)}`,
        }
      }
      case "set":
        return {
          type: "Set",
          icon: "layers",
          name: reading.id === "all" ? "All sections" : "Unplaced",
          about: sectionsWords(reading.sections.length),
        }
      case "selection":
        return {
          type: "Selection",
          icon: "tool-select",
          name: sectionsWords(reading.sections.length),
          about: reading.sections.some((s) => s.pipelineId !== null)
            ? `In ${place(reading.sections)}`
            : noLine(w),
        }
    }
  }
  return <PanelName {...head()} actions={actions} />
}
