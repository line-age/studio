import { useMemo, useState } from "react"

import { formatCount, plural } from "@/data/derive"

import { useStudio } from "../studio-store"
import type { TableColumn } from "./columns"
import { GroupRow } from "./group-row"
import { SectionRow } from "./section-row"
import { ShowMore } from "./show-more"
import {
  flatItems,
  groupedItems,
  type SectionGroup,
  type TableItem,
} from "./table-items"
import type { ListedSection } from "@/data/derive"

const flip = (set: ReadonlySet<string>, id: string) => {
  const next = new Set(set)
  if (!next.delete(id)) next.add(id)
  return next
}

export function TableBody({
  sections,
  groups,
  columns,
}: {
  sections: readonly ListedSection[]
  groups: readonly SectionGroup[] | null
  columns: readonly TableColumn[]
}) {
  const selection = useStudio((s) => s.selection)
  const toggleSelected = useStudio((s) => s.toggleSelected)
  const [folded, setFolded] = useState<ReadonlySet<string>>(new Set())
  const [opened, setOpened] = useState<ReadonlySet<string>>(new Set())
  const items = useMemo(
    () => (groups ? groupedItems(groups, folded, opened) : flatItems(sections)),
    [groups, sections, folded, opened]
  )
  const span = columns.length + 2
  const itemRow = (item: TableItem) => {
    switch (item.kind) {
      case "section":
        return (
          <SectionRow
            key={item.key}
            section={item.section}
            index={item.index}
            columns={columns}
            selected={selection.has(item.section.id)}
          />
        )
      case "group": {
        const picked = item.ids.filter((id) => selection.has(id)).length
        const id = item.key.slice("group:".length)
        return (
          <GroupRow
            key={item.key}
            columns={span}
            label={item.label}
            meta={`${plural(item.count, "section")} · ${formatCount(item.km)} km`}
            open={item.open}
            selected={
              picked === 0
                ? "none"
                : picked === item.ids.length
                  ? "all"
                  : "some"
            }
            onToggleOpen={() => setFolded((was) => flip(was, id))}
            onToggleSelected={() => toggleSelected(item.ids)}
          />
        )
      }
      case "more":
        return (
          <ShowMore
            key={item.key}
            columns={span}
            more={item.more}
            onShow={() => setOpened((was) => flip(was, item.group))}
          />
        )
    }
  }
  return items.map(itemRow)
}
