import { useMemo } from "react"

import { rowState, sectionMatches, type ListedSection } from "@/data/derive"

import { filtersInForce } from "../filters"
import { useCriteria, useNetworkData, useStudioData } from "../studio-data"
import { useStudio } from "../studio-store"
import { useLengthUnit } from "../units/length-unit-store"
import {
  columnsFor,
  heldBy,
  type ColumnContext,
  type TableColumn,
} from "./columns"
import { useWords } from "../words-context"

/**
 * The sections the table lists: the left list's choice, then every whole
 * filter row and the search, the same test the map draws by. `total` is
 * every section of the network, the "m" of "n of m".
 */
export function useShownSections(): {
  shown: readonly ListedSection[]
  total: number
} {
  const { scoped, network } = useStudioData()
  const criteria = useCriteria()
  return useMemo(() => {
    const seen = new Set<string>()
    const shown: ListedSection[] = []
    for (const row of scoped) {
      for (const section of row.sections) {
        if (seen.has(section.id)) continue
        seen.add(section.id)
        if (sectionMatches(section, criteria)) shown.push(section)
      }
    }
    return { shown, total: network.sections.length }
  }, [scoped, network, criteria])
}

/**
 * How many filters are applied: the left choice (when it is not All
 * sections), a switch the chat moved off All, every filter set outside the
 * rows (by the chat, or a link), every whole row and the search. What
 * "Filter · n" says.
 */
export function useFilterCount(): number {
  return useStudio(
    (s) =>
      (s.chosen.kind === "all" ? 0 : 1) +
      (s.scope === "all" ? 0 : 1) +
      filtersInForce(s).length +
      s.rows.filter((r) => rowState(r) === "whole").length +
      (s.query.trim() === "" ? 0 : 1)
  )
}

/** What the columns need to word a section. */
export function useColumnContext(): ColumnContext {
  const { network, editionYears, statesOf } = useNetworkData()
  const words = useWords()
  const lengthUnit = useLengthUnit()
  return useMemo(
    () => ({ network, words, editionYears, statesOf, lengthUnit }),
    [network, words, editionYears, statesOf, lengthUnit]
  )
}

/**
 * The columns the table opens with: those some section of the network has a
 * value or a proposal for. The filter and the Group menu offer the same ones.
 */
export function useHeldColumns(): readonly TableColumn[] {
  const { everySection } = useStudioData()
  const ctx = useColumnContext()
  return useMemo(() => {
    const sections = everySection.flatMap((summary) => summary.sections)
    return columnsFor(ctx.words).filter((c) => heldBy(c, sections, ctx))
  }, [everySection, ctx])
}
