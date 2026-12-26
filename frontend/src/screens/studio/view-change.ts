import {
  ATTRIBUTE_LABEL,
  type ViewChange,
  type ViewSetting,
} from "@/data/agent/answer"
import {
  geometryBounds,
  inScope,
  plural,
  PROPOSED_ENDS,
  sectionMatches,
  unionBounds,
  type Bounds,
  type FilterRow,
  type SectionCriteria,
} from "@/data/derive"
import { factKeyIn } from "@/data/fact-catalogue"
import type { NetworkWords } from "@/data/network-words"
import type { Edition, Network, Section } from "@/data/schema"
import { isScreenFilter } from "@/data/screen-commands"

import {
  ALL_OFF,
  filterCriteria,
  FILTERS,
  inForce,
  type Filter,
  type FilterState,
  type FilterWords,
} from "./filters"
import { keysOf } from "@/lib/records"
import { rowWords } from "./table/filter-facts"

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
interface Planned {
  /** The selection after it; null when the selection is kept as it is. */
  next: string[] | null
  /** Sections selected, added, kept or taken away. */
  took: number
  /** How many are selected after it. */
  total: number
  /** Found, in the network, and not on the screen now. */
  hidden: string[]
  /** How many of the found are not in the data Studio loaded: outside the area
   * loaded, or gone since the Agent read them. */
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
  // Replacing the selection with itself changes nothing: said as already selected,
  // with nothing to undo.
  if (
    visible.length === selection.size &&
    visible.every((id) => selection.has(id))
  )
    return kept(0, hidden, visible.length)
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
  list?: boolean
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
    ...(by.list ? ["what the left list shows"] : []),
    ...(by.filters.length > 0 ? ["your filters"] : []),
  ]
  return parts.join(" and ") || "what the screen shows"
}

/** What the chat says for a change: one line, and a second when needed. */
export interface Said {
  line: string
  note?: string
  kept?: boolean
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
    `${plural(gone, "section")} found ${are(gone)} not in the data loaded here.`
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
    if (total === 0)
      return { line: "Nothing is selected to work on.", kept: true }
    return {
      line:
        mode === "narrow" && took > 0
          ? `All ${plural(total, "selected section")} already match: ${rule}.`
          : `Nothing selected matches: ${rule}. The selection is kept.`,
      ...rest,
      kept: true,
    }
  }
  if (already > 0)
    return {
      line: `Already selected, all ${already}: ${rule}.`,
      ...rest,
      kept: true,
    }
  if (hidden.length > 0)
    return {
      line: `Nothing ${mode === "add" ? "added" : "selected"}: ${rule}. ${
        hidden.length === 1
          ? "The 1 found is"
          : `All ${hidden.length} found are`
      } hidden by ${hiddenBy(by)}.`,
      ...notes(lost, cutShort && CUT),
      kept: true,
    }
  return {
    line: `No sections found: ${rule}. The selection is kept.`,
    ...notes(lost, cutShort && CUT),
    kept: true,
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

/*
 * Filtering from the chat (R46 to R50): the Agent sends each part of its rule
 * as the filter it takes to say the same. Studio sets one only when every
 * part has a filter and its own filters, alone, leave exactly the sections
 * the rule found: a filter that means something else is never set in the
 * rule's name (R47).
 */

/** A rule as settings of the Filters panel and the switch. */
interface FilterPlan {
  /** What to set, when every part has a filter. */
  set: Partial<FilterState>
  /** The parts no filter says, in the Agent's code's words. */
  none: string[]
}

/**
 * What each filter of the chat's catalogue (`data/screen-commands.json`) sets
 * on this screen, from one part of a rule; null when the part's value is not
 * one the filter can take. One entry per key of the catalogue, no more: a test
 * holds the two equal.
 */
export const SETS_FILTER: Record<
  string,
  (
    setting: ViewSetting,
    editions: readonly Edition[]
  ) => Partial<FilterState> | null
> = {
  state: ({ value }) => (value ? { states: [value] } : null),
  first_shown: ({ low, high }, editions) => {
    const ids = editions
      .filter(
        (edition) =>
          (low == null || edition.year >= low) &&
          (high == null || edition.year <= high)
      )
      .map((edition) => edition.id)
    // No edition of those years: the filter has nothing to tick.
    return ids.length > 0 ? { firstSeenEditions: ids } : null
  },
  pipeline: ({ value }) => (value === "none" ? { scope: "unplaced" } : null),
  lacking: ({ value }) =>
    value && ATTRIBUTE_LABEL[value]
      ? { unknownIn: [ATTRIBUTE_LABEL[value]] }
      : null,
  proposal_waiting: () => ({ needsDecisionOnly: true }),
  size: ({ value }) =>
    value
      ? {
          rows: [
            {
              fact: "size",
              comparison: "any-of",
              values: [value],
              low: null,
              high: null,
              inAnyGroup: false,
              from: "agent",
            },
          ],
        }
      : null,
  proposed_end: () => ({ proposedEnd: [...PROPOSED_ENDS] }),
  length: ({ low, high }) => ({
    ...(low != null ? { lengthFrom: low } : {}),
    ...(high != null ? { lengthTo: high } : {}),
  }),
  company: ({ value }) => (value ? { companies: [value] } : null),
}

/** Each part of a rule as the state its filter takes. */
export function planFilters(
  settings: readonly ViewSetting[],
  editions: readonly Edition[]
): FilterPlan {
  const set: Partial<FilterState> = {}
  const none: string[] = []
  const rows: FilterRow[] = []
  for (const setting of settings) {
    const { words, filter, low, high } = setting
    // Any claim waiting for review is the filter of that name, which turns
    // the table into one row per claim (plan 2026-12-18-001, R8a), not a row.
    if (setting.fact === "*" && setting.comparison === "proposal-waiting") {
      set.needsDecisionOnly = true
      continue
    }
    // Version 4: the setting carries the row it means; it lands as one.
    if (setting.fact && setting.comparison && !setting.kept) {
      rows.push({
        fact: setting.fact,
        comparison: setting.comparison,
        values: setting.values ?? [],
        low: low ?? null,
        high: high ?? null,
        inAnyGroup: setting.any_group ?? false,
        from: "agent",
      })
      continue
    }
    const made = isScreenFilter(filter)
      ? SETS_FILTER[filter]?.(setting, editions)
      : null
    if (made) Object.assign(set, made)
    else none.push(words)
  }
  if (rows.length > 0) set.rows = [...(set.rows ?? []), ...rows]
  return { set, none }
}

export function planFiltersIn(
  settings: readonly ViewSetting[],
  editions: readonly Edition[],
  w: NetworkWords
): FilterPlan {
  const plan = planFilters(settings, editions)
  const rows = plan.set.rows
  return rows
    ? {
        ...plan,
        set: {
          ...plan.set,
          rows: rows.map((r) => ({ ...r, fact: factKeyIn(r.fact, w) })),
        },
      }
    : plan
}

const nameKey = (words: string) =>
  words
    .trim()
    .replace(/^the\s+/i, "")
    .replace(/\s+/g, " ")
    .toLocaleLowerCase()

const escaped = (words: string) => words.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")

/**
 * The company names Studio holds that a person's words name, as whole
 * names: one that is the words, else every one the words are whole words
 * of ("Alder" names "Alder Gas Co.", never "Alderton Fuel").
 */
export function companiesNamed(
  words: string,
  held: readonly string[]
): string[] {
  const wanted = nameKey(words)
  if (wanted === "") return []
  const exact = held.filter((name) => nameKey(name) === wanted)
  if (exact.length > 0) return exact
  const within = new RegExp(
    `(^|[^\\p{L}\\p{N}])${escaped(wanted)}($|[^\\p{L}\\p{N}])`,
    "u"
  )
  return held.filter((name) => within.test(nameKey(name)))
}

/**
 * The plan with each company it sets put as the one name Studio holds for
 * the person's words; when the words name several, or none, the line that
 * says so and nothing set. The Company filter matches whole names only.
 */
export function matchCompanies(
  plan: FilterPlan,
  held: readonly string[]
): { plan: FilterPlan; refused: string | null } {
  const asked = plan.set.companies
  if (!asked || asked.length === 0) return { plan, refused: null }
  const named: string[] = []
  for (const words of asked) {
    const fits = companiesNamed(words, held)
    // Owner to word: the two lines below are placeholders until the owner
    // words them (plan 2026-12-14-002, open question 3).
    if (fits.length === 0)
      return {
        plan,
        refused: `No filter was set: no company here is called ${words}.`,
      }
    if (fits.length > 1)
      return {
        plan,
        refused: `No filter was set: ${words} could be ${fits.length} companies here (${fits.join(", ")}). Say which one.`,
      }
    named.push(fits[0])
  }
  return {
    plan: { ...plan, set: { ...plan.set, companies: named } },
    refused: null,
  }
}

/** The filters a plan sets, as entries of the filters' table. */
const filtersOf = (set: Partial<FilterState>) =>
  FILTERS.filter((filter) => Object.keys(filter.off).some((key) => key in set))

/**
 * The plan as it lands on this screen: on Pipelines the filters about a
 * section on its own are paused, so setting one moves the switch to All.
 */
export function landing(
  set: Partial<FilterState>,
  state: FilterState
): Partial<FilterState> {
  const paused =
    set.scope === undefined &&
    state.scope === "pipelines" &&
    filtersOf(set).some((filter) => filter.aboutSection)
  // The Agent's rows join the person's own; they never replace them.
  const withRows = set.rows
    ? { ...set, rows: [...state.rows, ...set.rows] }
    : set
  return paused ? { ...withRows, scope: "all" } : withRows
}

/** The sections a state of the filters and the switch leaves. */
export function leaves(
  state: FilterState,
  sections: readonly Section[],
  criteria: SectionCriteria,
  /** What the switch shows; `inScope` when not given. */
  inSwitch: (section: Section) => boolean = (section) =>
    inScope(section, state.scope)
): Section[] {
  const asked = { ...criteria, ...filterCriteria(state) }
  return sections.filter(
    (section) => inSwitch(section) && sectionMatches(section, asked)
  )
}

/** The sections the plan's filters leave with nothing else set. */
export function leavesAlone(
  set: Partial<FilterState>,
  state: FilterState,
  sections: readonly Section[],
  criteria: SectionCriteria
): Section[] {
  return leaves(
    { ...state, ...ALL_OFF, scope: "all", ...set },
    sections,
    criteria
  )
}

/**
 * Why the filters are not set for this rule, or null when they may be. The
 * found set is the check: where Studio's filters leave other sections than
 * the rule found, they do not mean the same, and none is set.
 */
export function filtersRefused(
  change: Pick<ViewChange, "settings" | "section_ids" | "cut_short" | "found">,
  plan: FilterPlan,
  alone: readonly Section[],
  exists: (id: string) => boolean
): string | null {
  if (change.settings.length === 0)
    return "No filter was set: the rule names nothing to filter by."
  if (plan.none.length > 0)
    return `No filter was set. There is no filter for: ${plan.none.join("; ")}.`
  // Settings the model named with no set found: nothing to check them
  // against, and only the catalogue's filters got this far (U3).
  if (change.found === false) return null
  // A list cut off cannot be checked against, so nothing is set (R47).
  if (change.cut_short)
    return "No filter was set: the list of what the rule found was cut short, so the filters could not be checked against it."
  const found = new Set(change.section_ids.filter(exists))
  const same =
    found.size === alone.length && alone.every((s) => found.has(s.id))
  return same
    ? null
    : `No filter was set: the filters would show ${plural(alone.length, "section")}, and the rule finds ${found.size}. They do not mean the same here.`
}

export const SCOPE_WORD = {
  all: "All",
  pipelines: "Pipelines", // words: the switch's own label
  unplaced: "Unplaced",
}

/** What a plan sets, each as its chip reads, the switch first. */
export function namesOf(
  set: Partial<FilterState>,
  state: FilterState,
  words: FilterWords
): string[] {
  const after = { ...state, ...set }
  return [
    ...(set.scope ? [`the switch on ${SCOPE_WORD[set.scope]}`] : []),
    ...filtersOf(set).map((filter) => filter.chip(after, words).label),
    // A row the Agent sent, as the filter builder words it ("Pipeline is
    // Gas Company"); live, it was left out and the line read "Filters set: .".
    // The person's own rows, which `landing` keeps beside them, are not named.
    ...(set.rows ?? [])
      .filter((row) => !state.rows.includes(row))
      .map((row) =>
        rowWords(
          row,
          words.pipelineName,
          words.factLabel,
          words.facts?.find((f) => f.key === row.fact)
        )
      ),
  ]
}

/** Whether the screen still holds everything the plan set. */
export function holds(set: Partial<FilterState>, state: FilterState): boolean {
  const keys = keysOf(set)
  const now = new Set(state.rows.map((row) => JSON.stringify(row)))
  return (
    keys.length > 0 &&
    keys.every((key) =>
      // Rows join the person's own: each of the plan's is still there.
      key === "rows"
        ? (set.rows ?? []).every((row) => now.has(JSON.stringify(row)))
        : JSON.stringify(set[key]) === JSON.stringify(state[key])
    )
  )
}

const show = (n: number) =>
  `${plural(n, "section")} ${n === 1 ? "shows" : "show"}.`

/** The sentence for filters the chat set (R48). */
export function sayFilters(
  names: readonly string[],
  shown: number,
  alone: number,
  cutShort = false
): Said {
  return {
    line: `Filters set: ${names.join(", ")}. ${show(shown)}`,
    ...notes(
      shown < alone &&
        `Your other filters narrow it: ${alone} match these alone.`,
      cutShort && CUT
    ),
  }
}

/** The sentence for every filter cleared from the chat. */
export const sayAllCleared = (any: boolean, shown: number): Said => ({
  line: any ? `Filters cleared. ${show(shown)}` : "No filters were set.",
})

/*
 * Looking from the chat (R54, R55): a thing the person named is found here,
 * by its code or its name, and what hides a section is said in the screen's
 * own words.
 */

type Look = NonNullable<ViewChange["look"]>
type Group = Network["pipelines"][number]

const key = (words: string) =>
  words
    .trim()
    .replace(/^the\s+/i, "")
    .toLocaleLowerCase()

const called = (thing: { code: string; name: string | null }, wanted: string) =>
  key(thing.code) === wanted ||
  (thing.name !== null && key(thing.name) === wanted)

/**
 * The group a choose or a style is about: the attached one by id, or the one
 * whose code or name is the person's words.
 */
export function groupNamed(
  pipelines: readonly Group[],
  id: string | null | undefined,
  named: string | null | undefined
): Group | null {
  if (id) return pipelines.find((p) => p.id === id) ?? null
  const wanted = named ? key(named) : null
  return wanted ? (pipelines.find((p) => called(p, wanted)) ?? null) : null
}

/**
 * The section and the group a look is about: the attached one by id, or the
 * one whose code or name is the person's words. A section's group comes with
 * it, so "open the pipeline" of an attached section finds one.
 */
export function lookedAt(
  look: Look,
  network: Pick<Network, "sections" | "pipelines">
): { section: Section | null; group: Group | null } {
  const wanted = look.named ? key(look.named) : null
  const section =
    network.sections.find((s) =>
      wanted ? called(s, wanted) : s.id === look.section_id
    ) ?? null
  const groupId = look.pipeline_id ?? section?.pipelineId
  const group =
    network.pipelines.find((p) =>
      wanted && !section ? called(p, wanted) : p.id === groupId
    ) ?? null
  return { section, group }
}

/** Why a section is not on the screen, or that it is. */
export function sayHidden(
  name: string,
  by: Hiding,
  state: FilterState,
  words: FilterWords
): string {
  const parts = [
    ...(by.scope ? [`the switch on ${SCOPE_WORD[state.scope]}`] : []),
    ...by.filters.map(
      (filter) => `the filter ${filter.chip(state, words).label}`
    ),
  ]
  return parts.length === 0
    ? `${name} is on the screen.`
    : `${name} is hidden by ${parts.join(" and ")}.`
}
