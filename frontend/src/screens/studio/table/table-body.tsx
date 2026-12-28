import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type RefObject,
} from "react"
import {
  defaultRangeExtractor,
  useVirtualizer,
  type Range,
} from "@tanstack/react-virtual"

import { plural, type ListedSection } from "@/data/derive"
import { wholeLength } from "@/data/length-unit"

import { tickSections } from "./tick-sections"
import { useStudio } from "../studio-store"
import { useLengthUnit } from "../units/length-unit-store"
import type { TableColumn } from "./columns"
import { GroupRow } from "./group-row"
import { spanOf } from "./lead-columns"
import { SectionRow } from "./section-row"
import { ShowMore } from "./show-more"
import {
  FIRST_ROWS,
  flatItems,
  groupedItems,
  type SectionGroup,
  type TableItem,
} from "./table-items"

const SECTION_HEIGHT = 30
const BAND_HEIGHT = 28
const HEAD_AND_FOOT = 57
const MARGIN_ROWS = 12
const FIRST_BODY_ROW = 2

const flip = (set: ReadonlySet<string>, id: string) => {
  const next = new Set(set)
  if (!next.delete(id)) next.add(id)
  return next
}

const withPinned = (range: Range, pinned: number) => {
  const indexes = defaultRangeExtractor(range)
  if (pinned < 0 || indexes.includes(pinned)) return indexes
  return [...indexes, pinned].sort((a, b) => a - b)
}

export function TableBody({
  sections,
  groups,
  none,
  columns,
  scroller,
  onRowCount,
}: {
  sections: readonly ListedSection[]
  groups: readonly SectionGroup[] | null
  none?: string
  columns: readonly TableColumn[]
  scroller: RefObject<HTMLElement | null>
  onRowCount: (count: number) => void
}) {
  const unit = useLengthUnit()
  const selection = useStudio((s) => s.selection)
  const [folded, setFolded] = useState<ReadonlySet<string>>(new Set())
  const [opened, setOpened] = useState<ReadonlySet<string>>(new Set())
  const [focused, setFocused] = useState<string | null>(null)
  const clicked = useStudio((s) =>
    s.clicked?.kind === "section" && s.clicked.opened === undefined
      ? s.clicked
      : null
  )
  const [sought, setSought] = useState<typeof clicked>(null)
  if (clicked !== sought) {
    setSought(clicked)
    const group = groups?.find((g) =>
      g.sections.some((s) => s.id === clicked?.id)
    )
    if (group) {
      if (folded.has(group.id)) setFolded(flip(folded, group.id))
      const place = group.sections.findIndex((s) => s.id === clicked?.id)
      if (place >= FIRST_ROWS) setOpened(new Set(opened).add(group.id))
    }
  }
  const items = useMemo(
    () =>
      groups ? groupedItems(groups, folded, opened, none) : flatItems(sections),
    [groups, sections, folded, opened, none]
  )
  useLayoutEffect(() => onRowCount(items.length), [items.length, onRowCount])
  const pinned = useMemo(
    () => (focused === null ? -1 : items.findIndex((i) => i.key === focused)),
    [items, focused]
  )
  const virtualizer = useVirtualizer({
    count: items.length,
    getScrollElement: () => scroller.current,
    estimateSize: (i) =>
      items[i].kind === "section" ? SECTION_HEIGHT : BAND_HEIGHT,
    getItemKey: (i) => items[i].key,
    overscan: MARGIN_ROWS,
    rangeExtractor: (range) => withPinned(range, pinned),
    scrollPaddingEnd: HEAD_AND_FOOT,
    useFlushSync: false,
  })
  const revealed = useRef<typeof clicked>(null)
  useEffect(() => {
    if (sought === revealed.current) return
    revealed.current = sought
    const at = items.findIndex((i) => i.key === sought?.id)
    if (at >= 0) virtualizer.scrollToIndex(at, { align: "auto" })
  }, [sought, items, virtualizer])
  const span = spanOf(columns.length)

  const itemRow = (item: TableItem, at: number) => {
    const rowIndex = FIRST_BODY_ROW + at
    switch (item.kind) {
      case "section":
        return (
          <SectionRow
            key={item.key}
            section={item.section}
            index={item.index}
            columns={columns}
            selected={selection.has(item.section.id)}
            rowIndex={rowIndex}
            onFocus={() => setFocused(item.key)}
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
            meta={`${plural(item.count, "section")} · ${wholeLength(item.km, unit)}`}
            open={item.open}
            selected={
              picked === 0
                ? "none"
                : picked === item.ids.length
                  ? "all"
                  : "some"
            }
            onToggleOpen={() => setFolded((was) => flip(was, id))}
            onToggleSelected={() => tickSections(item.ids)}
            rowIndex={rowIndex}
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
            rowIndex={rowIndex}
          />
        )
    }
  }

  const gap = (height: number, key: string) =>
    height > 0 ? (
      <tr key={key} aria-hidden style={{ height }}>
        <td colSpan={span} className="p-0" />
      </tr>
    ) : null

  const drawn = virtualizer.getVirtualItems()
  const rows = []
  let end = 0
  for (const v of drawn) {
    rows.push(gap(v.start - end, `gap:${v.key}`))
    rows.push(itemRow(items[v.index], v.index))
    end = v.end
  }
  rows.push(gap(virtualizer.getTotalSize() - end, "gap:end"))
  return rows
}
