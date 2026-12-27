import {
  Fragment,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react"

import { emptyWords } from "@/components/empty-words"
import { Icon, type IconName } from "@/components/icons/icon"
import { IconButton } from "@/components/icon-button"
import { ListGroup } from "@/components/list-group"
import { PipelineRow } from "@/components/pipeline-row"
import { SearchBox } from "@/components/search-box"
import { SetRow } from "@/components/set-row"
import { StatusWord } from "@/components/status-word"
import { Unfold } from "@/components/unfold"
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from "@/components/ui/context-menu"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { isPlaced, type PipelineSummary } from "@/data/derive"

import { usePipelineStyles } from "../map/pipeline-style"
import { usePipelineChatColours } from "../use-chat-colouring"
import { openFromKeyboard, useAskAgent } from "../add-to-agent"
import { useRegions } from "../left-panel-context"
import { useStudioData } from "../studio-data"
import { ALL_SECTIONS, useStudio, type Chosen } from "../studio-store"
import { useWords } from "../words-context"

/** An item of a row's menu, with its icon; `ruled` draws a rule above it. */
interface RowMenuItem {
  label: string
  icon: IconName
  run: () => void
  ruled?: boolean
}

/*
 * The left list (Figma NetworkList, `4:235`): it chooses a set and nothing
 * else. All sections and Unplaced with their counts, then a folding heading
 * and one row per pipeline. A click sets what the map and the table show and
 * never changes the selection. A row's actions (Zoom to, Hide on map, and a
 * menu of Zoom to, History, Ask the Agent) show on pointing and on focus.
 */

const same = (a: Chosen, b: Chosen) =>
  a.kind === b.kind &&
  (a.kind !== "pipeline" || (b.kind === "pipeline" && a.id === b.id))

/** Moves focus among the rows with the arrow keys, Home and End. */
function onRowKeys(event: KeyboardEvent<HTMLElement>) {
  const keys = ["ArrowDown", "ArrowUp", "Home", "End"]
  if (!keys.includes(event.key)) return
  const rows = [
    ...(event.currentTarget.querySelectorAll<HTMLElement>("[data-roving]") ??
      []),
  ]
  const at = rows.findIndex((row) => row === document.activeElement)
  if (at === -1) return
  event.preventDefault()
  const next =
    event.key === "Home"
      ? 0
      : event.key === "End"
        ? rows.length - 1
        : Math.max(
            0,
            Math.min(rows.length - 1, at + (event.key === "ArrowDown" ? 1 : -1))
          )
  rows[next].focus()
}

export function NetworkList() {
  const w = useWords()
  const { network, pipelines } = useStudioData()
  const chosen = useStudio((s) => s.chosen)
  const choose = useStudio((s) => s.choose)
  const setClicked = useStudio((s) => s.setClicked)
  const hidden = useStudio((s) => s.hiddenPipelines)
  const [open, setOpen] = useState(true)
  const [searching, setSearching] = useState(false)
  const [query, setQuery] = useState("")
  // The row the keyboard is on: its buttons are the ones Tab reaches.
  const [active, setActive] = useState<string | null>(null)
  const groupId = useId()
  const searchRef = useRef<HTMLInputElement>(null)
  const { show } = useRegions()

  // "/" opens the search and puts the cursor in it, unless one is typing.
  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key !== "/" || event.metaKey || event.ctrlKey) return
      const target = event.target
      if (
        target instanceof HTMLElement &&
        (target.isContentEditable ||
          ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))
      )
        return
      event.preventDefault()
      show("list")
      setSearching(true)
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [show])

  // The cursor goes in the search box once it is drawn, however it opened:
  // in the commit that draws it, never a frame later, which a key or a click
  // right after could beat.
  useEffect(() => {
    if (searching) searchRef.current?.focus()
  }, [searching])

  const unplaced = useMemo(
    () => network.sections.filter((s) => !isPlaced(s)).length,
    [network]
  )
  const rows = useMemo(() => {
    const words = query.trim().toLowerCase()
    if (!words) return pipelines
    return pipelines.filter(
      (row) =>
        row.label.toLowerCase().includes(words) ||
        (row.code ?? "").toLowerCase().includes(words)
    )
  }, [pipelines, query])

  const keyOf = (c: Chosen) => (c.kind === "pipeline" ? c.id : c.kind)
  // Tab lands on the set in force, or the first row.
  const tabStop = active ?? keyOf(chosen)
  const roving = (key: string) => ({
    "data-roving": true,
    tabIndex: key === tabStop ? 0 : -1,
    onFocus: () => setActive(key),
  })

  return (
    <div data-tour="sections" className="flex min-h-0 flex-1 flex-col">
      <div className="flex h-9 shrink-0 items-center gap-1.5 pr-1.5 pl-3">
        <h2 className="min-w-0 flex-1 truncate type-body-strong text-strong-foreground">
          Network
        </h2>
        <IconButton
          label={`Search ${w.lines}`}
          on={searching}
          className="size-6"
          onClick={() => {
            const next = !searching
            setSearching(next)
            if (!next) setQuery("")
          }}
        >
          <Icon name="search" className="size-4" />
        </IconButton>
      </div>
      {searching && (
        <div className="shrink-0 animate-in px-1.5 pb-1.5 duration-150 ease-out fade-in-0 slide-in-from-top-1">
          <SearchBox
            ref={searchRef}
            aria-label={`Search ${w.lines}`}
            placeholder="Name or code"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== "Escape") return
              event.preventDefault()
              setQuery("")
              setSearching(false)
            }}
          />
        </div>
      )}
      <nav
        aria-label="Network"
        onKeyDown={onRowKeys}
        className="flex min-h-0 flex-1 flex-col gap-px overflow-y-auto px-1.5 pb-1.5"
      >
        <SetRow
          label="All sections"
          count={network.sections.length}
          current={same(chosen, ALL_SECTIONS)}
          onClick={() => {
            choose(ALL_SECTIONS)
            setClicked({ kind: "set", id: "all" })
          }}
          {...roving("all")}
        />
        <SetRow
          label="Unplaced"
          count={unplaced}
          current={chosen.kind === "unplaced"}
          onClick={() => {
            choose({ kind: "unplaced" })
            setClicked({ kind: "set", id: "unplaced" })
          }}
          {...roving("unplaced")}
        />
        <ListGroup
          label={w.Lines}
          count={rows.length}
          open={open}
          onToggle={() => setOpen(!open)}
          controls={groupId}
        />
        <Unfold open={open}>
          <ul id={groupId} className="flex flex-col gap-px">
            {rows.map((row) => (
              <li key={row.id}>
                <PipelineListRow
                  row={row}
                  current={chosen.kind === "pipeline" && chosen.id === row.id}
                  hidden={hidden.has(row.id)}
                  active={tabStop === row.id}
                  roving={roving(row.id)}
                />
              </li>
            ))}
          </ul>
        </Unfold>
        {open && rows.length === 0 && (
          <p className="px-1.75 py-1 type-meta text-muted-foreground">
            {query.trim()
              ? emptyWords.noMatches(query)
              : `${emptyWords.nothingYet(w.lines)} Sections become one by Make ${w.line}.`}
          </p>
        )}
      </nav>
    </div>
  )
}

/** One pipeline: its row, its actions and its menu. */
function PipelineListRow({
  row,
  current,
  hidden,
  active,
  roving,
}: {
  row: PipelineSummary
  current: boolean
  hidden: boolean
  /** The keyboard is on this row: Tab reaches its buttons. */
  active: boolean
  roving: { tabIndex: number; onFocus: () => void; "data-roving": boolean }
}) {
  const w = useWords()
  const choose = useStudio((s) => s.choose)
  const setClicked = useStudio((s) => s.setClicked)
  const setRightTab = useStudio((s) => s.setRightTab)
  const toggleHidden = useStudio((s) => s.toggleHidden)
  const requestFit = useStudio((s) => s.requestFit)
  const pointAtMany = useStudio((s) => s.pointAtMany)
  const askAgent = useAskAgent()
  const { show } = useRegions()
  const styles = usePipelineStyles()
  // The chat's colour wins over the pipeline's own while it is on (KTD9).
  const chatColours = usePipelineChatColours()
  const ids = row.sections.map((s) => s.id)
  // A pipeline no source names says so, with its code beside it: two such
  // rows never look the same.
  const named = row.pipeline?.name !== null
  const label = named ? row.label : `Unknown name ${row.code ?? ""}`.trim()

  const zoomTo = () => {
    if (row.bounds) requestFit(row.bounds, true)
  }
  const history = () => {
    if (!setClicked({ kind: "pipeline", id: row.id })) return
    setRightTab("history")
    show("right")
  }
  const ask = () => askAgent([{ pipelineId: row.id, sectionIds: "all" }])
  // Figma's row menu (Menu `3:133`): each item with its icon, a rule
  // before Ask.
  const items: readonly RowMenuItem[] = [
    { label: "Zoom to", icon: "focus", run: zoomTo },
    { label: "History", icon: "history", run: history },
    { label: "Ask", icon: "ask", run: ask, ruled: true },
  ]
  const tab = active ? 0 : -1

  return (
    <ContextMenu>
      <ContextMenuTrigger
        render={
          <div
            onPointerEnter={() => pointAtMany(ids)}
            onPointerLeave={() => pointAtMany(null)}
          />
        }
      >
        <PipelineRow
          name={
            named ? (
              row.label
            ) : (
              <span className="flex min-w-0 items-baseline gap-1.5">
                <StatusWord kind="unknown">Unknown name</StatusWord>
                <span className="truncate type-ui-mono-xs text-muted-foreground">
                  {row.code}
                </span>
              </span>
            )
          }
          aria-label={`${label}, ${ids.length} sections`}
          count={ids.length}
          current={current}
          hidden={hidden}
          colour={chatColours.get(row.id) ?? styles[row.id]?.color}
          onClick={() => {
            choose({ kind: "pipeline", id: row.id })
            setClicked({ kind: "pipeline", id: row.id })
          }}
          onKeyDown={openFromKeyboard}
          {...roving}
          actions={
            <>
              <IconButton
                label="Zoom to"
                className="size-6"
                tabIndex={tab}
                onClick={zoomTo}
              >
                <Icon name="focus" className="size-3.75" />
              </IconButton>
              <IconButton
                label={hidden ? "Show on map" : "Hide on map"}
                className="size-6"
                tabIndex={tab}
                onClick={() => toggleHidden(row.id)}
              >
                <Icon name={hidden ? "eye" : "eye-off"} className="size-3.75" />
              </IconButton>
              <DropdownMenu>
                <DropdownMenuTrigger
                  render={
                    <IconButton
                      label={`More for ${label}`}
                      className="size-6"
                      tabIndex={tab}
                    />
                  }
                >
                  <Icon name="more" className="size-3.75" />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="min-w-40">
                  {items.map((item) => (
                    <Fragment key={item.label}>
                      {item.ruled && <DropdownMenuSeparator />}
                      <DropdownMenuItem onClick={item.run}>
                        <Icon name={item.icon} />
                        {item.label}
                      </DropdownMenuItem>
                    </Fragment>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            </>
          }
        />
      </ContextMenuTrigger>
      <ContextMenuContent
        className="min-w-40"
        aria-label={`${w.Line} ${label}`}
      >
        {items.map((item) => (
          <Fragment key={item.label}>
            {item.ruled && <ContextMenuSeparator />}
            <ContextMenuItem onClick={item.run}>
              <Icon name={item.icon} />
              {item.label}
            </ContextMenuItem>
          </Fragment>
        ))}
      </ContextMenuContent>
    </ContextMenu>
  )
}
