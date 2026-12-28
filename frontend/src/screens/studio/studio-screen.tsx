import {
  Suspense,
  startTransition,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react"

import { toast } from "sonner"

import { ErrorBoundary } from "@/components/error-boundary"
import { Hint } from "@/components/hint"
import { LoadBar } from "@/components/load-bar"
import { PanelHeader } from "@/components/panel-header"
import { Button } from "@/components/ui/button"
import {
  attributeNames,
  geometryBounds,
  summarise,
  sectionLabel,
  unionBounds,
} from "@/data/derive"
import {
  dataSource,
  fixtureUrlOf,
  loadNetwork,
  pickNetwork,
  sampleNetworks,
} from "@/data/load-network"
import { openStore, type Opening } from "@/data/open-store"
import { FixtureError, type Network } from "@/data/schema"
import { StoreError } from "@/data/store/client"

import { useAgentActivity } from "./agent-activity"
import { HelpDialog } from "./help/help-dialog"
import { useHelp } from "./help/help-store"
import { Tour } from "./help/tour"
import { RegionsContext, useRegions, type Region } from "./left-panel-context"
import { MapArea } from "./map/map-area"
import { preloadMap } from "./map/map-code"
import { MapBar, type Crumb } from "./map/map-bar"
import { LazySectionTable } from "./table/lazy-section-table"
import { loadSectionTable } from "./table/table-code"
import { TableDrawer } from "./table/table-drawer"
import { useFilterCount } from "./table/use-shown-sections"
import { AgentPanel } from "./panels/agent-panel"
import { AgentLoading } from "./panels/agent-loading"
import { loadAgentConversation } from "./panels/agent-conversation-code"
import { ListLoading } from "./panels/list-loading"
import { DetailsLoading } from "./details/details-loading"
import { TableLoading } from "./table/table-loading"
import { NetworkList } from "./panels/network-list"
import { DetailsPanel } from "./details/details-panel"
import { useReading } from "./details/reading"
import { placeWords } from "./details/reading-head"
import { factOf, quantitiesOf } from "@/data/fact-catalogue"
import { networkKey, wordsOf } from "@/data/network-words"
import { requiredFor } from "@/data/status"
import { SidePanel } from "./side-panel"
import { StudioDataProvider, useStudioData } from "./studio-data"
import { ALL_SECTIONS, useCamera, useStudio } from "./studio-store"
import { TopBar } from "./top-bar"
import { cn } from "@/lib/utils"
import {
  NetworkSwitchContext,
  useNetworkSwitch,
  type NetworkSwitch,
} from "./network-switch"
import {
  applyUrl,
  DEFAULT_VIEW,
  followView,
  writeView,
  type UrlView,
} from "./url-state"
import { useWords, WordsContext } from "./words-context"

/**
 * The first read, started once however often React runs the initialiser
 * (StrictMode runs it twice in development). The network asked for opens when
 * it is offered; else the usual one. The sample's networks are known at once;
 * store is read at once and asked for its networks after (`openStore`).
 */
let started: Opening | null = null
function begin(asked: string | null): Opening {
  // The map's code comes down while the data is read, not after it.
  preloadMap()
  void loadSectionTable().catch(() => undefined)
  const chosen = (key: string) => useStudio.setState({ networkKey: key })
  if (dataSource() === "store") {
    // So does the Agent conversation's, which only store's data shows.
    void loadAgentConversation().catch(() => undefined)
    return openStore(asked, chosen)
  }
  const offered = sampleNetworks()
  const key = pickNetwork(asked, offered)
  chosen(key)
  return { offered: Promise.resolve(offered), network: loadNetwork(key) }
}

/**
 * Starts the first read before the screen mounts: while the person's
 * session is still being asked for, so the two answers come side by side.
 * Nothing read shows before the screen does, and it shows only once there
 * is a session.
 */
function openEarly(asked: string | null): void {
  started ??= begin(asked)
}

function firstOpen(asked: string | null): Opening {
  started ??= begin(asked)
  const opening = started
  // The next screen mounted (a test, a remount) reads again.
  queueMicrotask(() => {
    started = null
  })
  return opening
}

/**
 * The screen's frame, as it loads, for the moment before there is a session
 * (`SessionGate`): the top bar, the regions and their skeletons. It starts
 * the first read too, so the data is on its way while the session is asked
 * for.
 */
export function StudioLoading() {
  const [linked] = useState(() => {
    const view = applyUrl(window.location.search)
    openEarly(view.network)
    return view
  })
  const networkKey = useStudio((s) => s.networkKey)
  const regions = useRegionState()
  // The top bar names the network as it will; nothing to switch to yet.
  const networks = useMemo<NetworkSwitch>(
    () => ({ current: networkKey, offered: [], switchTo: () => undefined }),
    [networkKey]
  )
  return (
    <RegionsContext value={regions}>
      <NetworkSwitchContext value={networks}>
        <WordsContext value={wordsOf({ network: networkKey })}>
          <div className="relative flex h-window flex-col overflow-hidden">
            <LoadBar loading />
            <Frame busy trailPending={pointsAtOne(linked)} />
          </div>
        </WordsContext>
      </NetworkSwitchContext>
    </RegionsContext>
  )
}

/** The link opens on one section or pipeline: the trail will name it. */
const pointsAtOne = (linked: UrlView) =>
  linked.section !== null || linked.pipeline !== null

/*
 * Studio: the map desk. The top bar, then four regions with one job each:
 * the Agent at the far left, the list that chooses a set, the centre (the
 * bar above the map, the map, and the table under it while open) and the
 * right panel for the thing clicked last. Each side region opens and closes
 * on its own.
 */
export function StudioScreen() {
  // The view in the URL is applied once, before anything draws.
  const [linked, setLinked] = useState(() => applyUrl(window.location.search))
  const [opening] = useState(() => firstOpen(linked.network))
  // Which of the networks is on screen, and which can be.
  const networkKey = useStudio((s) => s.networkKey)
  const [offered, setOffered] = useState<readonly string[]>([])
  useEffect(() => {
    let current = true
    void opening.offered.then((list) => {
      if (current) setOffered(list)
    })
    return () => {
      current = false
    }
  }, [opening])
  const [network, setNetwork] = useState(opening.network)
  // The sample's networks as the person left them: an edit made on one is
  // still there on coming back, until the page is read again.
  const kept = useRef(new Map<string, Network>())
  // Read store again, as after a write, keeping the screen as it is until the
  // new data is in. Only the latest read is shown: a newer one stops an older
  // one. If it fails, what is on screen stays and says so until dismissed.
  // Resolves true once the new data is in, false when it is not.
  const reading = useRef<AbortController | null>(null)
  const latest = useRef<Promise<Network | "failed" | "superseded"> | null>(null)
  // One read: shown once in, and handed back. A read a newer one took the
  // place of answers with the newer one's result, so two writes close
  // together both hear how store was read last; "superseded" only when
  // nothing took its place (a switch of network), "failed" when store could
  // not be read.
  const readOnce = useMemo(() => {
    type Read = Network | "failed" | "superseded"
    const once = (): Promise<Read> => {
      reading.current?.abort()
      const mine = new AbortController()
      reading.current = mine
      const next = loadNetwork(useStudio.getState().networkKey, mine.signal)
      let result: Promise<Read> | null = null
      const newer = (): Promise<Read> | "superseded" =>
        latest.current && latest.current !== result
          ? latest.current
          : "superseded"
      result = (async (): Promise<Read> => {
        let read: Network
        try {
          read = await next
        } catch {
          return mine.signal.aborted ? newer() : "failed"
        }
        if (mine.signal.aborted) return newer()
        startTransition(() => setNetwork(next))
        return read
      })()
      latest.current = result
      return result
    }
    return once
  }, [])
  // For a check just before a write: what was read, or null. Says nothing
  // itself: a failed read before a write is not a failed read after one.
  const readAgain = useMemo(
    () => async (): Promise<Network | null> => {
      const read = await readOnce()
      return typeof read === "string" ? null : read
    },
    [readOnce]
  )
  const reload = useMemo(() => {
    const again = async (): Promise<boolean> => {
      const read = await readOnce()
      if (read === "failed") {
        toast.error("Saved. Studio could not read it again.", {
          duration: Infinity,
          closeButton: true,
          action: { label: "Try again", onClick: () => void again() },
        })
      }
      return typeof read !== "string"
    }
    return again
  }, [readOnce])
  const [loading, setLoading] = useState(true)
  const networkSwitch = useMemo<NetworkSwitch>(
    () => ({
      current: networkKey,
      offered,
      switchTo: (key, shown) => {
        const from = useStudio.getState().networkKey
        if (key === from) return
        // An open geometry edit refuses the switch, before anything is touched.
        // Nothing of the view comes along: not the selection, the filters or
        // the search, not the link the screen opened on, not the map's place.
        if (!useStudio.getState().resetForNetwork(key)) return
        useCamera.setState({ zoom: null, center: null })
        if (dataSource() === "fixture" && shown) kept.current.set(from, shown)
        // A read of the network being left changes nothing when it answers.
        reading.current?.abort()
        // What was said about the network being left goes with it: a toast's
        // words are that network's, and its Undo has nothing left to undo.
        toast.dismiss()
        // The address now, whatever is on screen (a load error follows no view).
        writeView()
        setLinked(DEFAULT_VIEW)
        setLoading(true)
        const held = kept.current.get(key)
        setNetwork(held ? Promise.resolve(held) : loadNetwork(key))
      },
    }),
    [networkKey, offered]
  )
  const regions = useRegionState()
  useEffect(() => {
    let current = true
    const done = () => {
      if (current) setLoading(false)
    }
    network.then(done, done)
    return () => {
      current = false
    }
  }, [network])

  return (
    <RegionsContext value={regions}>
      <NetworkSwitchContext value={networkSwitch}>
        {/* While a network loads, or could not be, the frame still speaks its words. */}
        <WordsContext value={wordsOf({ network: networkKey })}>
          <div className="relative flex h-window flex-col overflow-hidden">
            <LoadBar loading={loading} />
            {/* Each network starts clean: its data, and an error of its own. */}
            <ErrorBoundary
              key={networkKey}
              fallback={(error) => (
                <Frame>
                  <LoadError error={error} />
                </Frame>
              )}
            >
              <Suspense
                fallback={<Frame busy trailPending={pointsAtOne(linked)} />}
              >
                <StudioDataProvider
                  key={networkKey}
                  network={network}
                  reload={reload}
                  readAgain={readAgain}
                >
                  <Loaded linked={linked} />
                </StudioDataProvider>
              </Suspense>
            </ErrorBoundary>
          </div>
        </WordsContext>
      </NetworkSwitchContext>
    </RegionsContext>
  )
}

/** The least the map keeps beside the side regions, and above the table. */
const MAP_MIN_WIDTH = 400
const MAP_MIN_HEIGHT = 240

const REGIONS = ["agent", "list", "right"] as const
const WIDTH_TOKEN: Record<Region, string> = {
  agent: "--layout-agent",
  list: "--layout-panel-left",
  right: "--layout-panel-right",
}

const token = (name: string) =>
  parseFloat(
    getComputedStyle(document.documentElement).getPropertyValue(name)
  ) || 0

/** Re-reads `measure` whenever the window changes size. */
function useWindow<T>(measure: () => T): T {
  return useSyncExternalStore((changed) => {
    window.addEventListener("resize", changed)
    return () => window.removeEventListener("resize", changed)
  }, measure)
}

/**
 * The side regions, each opened and closed on its own. When the window has
 * no room for every open one beside a working map, as at 200% zoom (WCAG
 * 1.4.10), only one shows: the one asked for last, or the right panel after
 * a new selection.
 */
function useRegionState() {
  // The table and the right panel start closed (the owner, 2026-12-13):
  // the right panel opens when something is clicked or selected. The Agent
  // starts closed too (the owner, 2026-12-20): only the list shows.
  const [open, setOpen] = useState<Record<Region, boolean>>({
    agent: false,
    list: true,
    right: false,
  })
  const needed = REGIONS.reduce(
    (sum, r) => sum + (open[r] ? token(WIDTH_TOKEN[r]) : 0),
    MAP_MIN_WIDTH
  )
  const narrow = useWindow(() => window.innerWidth < needed)
  const selection = useStudio((s) => s.selection)
  const clicked = useStudio((s) => s.clicked)
  const [seen, setSeen] = useState(clicked)
  const [front, setFront] = useState<{
    region: Region
    selection: typeof selection
    kept: boolean
  }>({ region: "list", selection, kept: false })
  let now = front
  // A click on a section or a pipeline, several lines picked on the map and
  // the table's first tick open the right panel; the chat changes the
  // selection and leaves it as it is (the owner, 2026-12-28). It also comes
  // in front, so on a narrow window it is the one that shows.
  if (seen !== clicked) {
    setSeen(clicked)
    if (clicked && (clicked.opened ?? clicked.kind !== "selection")) {
      if (!open.right) setOpen({ ...open, right: true })
      now = { region: "right", selection, kept: false }
      setFront(now)
    }
  }
  // A new selection brings the right panel in front, unless the list made it.
  if (now.selection !== selection) {
    now = {
      region: now.kept ? now.region : "right",
      selection,
      kept: false,
    }
    setFront(now)
  }
  return useMemo(() => {
    const ahead = open[now.region]
      ? now.region
      : (["right", "list", "agent"] as const).find((r) => open[r])
    const shown = {
      agent: open.agent && (!narrow || ahead === "agent"),
      list: open.list && (!narrow || ahead === "list"),
      right: open.right && (!narrow || ahead === "right"),
    }
    const show = (region: Region) => {
      setOpen((was) => (was[region] ? was : { ...was, [region]: true }))
      setFront({ ...now, region, kept: false })
    }
    return {
      open,
      shown,
      show,
      toggle: (region: Region) => {
        if (shown[region]) setOpen((was) => ({ ...was, [region]: false }))
        else show(region)
      },
      restore: (next: Readonly<Record<Region, boolean>>) =>
        setOpen({ ...next }),
      keep: () => setFront({ ...now, region: "list", kept: true }),
    }
  }, [open, narrow, now])
}

/** The screen's frame. Used empty while loading and around a load error. */
function Frame({
  networkName,
  trail,
  onHome,
  agentWaiting = false,
  attributes,
  agent,
  list,
  right,
  table,
  filters,
  busy = false,
  trailPending = false,
  shown,
  children,
}: {
  /** The network on screen as it is now, kept when the person switches away. */
  shown?: Network
  networkName?: string
  trail?: Crumb[]
  onHome?: () => void
  /** The Agent has proposals the person has not decided on. */
  agentWaiting?: boolean
  /** The attributes of the data: once they are read, Help and the tour can open. */
  attributes?: readonly string[]
  agent?: ReactNode
  list?: ReactNode
  right?: ReactNode
  /** The table under the map, while it is open. */
  table?: ReactNode
  /** How many filter rows are on. */
  filters?: number
  /**
   * The network is being read: each region shows its skeleton where its
   * content will be, and the top bar shows what it will hold.
   */
  busy?: boolean
  /** While busy: the trail will name a section or pipeline the link opens on. */
  trailPending?: boolean
  /** The centre: the map, or a message. */
  children?: ReactNode
}) {
  const w = useWords()
  const regions = useRegions()
  const networks = useNetworkSwitch()
  // No switching in the middle of a change: one waits in the Agent's
  // waiting row.
  const changing = useStudio((s) => s.editing !== null)
  // A change from a menu waits in the Agent (no windows): bring it in view.
  const { show } = regions
  const wasChanging = useRef(false)
  useEffect(() => {
    if (changing && !wasChanging.current) show("agent")
    wasChanging.current = changing
  }, [changing, show])
  const agentActivity = useAgentActivity((s) => s.activity)
  const setHelpOpen = useHelp((s) => s.setDialogOpen)
  const startTour = useHelp((s) => s.start)
  const askAgent = useStudio((s) => s.askAgent)
  const tableOpen = useStudio((s) => s.tableOpen)
  const setTableOpen = useStudio((s) => s.setTableOpen)
  // A short window has no room for the map above the table: the table takes
  // the centre while it is open, and the map comes back when it closes.
  const short = useWindow(
    () =>
      window.innerHeight <
      token("--layout-topbar") + 36 + token("--layout-table") + MAP_MIN_HEIGHT
  )
  // The table may grow until the map has only its least height left.
  const tableMax = useWindow(
    () => window.innerHeight - token("--layout-topbar") - 36 - MAP_MIN_HEIGHT
  )
  const agentRef = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const rightRef = useRef<HTMLDivElement>(null)
  const { shown: on } = regions
  // A region that gives way takes no focus with it: what was focused in it
  // moves to a region still on screen (Details, when a row is chosen).
  useEffect(() => {
    const refs = { agent: agentRef, list: listRef, right: rightRef }
    const from = REGIONS.find(
      (r) => !on[r] && refs[r].current?.contains(document.activeElement)
    )
    if (!from) return
    const to = (["right", "list", "agent"] as const).find((r) => on[r])
    // The first that takes focus: a row's ⋮ is there but hidden at rest.
    for (const el of (to
      ? refs[to].current
      : null
    )?.querySelectorAll<HTMLElement>(
      "button, [href], input, textarea, [tabindex]:not([tabindex='-1'])"
    ) ?? []) {
      el.focus()
      if (document.activeElement === el) return
    }
    document.getElementById("map")?.focus()
  }, [on])
  const tableSlot = table ?? (busy ? <TableLoading /> : null)
  const askInAgent = () => {
    regions.show("agent")
    // After the region has opened, so the cursor ends up in the message box.
    setTimeout(() => askAgent([]))
  }
  return (
    <>
      <TopBar
        networkName={networkName}
        loading={busy}
        networks={
          networks
            ? {
                // The network on screen says which it is: a fixture of one's
                // own may be any network, whatever the screen asked for.
                current: shown ? networkKey(shown) : networks.current,
                offered: networks.offered,
                onPick: (key) => networks.switchTo(key, shown),
                disabled: busy || changing,
              }
            : undefined
        }
        agent={
          attributes || busy
            ? {
                open: on.agent,
                onToggle: () => {
                  if (on.agent) regions.toggle("agent")
                  else askInAgent()
                },
                busy: agentActivity !== "idle",
                waiting: agentWaiting,
              }
            : undefined
        }
        help={
          attributes
            ? {
                tour: () => startTour(),
                ask: askInAgent,
                topics: () => setHelpOpen(true),
              }
            : undefined
        }
      />
      {attributes && (
        <>
          <HelpDialog />
          <Tour />
        </>
      )}
      <div className="flex min-h-0 flex-1" aria-busy={busy}>
        <SidePanel
          side="left"
          open={on.agent}
          label="Agent"
          storageKey="studio.agent-panel-width"
          widthToken="--layout-agent"
          className="bg-sidebar"
        >
          <div ref={agentRef} className="flex min-h-0 flex-1 flex-col">
            {agent ?? (busy && <AgentLoading />)}
          </div>
        </SidePanel>
        <SidePanel
          side="left"
          open={on.list}
          label="List"
          storageKey="studio.left-panel-width"
          widthToken="--layout-panel-left"
          className="border-sidebar-border bg-sidebar"
        >
          <div ref={listRef} className="flex min-h-0 flex-1 flex-col">
            {list ?? (busy && <ListLoading />)}
          </div>
        </SidePanel>
        <div className="relative flex min-w-0 flex-1 flex-col">
          <MapBar
            network={w.name}
            trail={trail}
            onRoot={onHome}
            trailPending={busy && trailPending}
            list={{ on: on.list, onToggle: () => regions.toggle("list") }}
            table={{ on: tableOpen, onToggle: () => setTableOpen(!tableOpen) }}
            right={{ on: on.right, onToggle: () => regions.toggle("right") }}
            filters={filters}
            onFilter={() => {
              setTableOpen(true)
              useStudio.getState().setFiltersOpen(true)
            }}
          />
          <main
            id="map"
            tabIndex={-1}
            aria-label="Map"
            data-tour="map"
            aria-hidden={short && tableOpen && tableSlot ? true : undefined}
            inert={short && tableOpen && tableSlot ? true : undefined}
            className={cn(
              "relative min-h-0 min-w-0 overflow-hidden bg-map-basemap outline-none",
              short && tableOpen && tableSlot ? "h-0" : "flex-1"
            )}
          >
            {children}
          </main>
          {tableSlot && (
            <TableDrawer open={tableOpen} max={tableMax} fill={short}>
              {tableSlot}
            </TableDrawer>
          )}
        </div>
        <SidePanel
          side="right"
          open={on.right}
          label="Details"
          storageKey="studio.right-panel-width"
          widthToken="--layout-panel-right"
          className="bg-background"
        >
          <div
            ref={rightRef}
            data-tour="claims"
            className="flex min-h-0 flex-1 flex-col"
          >
            {right ?? (busy && <DetailsLoading />)}
          </div>
        </SidePanel>
      </div>
    </>
  )
}

/**
 * The trail after the network's name: what Details reads, and the pipeline
 * a section is in. `home` clears it and shows the whole network again.
 */
function useTrail(): { trail: Crumb[]; home: () => void } {
  const w = useWords()
  const { network, everySection: summaries, summaryById } = useStudioData()
  const reading = useReading()
  const select = useStudio((s) => s.select)
  const choose = useStudio((s) => s.choose)
  const setClicked = useStudio((s) => s.setClicked)
  const requestFit = useStudio((s) => s.requestFit)

  const trailOf = (): Crumb[] => {
    switch (reading.kind) {
      case "section": {
        const { section } = reading
        const line = section.pipelineId
          ? summaryById.get(section.pipelineId)
          : undefined
        const inside: Crumb = line
          ? {
              label: line.label,
              onClick: () => {
                if (setClicked({ kind: "pipeline", id: line.id }))
                  requestFit(line.bounds)
              },
            }
          : {
              label: "Unplaced",
              onClick: () => {
                choose({ kind: "unplaced" })
                setClicked({ kind: "set", id: "unplaced" })
              },
            }
        return [inside, { label: sectionLabel(section) }]
      }
      case "pipeline":
        return [{ label: reading.row.label }]
      case "set":
        return reading.id === "unplaced" ? [{ label: "Unplaced" }] : []
      case "selection":
        return [
          {
            label: reading.sections.some((s) => s.pipelineId !== null)
              ? placeWords(reading.sections, network.pipelines, w)
              : "Unplaced",
          },
        ]
    }
  }
  const home = () => {
    if (!select([])) return
    choose(ALL_SECTIONS)
    requestFit(
      unionBounds(summaries.flatMap((s) => (s.bounds ? [s.bounds] : []))),
      true
    )
  }
  return { trail: trailOf(), home }
}

function Loaded({ linked }: { linked: UrlView }) {
  const { network, everySection: summaries } = useStudioData()
  useLinkedView(linked)
  const agentWaiting = summaries.some((s) => s.needsDecision)
  const { trail, home } = useTrail()
  const attributes = useMemo(() => attributeNames(summaries), [summaries])
  const filters = useFilterCount()
  const setTableOpen = useStudio((s) => s.setTableOpen)
  return (
    <Frame
      networkName={network.name}
      shown={network}
      trail={trail}
      onHome={home}
      agentWaiting={agentWaiting}
      attributes={attributes}
      filters={filters}
      agent={
        <div data-tour="agent-panel" className="flex min-h-0 flex-1 flex-col">
          <AgentPanel />
        </div>
      }
      list={<NetworkList />}
      right={<DetailsPanel />}
      table={
        <Suspense fallback={<TableLoading />}>
          <LazySectionTable onClose={() => setTableOpen(false)} />
        </Suspense>
      }
    >
      <MapArea />
    </Frame>
  )
}

/**
 * Once the data is here: drop what the link names and the data does not
 * have, open the section it points at, and from then on keep the address
 * bar in step with the view.
 */
function useLinkedView(linked: UrlView) {
  const { network, sectionById, owners, shows } = useStudioData()
  const checked = useRef(false)
  useEffect(() => {
    if (!checked.current) {
      checked.current = true
      const s = useStudio.getState()
      const sections = network.sections
      const companies = new Set([...owners.values()].flat())
      const attributes = new Set(
        sections.flatMap((x) => x.values.map((claim) => claim.attribute))
      )
      useStudio.setState({
        // An edition the data does not have asks for nothing.
        firstSeenEditions: s.firstSeenEditions.filter((id) =>
          network.editions.some((e) => e.id === id)
        ),
        tracers: s.tracers.filter((id) =>
          network.sections.some((x) => x.tracedBy?.id === id)
        ),
        companies: s.companies.filter((name) => companies.has(name)),
        unknownIn: s.unknownIn.filter((name) => attributes.has(name)),
        rows: s.rows.filter(
          (r) =>
            factOf(r.fact)?.type !== "number" ||
            factOf(r.fact)?.workedOut ||
            quantitiesOf(wordsOf(network).key).includes(r.fact)
        ),
      })
      const section = linked.section ? sectionById.get(linked.section) : null
      // A link that names a pipeline opens on it, with the pipelines listed.
      const pipeline = linked.pipeline
        ? summarise(network, requiredFor(wordsOf(network)), "pipelines").find(
            (row) => row.pipeline && row.id === linked.pipeline
          )
        : undefined
      if (pipeline) {
        s.showPipelines()
        s.selectPipeline(
          pipeline.id,
          pipeline.sections.map((x) => x.id)
        )
        if (!linked.camera) s.requestFit(pipeline.bounds)
      } else if (section) {
        // A link names its section whatever the switch in it says.
        if (!shows(section.id)) s.setScope("all")
        s.selectSection(section.id)
        // A link with the map's place shows that place; else the section.
        if (!linked.camera) s.requestFit(geometryBounds(section.geometry))
      }
    }
    return followView()
    // Once: the link is read when the data first arrives.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
}

function LoadError({ error }: { error: Error }) {
  const networkKey = useStudio((state) => state.networkKey)
  const fromStore = error instanceof StoreError
  const detail = error instanceof FixtureError || fromStore ? error.detail : ""
  return (
    <div
      role="alert"
      className="mx-auto flex max-w-xl flex-col gap-3 p-8 text-left"
    >
      <PanelHeader title="The network could not be loaded" className="px-0" />
      {fromStore ? (
        <Hint>{error.message}</Hint>
      ) : (
        <Hint>
          {error.message} The app reads <code>{fixtureUrlOf(networkKey)}</code>.
          See docs/fixtures.md for the format.
        </Hint>
      )}
      {detail && (
        <pre className="max-h-80 overflow-auto rounded-lg border bg-background p-3 type-ui-mono-xs whitespace-pre-wrap">
          {detail}
        </pre>
      )}
      <div>
        <Button variant="outline" onClick={() => window.location.reload()}>
          Load again
        </Button>
      </div>
    </div>
  )
}
