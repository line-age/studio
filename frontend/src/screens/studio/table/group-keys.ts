import { firstSeenEditionId, lengthKm, type ListedSection } from "@/data/derive"
import type { NetworkWords } from "@/data/network-words"

import type { ColumnContext } from "./columns"

/*
 * What the table can group sections by (Figma GroupMenu, `13:1460`): facts
 * whose values make a handful of groups. A section with no value is in the
 * Unknown group, always last. "Touches a pipeline" is in Figma but not
 * here: nothing in Studio works out which lines touch yet.
 */

interface GroupKey {
  key: string
  label: (w: NetworkWords) => string
  /** The group a section is in: its id, label and place; null for Unknown. */
  of: (
    s: ListedSection,
    ctx: ColumnContext
  ) => { id: string; label: string; order: number | string } | null
}

/** Lengths fall into these bands, in km. */
const BANDS = [
  { below: 10, label: "Under 10 km" },
  { below: 50, label: "10 to 50 km" },
  { below: 100, label: "50 to 100 km" },
  { below: Infinity, label: "100 km and over" },
]

export const UNKNOWN_GROUP = "unknown"

const GROUP_KEYS: readonly GroupKey[] = [
  {
    key: "first_seen",
    label: () => "First seen",
    of: (s, ctx) => {
      const first = firstSeenEditionId(s, ctx.editionYears)
      const year = first === null ? undefined : ctx.editionYears.get(first)
      return year === undefined
        ? null
        : { id: String(year), label: String(year), order: year }
    },
  },
  {
    key: "state",
    label: () => "State",
    of: (s, ctx) => {
      // A section across a border is in the group of both, named together.
      const states = ctx.statesOf.get(s.id) ?? []
      const label = states.join(", ")
      return label === "" ? null : { id: label, label, order: label }
    },
  },
  {
    key: "traced_by",
    label: () => "Traced by",
    of: (s) =>
      s.tracedBy
        ? { id: s.tracedBy.id, label: s.tracedBy.name, order: s.tracedBy.name }
        : null,
  },
  {
    key: "length",
    label: () => "Length",
    of: (s) => {
      const km = lengthKm(s)
      const i = BANDS.findIndex((band) => km < band.below)
      return { id: String(i), label: BANDS[i].label, order: i }
    },
  },
  {
    key: "proposed_pipeline",
    label: (w) => `Proposed ${w.line}`,
    of: (s, ctx) => {
      const proposed = s.proposedMemberships[0]
      if (!proposed) return null
      const line = ctx.network.pipelines.find(
        (p) => p.id === proposed.pipelineId
      )
      const label = line ? (line.name ?? line.code) : proposed.pipelineId
      return { id: proposed.pipelineId, label, order: label }
    },
  },
]

export const groupKeyOf = (key: string | null) =>
  GROUP_KEYS.find((g) => g.key === key)

/** A section's group id, Unknown's when it has no value. */
export const groupIdOf = (
  key: GroupKey,
  s: ListedSection,
  ctx: ColumnContext
) => key.of(s, ctx)?.id ?? UNKNOWN_GROUP

/**
 * Every key with how many groups it makes of `sections`, only those that
 * make two or more: a grouping into one group tells nothing apart.
 */
export function groupChoices(
  sections: readonly ListedSection[],
  ctx: ColumnContext
): { key: string; label: string; groups: number }[] {
  return GROUP_KEYS.flatMap((g) => {
    const ids = new Set(sections.map((s) => groupIdOf(g, s, ctx)))
    return ids.size > 1
      ? [{ key: g.key, label: g.label(ctx.words), groups: ids.size }]
      : []
  })
}

type Placed = { order: number | string } | null

/** Groups in their order: years and bands by number, names by name, Unknown last. */
export function byGroupOrder(a: Placed, b: Placed): number {
  if (a === null || b === null) return a === b ? 0 : a === null ? 1 : -1
  return typeof a.order === "number" && typeof b.order === "number"
    ? a.order - b.order
    : String(a.order).localeCompare(String(b.order), undefined, {
        numeric: true,
      })
}
