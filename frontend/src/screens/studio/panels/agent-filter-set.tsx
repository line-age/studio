import { useShallow } from "zustand/react/shallow"

import { FoundSet, type FoundSetAction } from "@/components/found-set"
import type { ViewChange } from "@/data/agent/answer"
import { inScope } from "@/data/derive"
import type { Section } from "@/data/schema"

import { ALL_OFF, filtersInForce, filterState } from "../filters"
import { useCriteria, useStudioData } from "../studio-data"
import { chatViewStands, useStudio } from "../studio-store"
import {
  clearing,
  filtersRefused,
  holds,
  landing,
  leaves,
  leavesAlone,
  namesOf,
  planFilters,
  sayAllCleared,
  sayCleared,
  sayFilters,
  type Said,
} from "../view-change"
import { useWords } from "../words-context"
import { useMadeOnArrival, useViewChange } from "./use-view-change"

const HELD = "Not made: a window is open. Close it, then press the button."

/**
 * A rule's filters on this screen (R46 to R50): what they would set, why they
 * may not be set, and the ways to set and to take them away. Shared by an
 * answer told to filter and by "Filter to these" on a selection.
 */
export function useChatFilters(change: ViewChange) {
  const { sectionById, network, shows } = useStudioData()
  const criteria = useCriteria()
  const state = useStudio(useShallow(filterState))
  const size = useWords().size
  const sections = [...sectionById.values()]
  const plan = planFilters(change.settings, network.editions)
  const refused = filtersRefused(
    change,
    plan,
    leavesAlone(plan.set, state, sections, criteria),
    (id) => sectionById.has(id)
  )
  const editions = new Map(network.editions.map((e) => [e.id, e.label]))
  const words = {
    editionLabel: (id: string) => editions.get(id) ?? id,
    // No setting names a tracer, so no chip here does.
    tracerName: () => "",
    size,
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
    /** Take away only what the rule's filters set; the sentence. */
    clear: (): Said => {
      const now = filterState(useStudio.getState())
      const next = clearing(plan.set, now)
      const shown = shownWith(next)
      useStudio.getState().applyChatView({ id: change.id, show: next })
      return sayCleared(namesOf(plan.set, now, words), shown)
    },
    /** Every filter off, the switch left alone; the sentence. */
    clearAll: (): Said => {
      const now = filterState(useStudio.getState())
      const any = filtersInForce(now).length > 0
      const shown = shownWith(ALL_OFF)
      if (any)
        useStudio.getState().applyChatView({ id: change.id, show: ALL_OFF })
      return sayAllCleared(any, shown)
    },
  }
}

/**
 * Filters set, or cleared, from the chat (Figma section 33, board A). Told
 * to: made once when the answer arrives, said in one line with what it set
 * and how many sections show. The selection is never touched. A rule no
 * filter says the same as sets nothing: `refused` says why, and the caller
 * offers to select instead.
 */
export function AgentFilterSet({ change }: { change: ViewChange }) {
  const { made, recorded, fresh, undone, held, hold, done, undo } =
    useViewChange(change)
  const filters = useChatFilters(change)
  const mine = useStudio(
    (s) => s.chatView?.id === change.id && chatViewStands(s)
  )
  const all = change.filter === "clear"

  const make = () => {
    if (useStudio.getState().editing !== null) return hold()
    done(all ? filters.clearAll() : filters.set())
  }
  useMadeOnArrival(change, fresh, recorded, make)

  if (undone) return <FoundSet line={made?.line} state="undone" />
  if (!made)
    return (
      <FoundSet
        line={held ? HELD : undefined}
        actions={[
          {
            label: all ? "Clear the filters" : "Set the filters",
            onPress: make,
          },
        ]}
      />
    )
  const actions: FoundSetAction[] = [
    ...(all
      ? []
      : [
          {
            label: "Open filters",
            onPress: () => useStudio.getState().setFiltersOpen(true),
          },
        ]),
    ...(!all && filters.inForce
      ? [{ label: "Clear these", onPress: () => done(filters.clear()) }]
      : []),
    { label: "Undo", onPress: () => undo(made) },
  ]
  return (
    <FoundSet
      line={made.line}
      note={made.note}
      actions={actions}
      state={mine ? "current" : "past"}
    />
  )
}
