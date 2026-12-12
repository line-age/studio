import { Fragment, useEffect, useMemo, useRef, useState } from "react"

import { ListCell } from "@/components/list-cell"
import { ListGroupHeader } from "@/components/list-group-header"
import { ListHeader } from "@/components/list-header"
import { PipelineRow } from "@/components/pipeline-row"
import { StatusBadge } from "@/components/status-badge"
import { StatusLabel } from "@/components/status-label"
import { StatusShareBar } from "@/components/status-share-bar"
import { Badge } from "@/components/ui/badge"
import {
  formatCount,
  geometryBounds,
  scopeWords,
  summaryProgress,
  type PipelineSummary,
  type SearchHit,
} from "@/data/derive"
import { disclosureKey, isActivate, moveRovingFocus } from "@/lib/roving"
import { cn } from "@/lib/utils"

import { AddToAgentMenu, useSelectionAttachments } from "../add-to-agent"
import { usePanelWidth } from "../panel-width-context"
import { usePipelineRowChanges, useSectionChanges } from "../pipeline-actions"
import { requiredFor } from "@/data/status"
import { useSelectionGroups, useStudioData } from "../studio-data"
import { useLeftPanel } from "../left-panel-context"
import { listFollowsMap, useStudio } from "../studio-store"
import { EmptyList, FoundSections } from "./list-parts"
import { PipelineClaims } from "./pipeline-claims"
import { listColumns } from "./list-columns"
import { TABLE_SHOWN } from "./table-shown"
import { useWords } from "../words-context"

/** Opening a search hit selects it, moves the map to it and ends the search. */
export function useOpenHit() {
  const { sectionById } = useStudioData()
  const select = useStudio((s) => s.select)
  const selectSection = useStudio((s) => s.selectSection)
  const requestFit = useStudio((s) => s.requestFit)
  const setQuery = useStudio((s) => s.setQuery)
  /** With a section id the hit opens on that section, else on the pipeline. */
  return (hit: SearchHit, sectionId?: string) => {
    const only = hit.sections.length === 1 ? hit.sections[0].sectionId : null
    const target = sectionId ?? only
    const section = target ? sectionById.get(target) : undefined
    if (section) {
      // A search hit can be anywhere: the list follows the map to it.
      selectSection(section.id)
      requestFit(geometryBounds(section.geometry), true)
    } else {
      select(hit.summary.sections.map((s) => s.id))
      requestFit(hit.summary.bounds, true)
    }
    setQuery("")
  }
}

interface ListSearch {
  hits: SearchHit[]
  /** How many more pipelines match beyond the filters. */
  outside: number
  activeIndex: number
  query: string
  open: (hit: SearchHit, sectionId?: string) => void
}

/**
 * The list, as the switch has it. The pipelines, then the proposed ones,
 * then the sections in no pipeline under the edition that first shows each.
 * On Pipelines only the first two; on Unplaced only the last. A search narrows the
 * same list to its hits and lists the sections it found under each one.
 */
export function PipelineList({
  visible,
  total,
  search,
}: {
  visible: PipelineSummary[]
  total: number
  search: ListSearch | null
}) {
  const w = useWords()
  const { scope, network } = useStudioData()
  const hasSections = network.sections.length > 0
  const followsMap = useStudio(listFollowsMap)
  const rule = useMemo(() => requiredFor(w), [w])
  const groups = useSelectionGroups()
  const select = useStudio((s) => s.select)
  const selectPipeline = useStudio((s) => s.selectPipeline)
  const addToSelection = useStudio((s) => s.addToSelection)
  const toggleSelected = useStudio((s) => s.toggleSelected)
  // Ticks and ranges build a selection here: the list stays in front.
  const { keep } = useLeftPanel()
  const requestFit = useStudio((s) => s.requestFit)
  const selection = useStudio((s) => s.selection)
  const [descending, setDescending] = useState(false)
  // Pipelines open to their own claims, as a section does on the right.
  const openPipelines = useStudio((s) => s.openPipelineIds)
  const togglePipeline = useStudio((s) => s.togglePipelineOpen)
  const attachments = useSelectionAttachments()
  const sectionChanges = useSectionChanges()
  const pipelineRowChanges = usePipelineRowChanges()
  const listRef = useRef<HTMLDivElement>(null)
  /** The row last clicked or ticked: where a Shift-click run starts. */
  const anchor = useRef<string | null>(null)

  const only = groups.length === 1 ? groups[0] : null
  const onlyId = only?.summary.id ?? null
  const idsOf = (summary: PipelineSummary) => summary.sections.map((s) => s.id)

  // A selection made on the map can be off screen in the list: bring it in.
  useEffect(() => {
    if (!onlyId) return
    listRef.current
      ?.querySelector(`[data-pipeline="${CSS.escape(onlyId)}"]`) // words: a selector
      ?.scrollIntoView({ block: "nearest" })
  }, [onlyId])

  const all = search
    ? search.hits.map((hit) => ({ summary: hit.summary, hit }))
    : visible.map((summary) => ({ summary, hit: null }))
  // Pipelines, proposed pipelines, then what is in none; or the editions.
  // Whichever way each runs.
  const inPipelines = all.filter((row) => row.summary.kind === "pipeline")
  const proposed = all.filter((row) => row.summary.kind === "proposed")
  const loose = all.filter((row) => row.summary.unassigned)
  if (descending) {
    inPipelines.reverse()
    proposed.reverse()
    loose.reverse()
  }
  const rows = [...inPipelines, ...proposed, ...loose]
  // How much of each row is selected: all of what it shows, or some. Counted
  // from the row itself: a group's row is cut to the filters and the view.
  const checkedOf = new Map<string, "checked" | "indeterminate">()
  if (selection.size > 0) {
    for (const { summary } of rows) {
      const n = summary.sections.filter((s) => selection.has(s.id)).length
      if (n > 0) {
        checkedOf.set(
          summary.id,
          n === summary.sections.length ? "checked" : "indeterminate"
        )
      }
    }
  }
  const activeHit = search?.hits[search.activeIndex]
  const tabStop =
    rows.find((row) => checkedOf.has(row.summary.id))?.summary.id ??
    rows[0]?.summary.id

  // A click selects just this row's sections; on the only selected one it
  // takes the selection off again. With Shift it adds the run from the last.
  const pick = (summary: PipelineSummary, shift = false) => {
    const from = rows.findIndex((row) => row.summary.id === anchor.current)
    const to = rows.findIndex((row) => row.summary.id === summary.id)
    if (shift && from !== -1 && to !== -1) {
      const run = rows.slice(Math.min(from, to), Math.max(from, to) + 1)
      keep()
      addToSelection(run.flatMap((row) => idsOf(row.summary)))
      return
    }
    anchor.current = summary.id
    // The row is all of the selection already: the click takes it off.
    if (
      checkedOf.get(summary.id) === "checked" &&
      selection.size === summary.sections.length
    ) {
      select([])
      return
    }
    if (summary.pipeline) selectPipeline(summary.id, idsOf(summary))
    else select(idsOf(summary))
    requestFit(summary.bounds)
  }
  // The box, Space and Ctrl or Cmd with a click add the row to the selection
  // or take it off, and leave the map where it is.
  const toggleRow = (summary: PipelineSummary) => {
    anchor.current = summary.id
    keep()
    toggleSelected(idsOf(summary))
  }
  const allShown =
    rows.length > 0 &&
    rows.every((row) => checkedOf.get(row.summary.id) === "checked")
  const column = scopeWords(w)[scope].column
  // Only a pipeline has a code and a progress; an edition has neither, and
  // leaves those columns empty where pipelines are listed with it.
  const hasCodes = scope !== "unplaced"
  // "Done" is about pipelines; a group in no pipeline shows its size there.
  const panelWidth = usePanelWidth()
  const columns = listColumns(TABLE_SHOWN ? (panelWidth?.width ?? 0) : 0, rule)
  // In the table the progress is a column of its own and lines up under its
  // head; in the plain list it is as wide as its words, to leave names room.
  const progressCell = (text: string) =>
    columns.detail ? <ListCell column="progress">{text}</ListCell> : text

  const renderRow = ({ summary, hit }: (typeof rows)[number]) => {
    const open = (shift = false) =>
      hit && search ? search.open(hit) : pick(summary, shift)
    const checked = checkedOf.get(summary.id) ?? "unchecked"
    const found = hit?.sections ?? []
    const own = summary.pipeline ?? null
    const opened = own !== null && openPipelines.has(summary.id)
    // A pipeline no source names says so, and shows its code beside it, as
    // the right panel's heading does: two such rows never look the same.
    const name =
      summary.pipeline && summary.pipeline.name === null ? (
        <span className="flex min-w-0 items-baseline gap-1.5">
          <StatusLabel status="unknown">Unknown name</StatusLabel>
          <span className="truncate type-ui-mono-xs text-muted-foreground">
            {summary.code}
          </span>
        </span>
      ) : (
        summary.label
      )
    return (
      <Fragment key={summary.id}>
        {/* A pipeline row edits that pipeline (never makes one again); a
            group in none, as a row of the selection, offers the selection's
            changes. A proposed pipeline is decided in the Agent's inbox. */}
        <AddToAgentMenu
          changes={
            summary.kind === "pipeline"
              ? pipelineRowChanges(summary.id)
              : summary.kind === "first-seen" && checked !== "unchecked"
                ? sectionChanges([...selection])
                : []
          }
          items={
            checked !== "unchecked"
              ? attachments
              : [
                  {
                    pipelineId: summary.id,
                    // A group goes as its sections; see add-to-agent.
                    sectionIds: summary.unassigned ? idsOf(summary) : "all",
                  },
                ]
          }
        >
          <PipelineRow
            id={hit ? `search-hit-${summary.id}` : undefined}
            role="treeitem"
            aria-level={1}
            aria-selected={checked !== "unchecked"}
            // Only a pipeline opens: to its own claims. An edition has none.
            aria-expanded={own ? opened : undefined}
            data-roving
            data-pipeline={summary.id}
            tabIndex={summary.id === tabStop ? 0 : -1}
            selected={checked !== "unchecked"}
            checked={checked}
            checkLabel={`Select ${summary.name}`}
            more={`More for ${summary.name}`}
            expanded={own ? opened : undefined}
            onToggle={own ? () => togglePipeline(summary.id) : undefined}
            toggleLabel={`Claims about ${summary.name}`}
            onCheck={() => toggleRow(summary)}
            className={cn(hit && hit === activeHit && "bg-muted")}
            name={name}
            cells={
              <>
                {columns.detail && (
                  <>
                    {hasCodes && (
                      <ListCell column="code" className="type-ui-mono-xs">
                        {summary.unassigned ? "" : summary.code}
                      </ListCell>
                    )}
                    <ListCell column="sections">
                      {formatCount(summary.sections.length)}
                    </ListCell>
                  </>
                )}
                {columns.attributes.map((attribute) => {
                  const unknown = summary.unknownByAttribute[attribute] ?? 0
                  return (
                    <ListCell key={attribute} column="attribute">
                      {unknown > 0 ? (
                        <StatusLabel status="unknown">
                          {formatCount(unknown)} Unknown
                        </StatusLabel>
                      ) : (
                        <StatusLabel status="cited">Cited</StatusLabel>
                      )}
                    </ListCell>
                  )
                })}
              </>
            }
            progress={
              columns.detail ? (
                summary.unassigned ? (
                  // Grouped by edition no row has a progress: no column.
                  hasCodes && progressCell("")
                ) : (
                  progressCell(summaryProgress(summary))
                )
              ) : (
                // A pipeline says how far its work has come ("4/6 done", in
                // words); a group in none or a proposed one, a bare number.
                <span
                  title={summaryProgress(summary, "long")}
                  className={
                    summary.unassigned || summary.kind === "proposed"
                      ? "type-ui-mono-xs"
                      : undefined
                  }
                >
                  {summaryProgress(summary)}
                </span>
              )
            }
            // The table splits its sections by status under one head; the
            // plain list has no status, only a proposed pipeline's badge.
            statusWide={columns.bar}
            status={
              columns.detail ? (
                <>
                  {columns.bar && (
                    <StatusShareBar
                      counts={summary.statusCounts}
                      className="min-w-0 flex-1"
                    />
                  )}
                  {summary.kind === "proposed" ? (
                    <Badge variant="ai">Proposed</Badge>
                  ) : (
                    <StatusBadge status={summary.status} />
                  )}
                </>
              ) : summary.kind === "proposed" ? (
                <Badge variant="ai">Proposed</Badge>
              ) : null
            }
            onClick={(event) =>
              (event.ctrlKey || event.metaKey) && !hit
                ? toggleRow(summary)
                : open(event.shiftKey)
            }
            onKeyDown={(event) => {
              if (event.target !== event.currentTarget) return
              // Space ticks the box; Enter selects just this row.
              if (event.key === " ") {
                event.preventDefault()
                toggleRow(summary)
              } else if (
                own &&
                disclosureKey(event, opened, () => togglePipeline(summary.id))
              ) {
                return
              } else if (isActivate(event)) {
                event.preventDefault()
                open()
              }
            }}
          />
        </AddToAgentMenu>
        {opened && (
          <div role="group" aria-label={`Claims about ${summary.name}`}>
            <PipelineClaims pipeline={own} className="pl-13.5" />
          </div>
        )}
        {hit && search && (
          <FoundSections
            pipelineId={summary.id}
            found={found}
            open={(sectionId) => search.open(hit, sectionId)}
          />
        )}
      </Fragment>
    )
  }

  return (
    <>
      <ListHeader
        label={column}
        sorted={descending ? "descending" : "ascending"}
        sortLabel={
          descending
            ? `${column}, reversed. Put the list back in order`
            : `${column}, in list order. Reverse the list`
        }
        onSort={() => setDescending((d) => !d)}
        trailing={
          <span className="flex items-center gap-1.5">
            {columns.detail && (
              <>
                {hasCodes && <ListCell column="code">Code</ListCell>}
                <ListCell column="sections">Sections</ListCell>
              </>
            )}
            {columns.attributes.map((attribute) => (
              <ListCell key={attribute} column="attribute">
                {attribute}
              </ListCell>
            ))}
            {columns.detail && hasCodes && <ListCell column="progress" />}
            {columns.detail ? (
              <span className={columns.bar ? "w-52 pl-3" : "w-21 text-right"}>
                Status
              </span>
            ) : (
              <span className="text-right">Sections</span>
            )}
          </span>
        }
        // Speaks for the rows shown only. A section the switch hides stays
        // selected whatever this box does.
        selection={
          checkedOf.size === 0
            ? "unchecked"
            : allShown
              ? "checked"
              : "indeterminate"
        }
        selectionLabel="Select everything shown"
        onSelectionChange={() => {
          const shown = rows.flatMap((row) => idsOf(row.summary))
          keep()
          if (checkedOf.size === 0) addToSelection(shown)
          else {
            const off = new Set(shown)
            select([...selection].filter((id) => !off.has(id)))
          }
        }}
      />
      <div
        ref={listRef}
        id="pipeline-search-results"
        role="tree"
        aria-multiselectable="true"
        aria-label={search ? "Search results" : scopeWords(w)[scope].title}
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain"
        onKeyDown={moveRovingFocus}
      >
        {scope !== "unplaced" && inPipelines.length > 0 && (
          <ListGroupHeader count={formatCount(inPipelines.length)}>
            {w.Lines}
          </ListGroupHeader>
        )}
        {inPipelines.map(renderRow)}
        {proposed.length > 0 && (
          <ListGroupHeader count={formatCount(proposed.length)}>
            Proposed {w.lines}
          </ListGroupHeader>
        )}
        {proposed.map(renderRow)}
        {scope === "all" && loose.length > 0 && (
          // Counts sections, as the rows under it do, not the rows.
          <ListGroupHeader
            count={formatCount(
              loose.reduce((n, row) => n + row.summary.sections.length, 0)
            )}
          >
            Not in a {w.line}
          </ListGroupHeader>
        )}
        {loose.map(renderRow)}
        {rows.length === 0 && (
          <EmptyList
            search={search}
            total={total}
            hasSections={hasSections}
            scope={scope}
            followsMap={followsMap}
          />
        )}
      </div>
    </>
  )
}
