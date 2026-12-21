import type { MapColour, ViewChange } from "@/data/agent/answer"
import type { LineColour, SeriesColour } from "@/data/agent/widget-spec"
import type { NetworkWords } from "@/data/network-words"
import type { Network } from "@/data/schema"

import type { ChatColour } from "./studio-store"
import { PALETTE } from "./map/pipeline-style"
import { groupKeyOf } from "./table/group-keys"
import { groupNamed } from "./view-change"

/*
 * How the chat colours the map (KTD9, R18), worked out here and nowhere else,
 * so the map, the map key and the chat's widget never disagree. Colour only:
 * weight and dash keep their meaning. By a fact, the map's six line colours
 * (Figma `121:105`, the map key's); a set, the colour the person asked for
 * (the owner, 2026-12-14), never the selection's blue (chart-1).
 */

/** The six colours groups take by a fact, in order: the map's line colours. */
const BY_COLOURS = ["pine", "slate", "brown", "rose", "moss", "navy"] as const
type ByColour = (typeof BY_COLOURS)[number]

/** A line's colour from the chat: a group's, a chart's series colour or a set's. */
export type { LineColour }

/** The token each token colour is drawn in: the map reads it, the legend uses it. */
export const TOKEN_OF: Record<SeriesColour | MapColour, `--${string}`> = {
  "chart-1": "--chart-1",
  "chart-2": "--chart-2",
  "chart-3": "--chart-3",
  "chart-4": "--chart-4",
  "chart-5": "--chart-5",
  unknown: "--state-unknown",
  muted: "--off-foreground",
  red: "--state-rejected",
  green: "--state-cited",
  orange: "--state-unknown",
  purple: "--state-ai",
  yellow: "--state-note",
}

/**
 * A group's colour by a fact: the map's line colours, which are not tokens
 * yet (`PALETTE`, written once in `map/pipeline-style.ts`).
 */
const palette = (name: string) =>
  PALETTE.find((colour) => colour.name === name)?.color ?? ""
export const BY_COLOUR_VALUE: Record<ByColour, string> = {
  pine: palette("Pine"),
  slate: palette("Slate"),
  brown: palette("Brown"),
  rose: palette("Rose"),
  moss: palette("Moss"),
  navy: palette("Navy"),
}

const isBy = (colour: LineColour): colour is ByColour =>
  BY_COLOURS.some((by) => by === colour)

/** A line colour as CSS, for anything drawn off the map. */
export const colourCss = (colour: LineColour) =>
  isBy(colour) ? BY_COLOUR_VALUE[colour] : `var(${TOKEN_OF[colour]})`

/**
 * The colours a set can be picked in: the map's six line colours (Figma
 * `121:185`). A colour the person named by word (red) is drawn as asked and
 * offered beside them; none is the selection's blue.
 */
export const SET_COLOURS: readonly LineColour[] = BY_COLOURS

/** The colours' names, as a person reads them. */
export const COLOUR_NAMES: Record<LineColour, string> = {
  "chart-1": "Blue",
  "chart-2": "Deep blue",
  "chart-3": "Slate",
  "chart-4": "Light blue",
  "chart-5": "Dark slate",
  unknown: "Orange",
  muted: "Grey",
  red: "Red",
  green: "Green",
  orange: "Orange",
  purple: "Purple",
  yellow: "Yellow",
  pine: "Pine",
  slate: "Slate",
  brown: "Brown",
  rose: "Rose",
  moss: "Moss",
  navy: "Navy",
}

/** One row of a legend: a colour, what it means and how many lines. */
export interface LegendRow {
  label: string
  count: number
  colour: LineColour
}

/** The colour of each line the chat coloured, and its legend. */
export interface Colouring {
  colourOf: ReadonlyMap<string, LineColour>
  /** The words along a line, while the widget labels each line; else none. */
  labelOf?: (sectionId: string) => string
  /** Lines drawn faint: every line outside a set, when it fades the rest. */
  faint: (sectionId: string) => boolean
  legend: readonly LegendRow[]
}

/**
 * Every line by its group: up to six groups a colour each; past six, the five
 * largest (by count, then by name) and the rest together as "n more owners"
 * in the sixth. Unknown keeps its own colour, always last. A line in no group
 * is Unknown.
 */
export function colourByGroups<S extends { id: string }>(
  sections: readonly S[],
  groupOf: (section: S) => { id: string; label: string } | null,
  /** The groups in the plural, for the folded row: "owners". */
  plural = "groups"
): Colouring {
  const groups = new Map<string, { label: string; ids: string[] }>()
  const unknown: string[] = []
  for (const section of sections) {
    const group = groupOf(section)
    if (group === null) {
      unknown.push(section.id)
      continue
    }
    const held = groups.get(group.id) ?? { label: group.label, ids: [] }
    held.ids.push(section.id)
    groups.set(group.id, held)
  }
  const ordered = [...groups.values()].sort(
    (a, b) => b.ids.length - a.ids.length || a.label.localeCompare(b.label)
  )
  const room =
    ordered.length > BY_COLOURS.length ? BY_COLOURS.length - 1 : ordered.length
  const colourOf = new Map<string, LineColour>()
  const legend: LegendRow[] = []
  ordered.slice(0, room).forEach((group, i) => {
    const colour = BY_COLOURS[i]
    group.ids.forEach((id) => colourOf.set(id, colour))
    legend.push({ label: group.label, count: group.ids.length, colour })
  })
  const rest = ordered.slice(room)
  if (rest.length > 0) {
    const colour = BY_COLOURS[BY_COLOURS.length - 1]
    const ids = rest.flatMap((group) => group.ids)
    ids.forEach((id) => colourOf.set(id, colour))
    legend.push({
      label: `${rest.length} more ${plural}`,
      count: ids.length,
      colour,
    })
  }
  if (unknown.length > 0) {
    unknown.forEach((id) => colourOf.set(id, "unknown"))
    legend.push({ label: "Unknown", count: unknown.length, colour: "unknown" })
  }
  return { colourOf, faint: () => false, legend }
}

/** One set in one colour; every other line faint when `fade`. */
export function colourOneSet(
  sectionIds: ReadonlySet<string>,
  colour: LineColour,
  label: string,
  fade: boolean
): Colouring {
  return {
    colourOf: new Map([...sectionIds].map((id) => [id, colour])),
    faint: (id) => fade && !sectionIds.has(id),
    legend: [{ label, count: sectionIds.size, colour }],
  }
}

/**
 * Why the colour the person named is not the one drawn, in a sentence: a word
 * the map has no colour for, drawn in the default. Null when none was asked.
 */
export function askedNote(
  asked: string | null | undefined,
  drawn: MapColour
): string | null {
  if (!asked) return null
  const word = asked.charAt(0).toUpperCase() + asked.slice(1)
  return `${word} is not one of the map's colours, so it is drawn in ${COLOUR_NAMES[drawn].toLocaleLowerCase()}.`
}

/** What a colouring the chat sent makes of the screen, and its line. */
interface ColourPlan {
  /** Null when it colours nothing: the line says why. */
  colour: ChatColour | null
  line: string
  note?: string
}

/**
 * The colouring a view change asks for, on this network and selection: by a
 * fact the table can group by, or one set (the sections given, a group by id
 * or by name, or the selection as it is). Every sentence is Studio's.
 */
export function planColour(
  change: ViewChange,
  network: Network,
  selection: ReadonlySet<string>,
  w: NetworkWords
): ColourPlan {
  if (change.colour_by) {
    const key = groupKeyOf(change.colour_by.fact, w)
    if (!key)
      return {
        colour: null,
        line: `The map cannot be coloured by ${change.colour_by.fact.replaceAll("_", " ")}.`,
      }
    return {
      colour: { kind: "by", fact: change.colour_by.fact },
      line: `Coloured the map by ${key.label(w).toLocaleLowerCase()}.`,
    }
  }
  const set = change.colour_set
  if (!set) return { colour: null, line: "Nothing to colour." }
  const inNetwork = new Set(network.sections.map((s) => s.id))
  let ids: string[]
  let label: string
  if (set.selection) {
    ids = [...selection].filter((id) => inNetwork.has(id))
    if (ids.length === 0)
      return { colour: null, line: "Nothing is selected to colour." }
    label = "the selection"
  } else if (set.pipeline_id || set.named) {
    const group = groupNamed(network.pipelines, set.pipeline_id, set.named)
    // Not a pipeline: sections by their code or name ("section S-0142").
    const named =
      group || !set.named ? [] : sectionsNamed(network.sections, set.named)
    if (group) {
      ids = network.sections
        .filter((s) => s.pipelineId === group.id)
        .map((s) => s.id)
      label = group.name ?? group.code
    } else if (named.length > 0) {
      ids = named
      const one = network.sections.find((s) => s.id === named[0])
      label =
        named.length === 1 && one
          ? (one.name ?? one.code)
          : `${named.length} sections`
    } else
      return {
        colour: null,
        line: `I found no ${w.line} or section by that name.`,
      }
  } else {
    ids = set.section_ids.filter((id) => inNetwork.has(id))
    if (ids.length === 0)
      return { colour: null, line: "Those sections are not in the data here." }
    label = ids.length === 1 ? "1 section" : `${ids.length} sections`
  }
  const note = askedNote(set.asked, set.colour)
  return {
    colour: {
      kind: "set",
      sectionIds: new Set(ids),
      label,
      colour: set.colour,
      fade: set.fade_others,
    },
    line: `Coloured ${label} ${COLOUR_NAMES[set.colour].toLocaleLowerCase()}${
      set.fade_others ? "; every other line is faint" : ""
    }.`,
    ...(note ? { note } : {}),
  }
}

/**
 * The pipelines one chat colour holds for, whole: every one of its sections
 * coloured, all alike. As CSS colours, for a circle that is not on the map.
 */
export function pipelineColours(
  sections: readonly { id: string; pipelineId: string | null }[],
  colouring: Colouring | null
): ReadonlyMap<string, string> {
  const out = new Map<string, string>()
  if (colouring === null) return out
  const seen = new Map<string, LineColour | null>()
  for (const { id, pipelineId } of sections) {
    if (pipelineId === null) continue
    const colour = colouring.colourOf.get(id) ?? null
    const before = seen.get(pipelineId)
    seen.set(
      pipelineId,
      before === undefined || before === colour ? colour : null
    )
  }
  for (const [pipelineId, colour] of seen)
    if (colour !== null) out.set(pipelineId, colourCss(colour))
  return out
}

const sectionKey = (words: string) =>
  words
    .trim()
    .replace(/^the\s+/i, "")
    .replace(/^sections?\s+/i, "")
    .toLocaleLowerCase()

/**
 * The sections the person named for a colour, by code or by name: "section
 * S-0142", "S-0142 and S-0150", "the section Alder to Birch". None when any
 * name finds nothing, so a typo colours nothing rather than less.
 */
function sectionsNamed(
  sections: readonly { id: string; code: string; name: string | null }[],
  named: string
): string[] {
  const whole = sectionKey(named)
  const byName = sections.filter((s) => s.name?.toLocaleLowerCase() === whole)
  if (byName.length > 0) return byName.map((s) => s.id)
  const parts = whole.split(/\s*(?:,|\band\b|&)\s*/).filter(Boolean)
  const ids = parts.map(
    (part) => sections.find((s) => s.code.toLocaleLowerCase() === part)?.id
  )
  return ids.every((id) => id !== undefined) ? ids : []
}
