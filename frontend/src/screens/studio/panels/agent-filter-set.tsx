import { useMemo } from "react"
import { useShallow } from "zustand/react/shallow"

import { FoundSet } from "@/components/found-set"
import type { ViewChange } from "@/data/agent/answer"
import { companiesOf, inScope, type SectionCriteria } from "@/data/derive"
import type { Section } from "@/data/schema"

import { ALL_OFF, filtersInForce, filterState } from "../filters"
import { useCriteria, useStudioData } from "../studio-data"
import { chatViewStands, useStudio } from "../studio-store"
import { useLengthUnit } from "../units/length-unit-store"
import {
  filtersRefused,
  holds,
  landing,
  leaves,
  leavesAlone,
  matchCompanies,
  namesOf,
  planFiltersIn,
  sayAllCleared,
  sayFilters,
  type Said,
} from "../view-change"
import { factLabelIn, filterFacts } from "../table/filter-facts"
import { useWords } from "../words-context"
import { AgentFilterWidget } from "./agent-filter-widget"
import { useMadeOnArrival, useViewChange } from "./use-view-change"

/** Every company name Studio holds, once each. */
const heldCompanies = (
  sections: readonly Section[],
  owners: SectionCriteria["owners"]
) => [...new Set(sections.flatMap((s) => companiesOf(s, owners)))]

/**
 * A rule's filters on this screen (R46 to R50): what they would set, why they
 * may not be set, and the ways to set and to take them away. Shared by an
 * answer told to filter and by "Filter to these" on a selection.
 */
export function useChatFilters(change: ViewChange) {
  const { sectionById, network, shows } = useStudioData()
  const criteria = useCriteria()
  const state = useStudio(useShallow(filterState))
  const w = useWords()
  const lengthUnit = useLengthUnit()
  const factLabel = factLabelIn(w)
  const sections = useMemo(() => [...sectionById.values()], [sectionById])
  const { settings } = change
  const matched = useMemo(
    () =>
      matchCompanies(
        planFiltersIn(settings, network.editions, w),
        heldCompanies(sections, criteria.owners)
      ),
    [settings, network.editions, w, sections, criteria.owners]
  )
  const plan = matched.plan
  const alone = useMemo(
    () => leavesAlone(plan.set, state, sections, criteria),
    [plan.set, state, sections, criteria]
  )
  const refused =
    matched.refused ??
    filtersRefused(change, plan, alone, (id) => sectionById.has(id))
  const editions = new Map(network.editions.map((e) => [e.id, e.label]))
  const pipelines = new Map(
    network.pipelines.map((p) => [p.id, p.name ?? p.code])
  )
  const words = {
    editionLabel: (id: string) => editions.get(id) ?? id,
    pipelineName: (id: string) => pipelines.get(id) ?? id,
    // No setting names a tracer, so no chip here does.
    tracerName: () => "",
    factLabel,
    lengthUnit,
    facts: filterFacts(w, lengthUnit),
  }

  /** How many sections show once `next` is set over the state now. */
  const shownWith = (next: object) => {
    const now = filterState(useStudio.getState())
    const after = { ...now, ...next }
    // The switch as it is shows what the screen's own list holds.
    const inSwitch =
      after.scope === now.scope
        ? (section: Section) => shows(section.id)
        : (section: Section) => inScope(section, after.scope)
    return leaves(after, sections, criteria, inSwitch).length
  }

  return {
    /** The rule as the filters it sets. */
    plan,
    /** How the filters' chips name things. */
    words,
    /** Every section, and what the screen asks of them. */
    sections,
    criteria,
    /** Whether the switch as it is shows a section. */
    inSwitch: (section: Section) => shows(section.id),
    /** Why the filters are not set for this rule; null when they may be. */
    refused,
    /** The screen holds what the rule's filters set. */
    inForce: holds(plan.set, state),
    /** Set the rule's filters, keeping the person's own; the sentence. */
    set: (): Said => {
      const now = filterState(useStudio.getState())
      const next = landing(plan.set, now)
      const shown = shownWith(next)
      useStudio
        .getState()
        .applyChatView({ id: change.id, show: next, rule: change.rule })
      return sayFilters(
        namesOf(next, now, words),
        shown,
        leavesAlone(plan.set, now, sections, criteria).length,
        change.cut_short
      )
    },
    /** Every filter off, the switch left alone; the sentence. */
    clearAll: (): Said => {
      const now = filterState(useStudio.getState())
      const any = filtersInForce(now).length + now.rows.length > 0
      const shown = shownWith(ALL_OFF)
      if (any)
        useStudio.getState().applyChatView({ id: change.id, show: ALL_OFF })
      return sayAllCleared(any, shown)
    },
  }
}

/**
 * Filters set, or cleared, from the chat. Told
 * to: made once when the answer arrives, said in one line with what it set
 * and how many sections show. The selection is never touched. A rule no
 * filter says the same as sets nothing: `refused` says why, and the caller
 * offers to select instead.
 */
export function AgentFilterSet({ change }: { change: ViewChange }) {
  const { made, recorded, fresh, undone, done, undo } = useViewChange(change)
  const filters = useChatFilters(change)
  const mine = useStudio(
    (s) => s.chatView?.id === change.id && chatViewStands(s)
  )
  const all = change.filter === "clear"

  const make = () => {
    done(all ? filters.clearAll() : filters.set())
  }
  useMadeOnArrival(change, fresh, recorded, make)

  if (undone) return <FoundSet line={made?.line} state="undone" />
  // While it stands, what it set is a widget to change in place; its sentence stays the thread's record.
  if (made && mine && !all)
    return (
      <AgentFilterWidget
        change={change}
        filters={filters}
        onUndo={() => undo(made)}
      />
    )
  if (!made)
    return (
      <FoundSet
        actions={[
          {
            label: all ? "Clear the filters" : "Set the filters",
            onPress: make,
          },
        ]}
      />
    )
  return (
    <FoundSet
      line={made.line}
      note={made.note}
      actions={[{ label: "Undo", onPress: () => undo(made) }]}
      state={mine ? "current" : "past"}
    />
  )
}
