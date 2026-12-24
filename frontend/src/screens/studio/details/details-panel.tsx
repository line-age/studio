import type { ReactNode } from "react"

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { pipelineLabel, sectionLabel } from "@/data/derive"
import type { HistoryOf } from "@/data/history"
import type { NetworkWords } from "@/data/network-words"

import { useWords } from "../words-context"
import { useStudio, type RightTab } from "../studio-store"
import { HistoryPanel, useRecordVisitEdits } from "./history-panel"
import { PipelineDetails } from "./pipeline-details"
import { useReading, type Reading } from "./reading"
import { SectionKind } from "./section-kind"
import { SectionDetails } from "./section-details"
import { sectionsWords, SetSummary } from "./set-summary"

/** What History is about, and how its heading names it. */
function historyHead(
  reading: Reading,
  selection: ReadonlySet<string>,
  w: NetworkWords
): { of: HistoryOf; name: string; kind: ReactNode } {
  switch (reading.kind) {
    case "section":
      return {
        of: { kind: "section", id: reading.section.id },
        name: sectionLabel(reading.section),
        kind: <SectionKind section={reading.section} />,
      }
    case "pipeline":
      return {
        of: { kind: "pipeline", id: reading.row.id },
        name: reading.row.pipeline
          ? pipelineLabel(reading.row.pipeline)
          : reading.row.label,
        kind: `${w.Line} · ${sectionsWords(reading.row.sections.length)}`,
      }
    case "set":
      return {
        of: { kind: "set", id: reading.id },
        name: reading.id === "all" ? "All sections" : "Unplaced",
        kind: `Set · ${sectionsWords(reading.sections.length)}`,
      }
    case "selection":
      return {
        of: { kind: "selection", ids: selection },
        name: "Selection",
        kind: `Selection · ${sectionsWords(reading.sections.length)}`,
      }
  }
}

/**
 * The right panel (Figma DetailsPanel `8:702` and HistoryPanel `8:769`):
 * two tabs, Details and History, both about the thing clicked last. No
 * trail.
 */
export function DetailsPanel() {
  const selection = useStudio((s) => s.selection)
  const tab = useStudio((s) => s.rightTab)
  const setTab = useStudio((s) => s.setRightTab)
  const w = useWords()
  useRecordVisitEdits()
  const reading = useReading()
  return (
    <Tabs
      value={tab}
      onValueChange={(value: RightTab) => setTab(value)}
      className="min-h-0 flex-1 gap-0"
    >
      {/* As high as the map bar and the list's heading (36, `size/bar`), so
          the rules under all three run in one line across the screen. */}
      <TabsList
        variant="line"
        className="shrink-0 group-data-horizontal/tabs:h-bar"
      >
        <TabsTrigger value="details">Details</TabsTrigger>
        <TabsTrigger value="history">History</TabsTrigger>
      </TabsList>
      <TabsContent
        value="details"
        className="min-h-0 overflow-y-auto overscroll-contain pb-3"
      >
        {reading.kind === "section" ? (
          <SectionDetails key={reading.section.id} section={reading.section} />
        ) : reading.kind === "pipeline" ? (
          <PipelineDetails key={reading.row.id} row={reading.row} />
        ) : reading.kind === "set" ? (
          <SetSummary
            key={reading.id}
            name={reading.id === "all" ? "All sections" : "Unplaced"}
            kind="Set"
            sections={reading.sections}
          />
        ) : (
          <SetSummary
            name="Selection"
            kind="Selection"
            sections={reading.sections}
          />
        )}
      </TabsContent>
      <TabsContent
        value="history"
        className="min-h-0 overflow-y-auto overscroll-contain pb-3"
      >
        <HistoryPanel {...historyHead(reading, selection, w)} />
      </TabsContent>
    </Tabs>
  )
}
