import { useMemo, useState } from "react"
import {
  columnVisibilityFeature,
  createColumnHelper,
  createSortedRowModel,
  rowSortingFeature,
  tableFeatures,
  useTable,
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
import { geometryBounds, plural, type ListedSection } from "@/data/derive"
import { cn } from "@/lib/utils"

import { useRegions } from "../left-panel-context"
import { useStudioData } from "../studio-data"
import { ALL_SECTIONS, useStudio } from "../studio-store"
import { useWords } from "../words-context"
import { Cell } from "./cell"
import { columnsFor, footerOf, type TableColumn } from "./columns"
import { ColumnsMenu } from "./columns-menu"
import { FilterBuilder } from "./filter-builder"
import { HeadCell } from "./head-cell"
import { SearchField } from "./search-field"
import { TableBar } from "./table-bar"
import { TableFooter } from "./table-footer"
import {
  useColumnContext,
  useFilterCount,
  useShownSections,
} from "./use-shown-sections"

/*
 * The table under the map (Figma Table, `6:686`): the one list of
 * sections. It lists what the left list chose, narrowed by the filter rows
 * and the search: the same sections the map draws. TanStack Table sorts and
 * hides columns (KTD13); which sections show is Studio's, not TanStack's.
 */

const features = tableFeatures({
  rowSortingFeature,
  columnVisibilityFeature,
  sortedRowModel: createSortedRowModel(),
})
const helper = createColumnHelper<typeof features, ListedSection>()

/** Numbers by size, words as a person reads them (S-2 before S-10). */
function compare(a: unknown, b: unknown): number {
  if (typeof a === "number" && typeof b === "number") return a - b
  return String(a).localeCompare(String(b), undefined, { numeric: true })
}

export function SectionTable({ onClose }: { onClose: () => void }) {
  const w = useWords()
  const ctx = useColumnContext()
  const { sectionById, network } = useStudioData()
  const { shown, total } = useShownSections()
  const filterCount = useFilterCount()
  const chosen = useStudio((s) => s.chosen)
  const choose = useStudio((s) => s.choose)
  const sort = useStudio((s) => s.sort)
  const setSort = useStudio((s) => s.setSort)
  const query = useStudio((s) => s.query)
  const setQuery = useStudio((s) => s.setQuery)
  const selection = useStudio((s) => s.selection)
  const [searching, setSearching] = useState(query.trim() !== "")
  const [hidden, setHidden] = useState<ColumnVisibilityState>({})

  const all = useMemo(() => columnsFor(w), [w])
  const columns = useMemo(
    () =>
      helper.columns(
        all.map((column) =>
          helper.accessor((s) => column.sortValue(s, ctx), {
            id: column.id,
            sortUndefined: "last",
            sortFn: (a, b, id) => compare(a.getValue(id), b.getValue(id)),
          })
        )
      ),
    [all, ctx]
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
  const sorting = useMemo(
    () => (sort ? [{ id: sort.fact, desc: sort.desc }] : []),
    [sort]
  )
  const table = useTable({
    features,
    columns,
    data: shown,
    getRowId: (s) => s.id,
    state: { sorting, columnVisibility },
    onSortingChange: () => {},
    onColumnVisibilityChange: setHidden,
  })
  const visible = all.filter((c) => columnVisibility[c.id] !== false)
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
        <Popover>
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
      <div className="min-h-0 flex-1 overflow-auto">
        <table
          className="table-fixed border-separate border-spacing-0"
          // As wide as its columns: each keeps Figma's width and the drawer scrolls.
          style={{ width: 32 + visible.reduce((sum, c) => sum + c.width, 0) }}
        >
          <colgroup>
            <col style={{ width: 32 }} />
            {visible.map((c) => (
              <col key={c.id} style={{ width: c.width }} />
            ))}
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
                />
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <NothingMatches
                columns={visible.length + 1}
                leftOut={total - shown.length}
                filters={filterCount}
                onClear={clearAll}
              />
            ) : (
              rows.map((row, i) => (
                <SectionRow
                  key={row.id}
                  row={row}
                  index={i + 1}
                  columns={visible}
                  selected={selection.has(row.id)}
                  section={sectionById.get(row.id)}
                />
              ))
            )}
          </tbody>
          {rows.length > 0 && (
            <TableFooter
              sums={visible.map((c) => ({
                id: c.id,
                text: footerOf(c, shown, ctx),
              }))}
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

/** One section's row (Figma TableRow, `6:379`). */
function SectionRow({
  row,
  index,
  columns,
  selected,
  section,
}: {
  row: Row<typeof features, ListedSection>
  index: number
  columns: readonly TableColumn[]
  selected: boolean
  section: ListedSection | undefined
}) {
  const w = useWords()
  const ctx = useColumnContext()
  const goTo = useGoToSection()
  const s = row.original
  return (
    <tr
      aria-selected={selected}
      className={cn(selected ? "bg-primary-subtle" : "hover:bg-hover")}
    >
      <Cell kind="index" value={String(index)} />
      {columns.map((c) =>
        c.name ? (
          <Cell
            key={c.id}
            kind="name"
            value={c.text(s, ctx)}
            label={`Go to ${c.text(s, ctx) ?? s.code} on the map`}
            onClick={section ? () => goTo(section) : undefined}
          />
        ) : (
          <Cell
            key={c.id}
            value={c.text(s, ctx)}
            proposals={c.proposals?.(s, w) ?? 0}
          />
        )
      )}
    </tr>
  )
}

/**
 * A section's name, clicked: that one section is selected, Details shows
 * it, the right panel opens and the map goes to it.
 */
function useGoToSection() {
  const { show } = useRegions()
  return (section: ListedSection) => {
    const s = useStudio.getState()
    s.selectSection(section.id)
    s.setClicked({ kind: "section", id: section.id })
    s.requestFit(geometryBounds(section.geometry))
    show("right")
  }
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
