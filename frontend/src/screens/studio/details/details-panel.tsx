import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  pipelineLabel,
  type ListedSection,
  type PipelineSummary,
} from "@/data/derive"
import { featureIdentity } from "@/data/evidence"
import type { HistoryOf } from "@/data/history"
import type { NetworkWords } from "@/data/network-words"
import type { Section } from "@/data/schema"

import { useStudioData } from "../studio-data"
import { useWords } from "../words-context"
import {
  useStudio,
  type Chosen,
  type Clicked,
  type RightTab,
} from "../studio-store"
import { HistoryPanel, useRecordVisitEdits } from "./history-panel"
import { PipelineDetails } from "./pipeline-details"
import { SectionDetails } from "./section-details"
import { sectionsWords, SetSummary } from "./set-summary"

/** What the right panel reads: the thing clicked last, found in the data. */
type Reading =
  | { kind: "section"; section: Section }
  | { kind: "pipeline"; row: PipelineSummary }
  | { kind: "set"; id: "all" | "unplaced"; sections: ListedSection[] }
  | { kind: "selection"; sections: ListedSection[] }

/**
 * The one thing the right panel reads (KTD5): what was clicked last; with
 * nothing clicked, several sections selected; else the left list's choice.
 * A thing the data no longer has falls back the same way.
 */
function readingOf(
  clicked: Clicked | null,
  chosen: Chosen,
  selection: ReadonlySet<string>,
  data: {
    sectionById: ReadonlyMap<string, Section>
    summaryById: ReadonlyMap<string, PipelineSummary>
    sections: readonly ListedSection[]
  }
): Reading {
  const selected = () => data.sections.filter((s) => selection.has(s.id))
  const set = (id: "all" | "unplaced"): Reading => ({
    kind: "set",
    id,
    sections:
      id === "all"
        ? [...data.sections]
        : data.sections.filter((s) => s.pipelineId === null),
  })
  const pipeline = (id: string): Reading | null => {
    const row = data.summaryById.get(id)
    return row?.pipeline ? { kind: "pipeline", row } : null
  }
  if (clicked?.kind === "section" && clicked.id) {
    const section = data.sectionById.get(clicked.id)
    if (section) return { kind: "section", section }
  }
  if (clicked?.kind === "pipeline" && clicked.id) {
    const found = pipeline(clicked.id)
    if (found) return found
  }
  if (clicked?.kind === "set") {
    return set(clicked.id === "unplaced" ? "unplaced" : "all")
  }
  if (
    (clicked?.kind === "selection" && selection.size > 0) ||
    (clicked === null && selection.size > 1)
  ) {
    return { kind: "selection", sections: selected() }
  }
  if (chosen.kind === "pipeline") return pipeline(chosen.id) ?? set("all")
  return set(chosen.kind)
}

/** What History is about, and how its heading names it. */
function historyHead(
  reading: Reading,
  selection: ReadonlySet<string>,
  w: NetworkWords
): { of: HistoryOf; name: string; kind: string } {
  switch (reading.kind) {
    case "section":
      return {
        of: { kind: "section", id: reading.section.id },
        name: featureIdentity(reading.section, w),
        kind: `Section · ${reading.section.code}`,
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
  const clicked = useStudio((s) => s.clicked)
  const chosen = useStudio((s) => s.chosen)
  const selection = useStudio((s) => s.selection)
  const tab = useStudio((s) => s.rightTab)
  const setTab = useStudio((s) => s.setRightTab)
  const w = useWords()
  const { sectionById, summaryById, everySection } = useStudioData()
  useRecordVisitEdits()
  const reading = readingOf(clicked, chosen, selection, {
    sectionById,
    summaryById,
    sections: everySection.flatMap((group) => group.sections),
  })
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
