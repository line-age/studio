import { factKeyIn } from "@/data/fact-catalogue"
import type { ListedSection } from "@/data/derive"
import type { NetworkWords } from "@/data/network-words"

import {
  columnsFor,
  groupOfColumn,
  type ColumnContext,
  type Group,
} from "./columns"

/*
 * What the table can group sections by (Figma GroupMenu, `13:1460`): every
 * fact a column shows, from the same catalogue as the columns and the
 * filter, then Proposed pipeline, which no column shows. A section with no
 * value is in the Unknown group, always last. "Touches a pipeline" is in
 * Figma but not here: nothing in Studio works out which lines touch yet.
 */

interface GroupKey {
  key: string
  label: (w: NetworkWords) => string
  /** Its values in the plural: "owners", "years". */
  plural: (w: NetworkWords) => string
  /** The group a section is in; null for Unknown. */
  of: (s: ListedSection, ctx: ColumnContext) => Group | null
}

const UNKNOWN_GROUP = "unknown"

const PROPOSED_PIPELINE: GroupKey = {
  key: "proposed_pipeline",
  label: (w) => `Proposed ${w.line}`,
  plural: (w) => w.lines,
  of: (s, ctx) => {
    const proposed = s.proposedMemberships[0]
    if (!proposed) return null
    const line = ctx.network.pipelines.find((p) => p.id === proposed.pipelineId)
    const label = line ? (line.name ?? line.code) : proposed.pipelineId
    return { id: proposed.pipelineId, label, order: label }
  },
}

/** Every key this network's words offer, in the table's order. */
function groupKeys(w: NetworkWords): GroupKey[] {
  return [
    ...columnsFor(w).flatMap((c): GroupKey[] =>
      c.filter
        ? [
            {
              key: c.id,
              label: c.label,
              plural: c.filter.plural,
              of: (s, ctx) => groupOfColumn(c, s, ctx),
            },
          ]
        : []
    ),
    PROPOSED_PIPELINE,
  ]
}

/** The key a group is kept under in the address, for these words. */
export const groupKeyOf = (key: string | null, w: NetworkWords) =>
  key === null
    ? undefined
    : groupKeys(w).find((g) => g.key === factKeyIn(key, w))

/** A section's group id, Unknown's when it has no value. */
export const groupIdOf = (
  key: GroupKey,
  s: ListedSection,
  ctx: ColumnContext
) => key.of(s, ctx)?.id ?? UNKNOWN_GROUP

/**
 * Every key with how many groups it makes of `sections`, one that makes a
 * single group too: the list is always the whole list of facts.
 */
export function groupChoices(
  sections: readonly ListedSection[],
  ctx: ColumnContext
): { key: string; label: string; groups: number }[] {
  return groupKeys(ctx.words).map((g) => ({
    key: g.key,
    label: g.label(ctx.words),
    groups: new Set(sections.map((s) => groupIdOf(g, s, ctx))).size,
  }))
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
