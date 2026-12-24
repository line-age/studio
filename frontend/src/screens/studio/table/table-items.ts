import { lengthKm, type ListedSection } from "@/data/derive"

import type { Group } from "./columns"
import { byGroupOrder } from "./group-keys"

export const FIRST_ROWS = 3

export type TableItem =
  | { kind: "section"; key: string; section: ListedSection; index: number }
  | {
      kind: "group"
      key: string
      label: string
      count: number
      km: number
      ids: readonly string[]
      open: boolean
    }
  | { kind: "more"; key: string; group: string; more: number }

export interface SectionGroup {
  id: string
  place: Group | null
  sections: readonly ListedSection[]
}

export function flatItems(sections: readonly ListedSection[]): TableItem[] {
  return sections.map((section, i) => ({
    kind: "section",
    key: section.id,
    section,
    index: i + 1,
  }))
}

export function groupedItems(
  groups: readonly SectionGroup[],
  folded: ReadonlySet<string>,
  opened: ReadonlySet<string>,
  none = "Unknown"
): TableItem[] {
  const items: TableItem[] = []
  let index = 0
  for (const { id, place, sections } of [...groups].sort((a, b) =>
    byGroupOrder(a.place, b.place)
  )) {
    const open = !folded.has(id)
    items.push({
      kind: "group",
      key: `group:${id}`,
      label: place?.label ?? none,
      count: sections.length,
      km: sections.reduce((sum, s) => sum + lengthKm(s), 0),
      ids: sections.map((s) => s.id),
      open,
    })
    if (!open) continue
    const shown = opened.has(id) ? sections : sections.slice(0, FIRST_ROWS)
    for (const section of shown)
      items.push({
        kind: "section",
        key: section.id,
        section,
        index: (index += 1),
      })
    if (sections.length > shown.length)
      items.push({
        kind: "more",
        key: `more:${id}`,
        group: id,
        more: sections.length - shown.length,
      })
  }
  return items
}
