import { Fragment, useMemo, useState } from "react"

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
  type Row,
} from "@tanstack/react-table"

import { Icon } from "@/components/icons/icon"
import { IconButton } from "@/components/icon-button"
import { Button } from "@/components/ui/button"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import {
  formatCount,
  lengthKm,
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
import { columnsFor, footerOf, type TableColumn } from "./columns"
import { ColumnsMenu } from "./columns-menu"
import { FilterBuilder } from "./filter-builder"
import { byGroupOrder, groupChoices, groupIdOf, groupKeyOf } from "./group-keys"
import { GroupMenu } from "./group-menu"
import { GroupRow } from "./group-row"
import { COLUMN_MAX, COLUMN_MIN, HeadCell } from "./head-cell"
import { keep, keptSizes } from "./kept"
import { Filler } from "./cell"
import { SectionRow } from "./section-row"
import { ShowMore } from "./show-more"
import { SearchField } from "./search-field"
import { TableBar } from "./table-bar"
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
  const { network } = useStudioData()
  const { shown, total } = useShownSections()
  const filterCount = useFilterCount()
  const chosen = useStudio((s) => s.chosen)
  const choose = useStudio((s) => s.choose)
  const filtersOpen = useStudio((s) => s.filtersOpen)
  const setFiltersOpen = useStudio((s) => s.setFiltersOpen)
  const sort = useStudio((s) => s.sort)
  const setSort = useStudio((s) => s.setSort)
  const query = useStudio((s) => s.query)
  const setQuery = useStudio((s) => s.setQuery)
  const selection = useStudio((s) => s.selection)
  const group = useStudio((s) => s.group)
  const setGroup = useStudio((s) => s.setGroup)
  const groupKey = groupKeyOf(group, w)
  const [searching, setSearching] = useState(query.trim() !== "")
  const [hidden, setHidden] = useState<ColumnVisibilityState>({})
  const sizesKey = `studio.table-columns.${networkKey(network)}`
  const [sized, setSized] = useState(() => ({
    key: sizesKey,
    sizes: keptSizes(sizesKey),
  }))
  // Another network keeps its own widths.
  const sizes: ColumnSizingState =
    sized.key === sizesKey ? sized.sizes : keptSizes(sizesKey)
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
  // On Unplaced and on one pipeline the set already says the pipeline.
  const columnVisibility = useMemo(
    () =>
      chosen.kind === "all"
        ? hidden
        : {
            ...hidden,
            ...Object.fromEntries(
              all.filter((c) => c.onAllOnly).map((c) => [c.id, false])
            ),
          },
    [all, chosen, hidden]
  )
  const grouping = useMemo(() => (groupKey ? [GROUP_COLUMN] : []), [groupKey])
  const choices = useMemo(() => groupChoices(shown, ctx), [shown, ctx])
  const sorting = useMemo(
    () => (sort ? [{ id: sort.fact, desc: sort.desc }] : []),
    [sort]
  )
  const table = useTable({
    features,
    columns,
    data: shown,
    getRowId: (s) => s.id,
    state: { sorting, columnVisibility, grouping, columnSizing: sizes },
    onSortingChange: () => {},
    onGroupingChange: () => {},
    onColumnVisibilityChange: setHidden,
    onColumnSizingChange: () => {},
  })
  // Each shown column at the width TanStack resolves: the kept one, or its own.
  // Narrower than the drawer, they spread to fill it (the row number does not).
  const [room, setRoom] = useState(0)
  const roomOf = useMemo(() => measure(setRoom), [])
  const visible = spreadWidths(
    all
      .filter((c) => columnVisibility[c.id] !== false)
      .map((c) => ({
        ...c,
        width: table.getColumn(c.id)?.getSize() ?? c.width,
      })),
    room - 32
  )
  const rows = table.getRowModel().rows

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
      >
        {/* Open from here, from the map bar's Filter or from the Agent. */}
        <Popover open={filtersOpen} onOpenChange={setFiltersOpen}>
          <PopoverTrigger
            render={
              <Button
                variant="ghost"
                className={cn(filterCount > 0 && "text-primary")}
              >
                <Icon name="filter" />
                {filterCount > 0 ? `Filter · ${filterCount}` : "Filter"}
              </Button>
            }
          />
          <PopoverContent
            aria-label="Filter"
            align="end"
            className="w-151 gap-2 rounded-xl px-3 py-2.5 shadow-float"
          >
            <FilterBuilder />
          </PopoverContent>
        </Popover>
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
                {groupKey ? `Group: ${groupKey.label(w)}` : "Group"}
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
            }))}
          onToggle={(id, on) => setHidden((was) => ({ ...was, [id]: on }))}
        />
        <IconButton
          label="Close the table"
          onClick={onClose}
          className="size-6"
        >
          <Icon name="close" className="size-4" />
        </IconButton>
      </TableBar>
      <div ref={roomOf} className="min-h-0 flex-1 overflow-auto">
        <table
          // At least the drawer's height, so the footer sits on its foot
          // with few rows; the filler row below the last takes the rest.
          className="h-full table-fixed border-separate border-spacing-0"
          // Each column keeps at least its width; spread, they reach the edge.
          // Wider than the drawer, it scrolls. The filler column after the
          // last takes any pixel left (before the drawer is measured).
          style={{
            width: `max(100%, ${32 + visible.reduce((sum, c) => sum + c.width, 0)}px)`,
          }}
        >
          <colgroup>
            <col style={{ width: 32 }} />
            {visible.map((c) => (
              <col key={c.id} style={{ width: c.width }} />
            ))}
            <col />
          </colgroup>
          <thead className="sticky top-0 z-10">
            <tr>
              <th
                scope="col"
                className="h-table-head w-8 border-r border-b border-border-subtle bg-band p-0"
              >
                <span className="sr-only">Row</span>
              </th>
              {visible.map((c) => (
                <HeadCell
                  key={c.id}
                  label={c.label(w)}
                  type={c.type}
                  width={c.width}
                  name={c.name}
                  sorted={
                    sort?.fact === c.id ? (sort.desc ? "desc" : "asc") : false
                  }
                  onSort={(desc) => setSort({ fact: c.id, desc })}
                  onHide={
                    c.name
                      ? undefined
                      : () => setHidden((was) => ({ ...was, [c.id]: false }))
                  }
                  onResize={(width) => resizeColumn(c.id, width)}
                  onResetWidth={() => resizeColumn(c.id, null)}
                />
              ))}
              <Filler head />
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <NothingMatches
                columns={visible.length + 2}
                leftOut={total - shown.length}
                filters={filterCount}
                onClear={clearAll}
              />
            ) : groupKey ? (
              <GroupedRows
                groups={rows}
                groupKey={groupKey}
                columns={visible}
              />
            ) : (
              rows.map((row, i) => (
                <SectionRow
                  key={row.id}
                  section={row.original}
                  index={i + 1}
                  columns={visible}
                  selected={selection.has(row.id)}
                />
              ))
            )}
            {rows.length > 0 && (
              <tr aria-hidden="true">
                <td colSpan={visible.length + 2} className="h-auto p-0" />
              </tr>
            )}
          </tbody>
          {rows.length > 0 && (
            <TableFooter
              sums={visible.map((c): ColumnSum =>
                c.footer === "unknown"
                  ? {
                      id: c.id,
                      fact: c.label(w),
                      unknown: unknownIn.get(c.id) ?? 0,
                      onShowUnknown: () => showUnknown(c.id),
                    }
                  : { id: c.id, text: footerOf(c, shown, ctx) }
              )}
            />
          )}
        </table>
      </div>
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

/** A group shows this many sections until Show more. */
const FIRST_ROWS = 3

/**
 * The rows grouped (Figma Table / grouped, `13:1478`): each group's head,
 * then its first three sections in the sort's order and Show n more.
 * Groups in their own order, Unknown last.
 */
function GroupedRows({
  groups,
  groupKey,
  columns,
}: {
  groups: readonly Row<typeof features, ListedSection>[]
  groupKey: NonNullable<ReturnType<typeof groupKeyOf>>
  columns: readonly TableColumn[]
}) {
  const ctx = useColumnContext()
  const selection = useStudio((s) => s.selection)
  const toggleSelected = useStudio((s) => s.toggleSelected)
  const [folded, setFolded] = useState<ReadonlySet<string>>(new Set())
  const [opened, setOpened] = useState<ReadonlySet<string>>(new Set())
  const flip = (set: ReadonlySet<string>, id: string) => {
    const next = new Set(set)
    if (!next.delete(id)) next.add(id)
    return next
  }
  const placed = groups.map((g) => {
    const leaves = g.getLeafRows().filter((r) => !r.getIsGrouped())
    const first = leaves[0]?.original
    return { g, leaves, place: first ? groupKey.of(first, ctx) : null }
  })
  placed.sort((a, b) => byGroupOrder(a.place, b.place))
  let index = 0
  return placed.map(({ g, leaves, place }) => {
    const id = String(g.groupingValue)
    const open = !folded.has(id)
    const ids = leaves.map((r) => r.id)
    const picked = ids.filter((i) => selection.has(i)).length
    const km = Math.round(
      leaves.reduce((sum, r) => sum + lengthKm(r.original), 0)
    )
    const label = place?.label ?? "Unknown"
    const shownRows = opened.has(id) ? leaves : leaves.slice(0, FIRST_ROWS)
    return (
      <Fragment key={id}>
        <GroupRow
          columns={columns.length + 2}
          label={label}
          meta={`${plural(leaves.length, "section")} · ${formatCount(km)} km`}
          open={open}
          selected={
            picked === 0 ? "none" : picked === ids.length ? "all" : "some"
          }
          onToggleOpen={() => setFolded((was) => flip(was, id))}
          onToggleSelected={() => toggleSelected(ids)}
        />
        {open &&
          shownRows.map((row) => (
            <SectionRow
              key={row.id}
              section={row.original}
              index={(index += 1)}
              columns={columns}
              selected={selection.has(row.id)}
            />
          ))}
        {open && leaves.length > shownRows.length && (
          <ShowMore
            columns={columns.length + 2}
            more={leaves.length - shownRows.length}
            onShow={() => setOpened((was) => flip(was, id))}
          />
        )}
      </Fragment>
    )
  })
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
