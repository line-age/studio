import type { ListedSection, PipelineSummary } from "@/data/derive"
import type { Section } from "@/data/schema"

import { useStudioData } from "../studio-data"
import { useStudio, type Chosen, type Clicked } from "../studio-store"

/** What the right panel reads: the thing clicked last, found in the data. */
export type Reading =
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

export function useReading(): Reading {
  const clicked = useStudio((s) => s.clicked)
  const chosen = useStudio((s) => s.chosen)
  const selection = useStudio((s) => s.selection)
  const { sectionById, summaryById, everySection } = useStudioData()
  return readingOf(clicked, chosen, selection, {
    sectionById,
    summaryById,
    sections: everySection.flatMap((group) => group.sections),
  })
}
