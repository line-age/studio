import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import type { HistoryOf } from "@/data/history"

import { useStudio, type RightTab } from "../studio-store"
import { HistoryPanel, useRecordVisitEdits } from "./history-panel"
import { PipelineDetails } from "./pipeline-details"
import { useReading, type Reading } from "./reading"
import { ReadingHead } from "./reading-head"
import { SectionDetails } from "./section-details"
import { SetSummary } from "./set-summary"

/** What History is about. */
function historyOf(
  reading: Reading,
  selection: ReadonlySet<string>
): HistoryOf {
  switch (reading.kind) {
    case "section":
      return { kind: "section", id: reading.section.id }
    case "pipeline":
      return { kind: "pipeline", id: reading.row.id }
    case "set":
      return { kind: "set", id: reading.id }
    case "selection":
      return { kind: "selection", ids: selection }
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
        ) : (
          <SetSummary
            key={reading.kind === "set" ? reading.id : reading.kind}
            reading={reading}
          />
        )}
      </TabsContent>
      <TabsContent
        value="history"
        className="min-h-0 overflow-y-auto overscroll-contain pb-3"
      >
        <HistoryPanel
          of={historyOf(reading, selection)}
          head={<ReadingHead reading={reading} />}
        />
      </TabsContent>
    </Tabs>
  )
}
