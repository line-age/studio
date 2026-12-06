import type { ViewChange } from "@/data/agent/answer"
import {
  geometryBounds,
  plural,
  sectionMatches,
  unionBounds,
  type Bounds,
  type SectionCriteria,
} from "@/data/derive"
import type { Section } from "@/data/schema"

import {
  ALL_OFF,
  filterCriteria,
  FILTERS,
  inForce,
  type Filter,
  type FilterState,
} from "./filters"

/*
 * A change to the view the Agent sent (Figma section 33; plan 2026-12-06-004):
 * what it does to the selection, what hides part of the found set, and the
 * words the chat says. Pure: the screen's state comes in, the next selection
 * and the sentence go out. The Agent found the set across the network; only
 * Studio knows what the screen shows, so the counts a person reads are made
 * here (R7, R30) and never taken from the Agent.
 */

export type SelectMode = "replace" | "add" | "narrow" | "drop"

/** What a found set does to the selection. */
export interface Planned {
  /** The selection after it; null when the selection is kept as it is. */
  next: string[] | null
  /** Sections selected, added, kept or taken away. */
  took: number
  /** How many are selected after it. */
  total: number
  /** Found, in the network, and not on the screen now. */
  hidden: string[]
  /** How many of the found the network no longer holds. */
  gone: number
  /** Add only: found, on the screen, and selected already. */
  already: number
}

/**
 * The selection after a found set is taken to it. Replace and add take only
 * what the screen shows (`shows`); narrow and take away work on the selection
 * as it is, shown or not (R11). A change that would do nothing keeps the
 * selection (R9, R14).
 */
export function planSelect(
  mode: SelectMode,
  found: readonly string[],
  selection: ReadonlySet<string>,
  exists: (id: string) => boolean,
  shows: (id: string) => boolean
): Planned {
  const known = found.filter(exists)
  const gone = found.length - known.length
  const kept = (took: number, hidden: string[] = [], already = 0): Planned => ({
    next: null,
    took,
    total: selection.size,
    hidden,
    gone,
    already,
  })
  if (mode === "narrow" || mode === "drop") {
    const inFound = new Set(known)
    const next = [...selection].filter(
      (id) => inFound.has(id) === (mode === "narrow")
    )
    const took = mode === "narrow" ? next.length : selection.size - next.length
    // Narrowing to nothing, or taking nothing away, changes nothing.
    if (took === 0) return kept(0)
    if (mode === "narrow" && next.length === selection.size) return kept(took)
    return { next, took, total: next.length, hidden: [], gone, already: 0 }
  }
  const visible = known.filter(shows)
  const hidden = known.filter((id) => !shows(id))
  if (mode === "add") {
    const added = visible.filter((id) => !selection.has(id))
    const already = visible.length - added.length
    if (added.length === 0) return kept(0, hidden, already)
    const next = [...selection, ...added]
    return {
      next,
      took: added.length,
      total: next.length,
      hidden,
      gone,
      already,
    }
  }
  if (visible.length === 0) return kept(0, hidden)
  return {
    next: visible,
    took: visible.length,
    total: visible.length,
    hidden,
    gone,
    already: 0,
  }
}

/** What hides sections: the switch, and each filter that alone would. */
export interface Hiding {
  scope: boolean
  filters: Filter[]
}

/**
 * Which of the switch and the filters hide these sections. A filter hides one
 * when, alone, it leaves that section out: so "Show them" clears only what is
 * in the way (R8), never a filter the sections pass.
 */
export function hiding(
  hidden: readonly Section[],
  state: FilterState,
  criteria: SectionCriteria,
  inScope: (id: string) => boolean
): Hiding {
  const off = filterCriteria({ ...state, ...ALL_OFF })
  return {
    scope: hidden.some((section) => !inScope(section.id)),
    filters: FILTERS.filter((filter) => {
      if (!inForce(filter, state)) return false
      const alone = { ...criteria, ...off, ...filter.criteria(state) }
      return hidden.some((section) => !sectionMatches(section, alone))
    }),
  }
}

/** The state that takes away what hides them. */
export function showing(by: Hiding): Partial<FilterState> {
  return Object.assign(
    {},
    ...by.filters.map((filter) => filter.off),
    by.scope ? { scope: "all" } : {}
  )
}

function hiddenBy(by: Hiding): string {
  const parts = [
    ...(by.scope ? ["the switch"] : []),
    ...(by.filters.length > 0 ? ["your filters"] : []),
  ]
  return parts.join(" and ") || "what the screen shows"
}

/** What the chat says for a change: one line, and a second when needed. */
export interface Said {
  line: string
  note?: string
}

const CUT = "The list was cut off, so the set may be incomplete."

const notes = (...parts: (string | false | undefined)[]) => {
  const said = parts.filter(Boolean).join(" ")
  return said ? { note: said } : {}
}

/**
 * The sentence for a selection the chat made (R3, R8 to R10, R14, R30). The
 * count said first is what happened on the screen; what is hidden comes after
 * it. `rule` is the Agent's code's words for the rule.
 */
export function saySelect(
  mode: SelectMode,
  rule: string,
  planned: Planned,
  by: Hiding,
  cutShort = false
): Said {
  const { took, total, hidden, gone, already } = planned
  const are = (n: number) => (n === 1 ? "is" : "are")
  const more =
    hidden.length > 0 &&
    `${hidden.length} more ${are(hidden.length)} hidden by ${hiddenBy(by)}.`
  const lost =
    gone > 0 &&
    `${plural(gone, "section")} found then ${are(gone)} no longer in the data.`
  const rest = notes(more, lost, cutShort && CUT)
  if (planned.next !== null)
    return {
      line: {
        replace: `Selected ${plural(took, "section")}: ${rule}.`,
        add: `Added ${took}: ${rule}. ${total} selected.`,
        narrow: `Kept ${took}: ${rule}. ${total} selected.`,
        drop: `Took away ${took}: ${rule}. ${total} selected.`,
      }[mode],
      ...rest,
    }
  if (mode === "narrow" || mode === "drop") {
    if (total === 0) return { line: "Nothing is selected to work on." }
    return {
      line:
        mode === "narrow" && took > 0
          ? `All ${plural(total, "selected section")} already match: ${rule}.`
          : `Nothing selected matches: ${rule}. The selection is kept.`,
      ...rest,
    }
  }
  if (already > 0)
    return {
      line: `Already selected, all ${already}: ${rule}.`,
      ...rest,
    }
  if (hidden.length > 0)
    return {
      line: `Nothing ${mode === "add" ? "added" : "selected"}: ${rule}. ${
        hidden.length === 1
          ? "The 1 found is"
          : `All ${hidden.length} found are`
      } hidden by ${hiddenBy(by)}.`,
      ...notes(lost, cutShort && CUT),
    }
  return {
    line: `No sections found: ${rule}. The selection is kept.`,
    ...notes(lost, cutShort && CUT),
  }
}

/** Where a view change sends the map, as bounds; null when it has nowhere. */
export function fitBounds(
  fit: NonNullable<ViewChange["fit"]>,
  sectionById: ReadonlyMap<string, Section>,
  selection: ReadonlySet<string>,
  sectionsOf: (pipelineId: string) => readonly string[]
): Bounds | null {
  if (fit.bounds) return fit.bounds
  const ids = fit.selection
    ? [...selection]
    : fit.pipeline_id
      ? sectionsOf(fit.pipeline_id)
      : fit.section_ids
  return boundsOf(ids, sectionById)
}

/** The box round these sections; null for none of them. */
export function boundsOf(
  ids: readonly string[],
  sectionById: ReadonlyMap<string, Section>
): Bounds | null {
  return unionBounds(
    ids.flatMap((id) => {
      const section = sectionById.get(id)
      return section ? [geometryBounds(section.geometry)] : []
    })
  )
}
