import { factKeyIn } from "@/data/fact-catalogue"
import { useMemo, useRef, useState } from "react"

import { spreadWidths } from "./spread-widths"
import {
  columnGroupingFeature,
  columnSizingFeature,
  columnVisibilityFeature,
  createColumnHelper,
  createGroupedRowModel,
  createSortedRowModel,
  rowSortingFeature,
  tableFeatures,
  useTable,
  type ColumnSizingState,
  type ColumnVisibilityState,
} from "@tanstack/react-table"

import { Icon } from "@/components/icons/icon"
import { IconButton } from "@/components/icon-button"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import {
  NO_CRITERIA,
  plural,
  sectionMatches,
  type FilterRow,
  type ListedSection,
  type SectionCriteria,
} from "@/data/derive"
import { networkKey } from "@/data/network-words"
import { cn } from "@/lib/utils"

import { useCriteria, useStudioData } from "../studio-data"
import { ALL_SECTIONS, useStudio } from "../studio-store"
import { useWords } from "../words-context"
import { columnsFor, footerOf, heldBy, originWords } from "./columns"
import { ColumnsMenu } from "./columns-menu"
import { FilterButton } from "./filter-button"
import { groupChoices, groupIdOf, groupKeyOf } from "./group-keys"
import { GroupMenu } from "./group-menu"
import { COLUMN_MAX, COLUMN_MIN, HeadCell } from "./head-cell"
import { leadWidth, spanOf } from "./lead-columns"
import { keep, keptSizes } from "./kept"
import { SearchField } from "./search-field"
import { TableBar } from "./table-bar"
import { TableBody } from "./table-body"
import { CloseTable, TableFrame } from "./table-frame"
import { TableFooter, type ColumnSum } from "./table-footer"
import {
  useColumnContext,
  useFilterCount,
  useShownSections,
} from "./use-shown-sections"

/*
 * The table under the map (Figma Table, `6:686`): the one list of
 * sections. It lists what the left list chose, narrowed by the filter rows
 * and the search: the same sections the map draws. TanStack Table sorts,
 * hides and sizes columns (KTD13); which sections show is Studio's, not
 * TanStack's. Column widths a person drags are kept in this browser, one
 * set per network.
 */

const features = tableFeatures({
  rowSortingFeature,
  columnVisibilityFeature,
  columnGroupingFeature,
  columnSizingFeature,
  sortedRowModel: createSortedRowModel(),
  groupedRowModel: createGroupedRowModel(),
})
const helper = createColumnHelper<typeof features, ListedSection>()
const GROUP_COLUMN = "group"

/** Numbers by size, words as a person reads them (S-2 before S-10). */
function compare(a: unknown, b: unknown): number {
  if (typeof a === "number" && typeof b === "number") return a - b
  return String(a).localeCompare(String(b), undefined, { numeric: true })
}

export function SectionTable({ onClose }: { onClose: () => void }) {
  const w = useWords()
  const ctx = useColumnContext()
  const { network, everySection } = useStudioData()
  const { shown, total } = useShownSections()
  const filterCount = useFilterCount()
  const chosen = useStudio((s) => s.chosen)
  const choose = useStudio((s) => s.choose)
  const sort = useStudio((s) => s.sort)
  const setSort = useStudio((s) => s.setSort)
  const query = useStudio((s) => s.query)
  const setQuery = useStudio((s) => s.setQuery)
  const group = useStudio((s) => s.group)
  const setGroup = useStudio((s) => s.setGroup)
  const groupKey = groupKeyOf(group, w)
  const selection = useStudio((s) => s.selection)
  const select = useStudio((s) => s.select)
  const setClicked = useStudio((s) => s.setClicked)
  const setRightTab = useStudio((s) => s.setRightTab)
  const toggleSelected = useStudio((s) => s.toggleSelected)
  const ticked = useMemo(
    () => shown.filter((s) => selection.has(s.id)).length,
    [shown, selection]
  )
  const editSelected = () => {
    const [first] = selection
    setRightTab("details")
    setClicked(
      selection.size === 1
        ? { kind: "section", id: first }
        : { kind: "selection", opened: true }
    )
  }
  const [searching, setSearching] = useState(query.trim() !== "")
  const [toggled, setToggled] = useState<ColumnVisibilityState>({})
  const sizesKey = `studio.table-columns.${networkKey(network)}`
  const kept = (key: string) =>
    Object.fromEntries(
      Object.entries(keptSizes(key)).map(([id, width]) => [
        factKeyIn(id, w),
        width,
      ])
    )
  const [sized, setSized] = useState(() => ({
    key: sizesKey,
    sizes: kept(sizesKey),
  }))
  // Another network keeps its own widths.
  const sizes: ColumnSizingState =
    sized.key === sizesKey ? sized.sizes : kept(sizesKey)
  const resizeColumn = (id: string, width: number | null) => {
    const next = { ...sizes }
    if (width === null) delete next[id]
    else next[id] = width
    setSized({ key: sizesKey, sizes: next })
    keep(sizesKey, Object.keys(next).length > 0 ? next : null)
  }

  const all = useMemo(() => columnsFor(w), [w])
  const unknownIn = useUnknownCounts(
    shown,
    all.filter((c) => c.footer === "unknown").map((c) => c.id)
  )
  const columns = useMemo(
    () =>
      helper.columns([
        ...all.map((column) =>
          helper.accessor((s) => column.sortValue(s, ctx), {
            id: column.id,
            size: column.width,
            minSize: COLUMN_MIN,
            maxSize: COLUMN_MAX,
            sortUndefined: "last",
            sortFn: (a, b, id) => compare(a.getValue(id), b.getValue(id)),
          })
        ),
        // What the rows are grouped by; never drawn as a column.
        helper.accessor((s) => (groupKey ? groupIdOf(groupKey, s, ctx) : ""), {
          id: GROUP_COLUMN,
        }),
      ]),
    [all, ctx, groupKey]
  )
  const inNetwork = useMemo(
    () => everySection.flatMap((summary) => summary.sections),
    [everySection]
  )
  const held = useMemo(
    () =>
      new Set(all.filter((c) => heldBy(c, inNetwork, ctx)).map((c) => c.id)),
    [all, inNetwork, ctx]
  )
  // On Unplaced and on one pipeline the set already says the pipeline.
  const columnVisibility = useMemo(
    () =>
      Object.fromEntries(
        all.map((c) => [
          c.id,
          (chosen.kind === "all" || !c.onAllOnly) &&
            (toggled[c.id] ?? held.has(c.id)),
        ])
      ),
    [all, chosen, toggled, held]
  )
  const grouping = useMemo(() => (groupKey ? [GROUP_COLUMN] : []), [groupKey])
  const choices = useMemo(() => groupChoices(shown, ctx), [shown, ctx])
  const sorting = useMemo(
    () =>
      sort && all.some((c) => c.id === sort.fact)
        ? [{ id: sort.fact, desc: sort.desc }]
        : [],
    [sort, all]
  )
  const table = useTable({
    features,
    columns,
    data: shown,
    getRowId: (s) => s.id,
    state: { sorting, columnVisibility, grouping, columnSizing: sizes },
    onSortingChange: () => {},
    onGroupingChange: () => {},
    onColumnVisibilityChange: () => {},
    onColumnSizingChange: () => {},
  })
  // Each shown column at the width TanStack resolves: the kept one, or its own.
  // Narrower than the drawer, they spread to fill it (the row number does not).
  const [room, setRoom] = useState(0)
  const scroller = useRef<HTMLDivElement | null>(null)
  const roomOf = useMemo(() => {
    const observe = measure(setRoom)
    return (element: HTMLDivElement | null) => {
      scroller.current = element
      return observe(element)
    }
  }, [])
  const [bodyRows, setBodyRows] = useState(0)
  const visible = spreadWidths(
    all
      .filter((c) => columnVisibility[c.id] !== false)
      .map((c) => ({
        ...c,
        width: table.getColumn(c.id)?.getSize() ?? c.width,
      })),
    room - leadWidth()
  )
  const rows = table.getRowModel().rows
  const listed = useMemo(() => rows.map((row) => row.original), [rows])
  const groups = useMemo(
    () =>
      groupKey
        ? rows.map((g) => {
            const sections = g
              .getLeafRows()
              .filter((r) => !r.getIsGrouped())
              .map((r) => r.original)
            return {
              id: String(g.groupingValue),
              place: sections[0] ? groupKey.of(sections[0], ctx) : null,
              sections,
            }
          })
        : null,
    [rows, groupKey, ctx]
  )

  const chosenLabel =
    chosen.kind === "unplaced"
      ? "Unplaced"
      : chosen.kind === "pipeline"
        ? `${w.Line} is ${pipelineLabelOf(network, chosen.id) ?? chosen.id}`
        : null
  const clearAll = () => {
    choose(ALL_SECTIONS)
    useStudio.getState().clearFilters()
    setQuery("")
    setSearching(false)
  }
  const closeSearch = () => {
    setQuery("")
    setSearching(false)
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <TableBar
        shown={shown.length}
        total={total}
        chosen={chosenLabel}
        onRemoveChosen={() => choose(ALL_SECTIONS)}
        selected={selection.size}
        onEdit={editSelected}
        onClear={() => select([])}
      >
        <FilterButton />
        {(shown.length > 0 || groupKey) && (
          <GroupMenu
            choices={choices}
            chosen={groupKey ? group : null}
            onPick={setGroup}
            trigger={
              <Button
                variant="ghost"
                className={cn(groupKey && "text-primary")}
              >
                <Icon name="layers" />
                <span className="sr-only @lg/table-bar:not-sr-only">
                  {groupKey ? `Group: ${groupKey.label(w)}` : "Group"}
                </span>
              </Button>
            }
          />
        )}
        {searching ? (
          <SearchField
            value={query}
            onChange={setQuery}
            onClose={closeSearch}
          />
        ) : (
          <IconButton
            label="Search"
            className="size-6"
            onClick={() => setSearching(true)}
          >
            <Icon name="search" className="size-4" />
          </IconButton>
        )}
        <ColumnsMenu
          columns={all
            .filter((c) => chosen.kind === "all" || !c.onAllOnly)
            .map((c) => ({
              id: c.id,
              label: c.label(w),
              shown: columnVisibility[c.id] !== false,
              held: held.has(c.id),
            }))}
          onToggle={(id, on) => setToggled((was) => ({ ...was, [id]: on }))}
        />
        <CloseTable onClose={onClose} />
      </TableBar>
      <TableFrame
        columns={visible}
        roomRef={roomOf}
        rowCount={rows.length > 0 ? bodyRows + 2 : undefined}
        lead={
          shown.length === 0 ? undefined : (
            <div className="flex items-center justify-center">
              <Checkbox
                aria-label={`All ${plural(shown.length, "section")} in the table`}
                checked={ticked === shown.length}
                indeterminate={ticked > 0 && ticked < shown.length}
                onCheckedChange={() => toggleSelected(shown.map((s) => s.id))}
              />
            </div>
          )
        }
        head={
          <>
            {visible.map((c) => (
              <HeadCell
                key={c.id}
                label={c.label(w)}
                type={c.type}
                width={c.width}
                name={c.name}
                origin={originWords(c, w)}
                sorted={
                  sort?.fact === c.id ? (sort.desc ? "desc" : "asc") : false
                }
                onSort={(desc) => setSort({ fact: c.id, desc })}
                onHide={
                  c.name
                    ? undefined
                    : () => setToggled((was) => ({ ...was, [c.id]: false }))
                }
                onResize={(width) => resizeColumn(c.id, width)}
                onResetWidth={() => resizeColumn(c.id, null)}
              />
            ))}
          </>
        }
        footer={
          <>
            {rows.length > 0 && (
              <TableFooter
                rowIndex={bodyRows + 2}
                sums={visible.map((c): ColumnSum =>
                  c.footer === "unknown"
                    ? {
                        id: c.id,
                        fact: c.label(w),
                        none: c.none?.(w),
                        unknown: unknownIn.get(c.id) ?? 0,
                        onShowUnknown: () => showUnknown(c.id),
                      }
                    : { id: c.id, text: footerOf(c, shown, ctx) }
                )}
              />
            )}
          </>
        }
      >
        {rows.length === 0 ? (
          <NothingMatches
            columns={spanOf(visible.length)}
            leftOut={total - shown.length}
            filters={filterCount}
            onClear={clearAll}
          />
        ) : (
          <TableBody
            key={groupKey ? "grouped" : "flat"}
            sections={listed}
            groups={groups}
            none={all.find((c) => c.id === groupKey?.key)?.none?.(w)}
            columns={visible}
            scroller={scroller}
            onRowCount={setBodyRows}
          />
        )}
      </TableFrame>
    </div>
  )
}

const pipelineLabelOf = (
  network: {
    pipelines: readonly { id: string; name: string | null; code: string }[]
  },
  id: string
) => {
  const line = network.pipelines.find((p) => p.id === id)
  return line ? (line.name ?? line.code) : null
}

/** Nothing passes (Figma Table / nothing matches, `13:1506`). */
function NothingMatches({
  columns,
  leftOut,
  filters,
  onClear,
}: {
  columns: number
  leftOut: number
  filters: number
  onClear: () => void
}) {
  return (
    <tr>
      <td colSpan={columns} className="p-0">
        <div className="flex flex-col items-center gap-2 py-8 text-center">
          <p className="type-body-strong text-strong-foreground">
            No section passes these filters
          </p>
          <p className="type-label text-muted-foreground">
            {plural(leftOut, "section")} {leftOut === 1 ? "is" : "are"} left out
            by {plural(filters, "filter")}. The selection is unchanged.
          </p>
          {filters > 0 && (
            <Button variant="outline" onClick={onClear}>
              Clear filters
            </Button>
          )}
        </div>
      </td>
    </tr>
  )
}

/** A filter row that keeps the sections Unknown on one fact. */
const unknownRow = (fact: string): FilterRow => ({
  fact,
  comparison: "unknown",
  values: [],
  low: null,
  high: null,
  inAnyGroup: false,
  from: "person",
})

/**
 * How many of `sections` are Unknown on a fact, by the filter row's own
 * test: the footer's figure is what a click on it leaves in the table.
 */
function useUnknownCounts(
  sections: readonly ListedSection[],
  facts: readonly string[]
): ReadonlyMap<string, number> {
  const { owners, editionYears, statesOf, rule, words } = useCriteria()
  const key = facts.join(" ")
  return useMemo(
    () =>
      new Map(
        key.split(" ").map((fact) => {
          const only: SectionCriteria = {
            ...NO_CRITERIA,
            owners,
            editionYears,
            statesOf,
            rule,
            words,
            rows: [unknownRow(fact)],
          }
          return [fact, sections.filter((s) => sectionMatches(s, only)).length]
        })
      ),
    [sections, key, owners, editionYears, statesOf, rule, words]
  )
}

/** Adds "<fact> is Unknown" to the filter, once. */
function showUnknown(fact: string) {
  const { rows, setRows } = useStudio.getState()
  if (rows.some((r) => r.fact === fact && r.comparison === "unknown")) return
  setRows([...rows, unknownRow(fact)])
}

/**
 * A ref that reports the element's inner width as it changes, so the
 * columns can spread to it. Nothing is measured where nothing lays out.
 */
function measure(set: (width: number) => void) {
  return (element: HTMLDivElement | null) => {
    if (!element || typeof ResizeObserver === "undefined") return
    const observer = new ResizeObserver(() => set(element.clientWidth))
    observer.observe(element)
    return () => observer.disconnect()
  }
}
