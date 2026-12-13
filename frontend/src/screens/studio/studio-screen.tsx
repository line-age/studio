import {
  Suspense,
  ViewTransition,
  startTransition,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react"

import { toast } from "sonner"

import { AppMark } from "@/components/app-mark"
import { ErrorBoundary } from "@/components/error-boundary"
import { Hint } from "@/components/hint"
import { LoadBar } from "@/components/load-bar"
import { PanelHeader } from "@/components/panel-header"
import { RailItem } from "@/components/rail-item"
import { Button } from "@/components/ui/button"
import {
  attributeNames,
  geometryBounds,
  summarise,
  groupsLabel,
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
import { CitationDialog } from "./citation-dialog/citation-dialog"
import { HelpDialog } from "./help/help-dialog"
import { useHelp } from "./help/help-store"
import { Tour } from "./help/tour"
import { LeftPanelContext, useLeftPanel } from "./left-panel-context"
import { MapArea } from "./map/map-area"
import { preloadMap } from "./map/map-code"
import { ShowPanels } from "./panel-toggle"
import { AgentPanel } from "./panels/agent-panel"
import { PipelinesPanel, SEARCH_INPUT_ID } from "./panels/pipelines-panel"
import { PropertiesPanel } from "./panels/properties-panel"
import { networkKey, wordsOf } from "@/data/network-words"
import { requiredFor } from "@/data/status"
import { SidePanel } from "./side-panel"
import {
  StudioDataProvider,
  useSelectionGroups,
  useStudioData,
} from "./studio-data"
import {
  panelHolds,
  useCamera,
  useStudio,
  type LeftPanel,
} from "./studio-store"
import { EditingModals } from "./panels/editing-modals"
import { TopBar, type Crumb } from "./top-bar"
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
import { TABLE_SHOWN } from "./panels/table-shown"
import { useWords, WordsContext } from "./words-context"

/**
 * The first read, started once however often React runs the initialiser
 * (StrictMode runs it twice in development). The network asked for opens when
 * it is offered; else the usual one. The sample's networks are known at once;
 * store is read at once and asked for its networks after (`openStore`).
 */
let started: Opening | null = null
function firstOpen(asked: string | null): Opening {
  if (started === null) {
    // The map's code comes down while the data is read, not after it.
    preloadMap()
    const chosen = (key: string) => useStudio.setState({ networkKey: key })
    if (dataSource() === "store") {
      started = openStore(asked, chosen)
    } else {
      const offered = sampleNetworks()
      const key = pickNetwork(asked, offered)
      chosen(key)
      started = { offered: Promise.resolve(offered), network: loadNetwork(key) }
    }
  }
  const opening = started
  // The next screen mounted (a test, a remount) reads again.
  queueMicrotask(() => {
    started = null
  })
  return opening
}

/*
 * Studio: the map desk. Top bar, rail, one left panel (the list or the
 * Agent), the map, and the properties of what is selected. One
 * button hides both side panels and leaves the rail. Read-only: it
 * shows the network and what the AI proposes; nothing can be changed here yet.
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
  // One read: shown once in, and handed back. "superseded" when a newer read
  // took its place, "failed" when store could not be read.
  const readOnce = useMemo(
    () => async (): Promise<Network | "failed" | "superseded"> => {
      reading.current?.abort()
      const mine = new AbortController()
      reading.current = mine
      const next = loadNetwork(useStudio.getState().networkKey, mine.signal)
      let read: Network
      try {
        read = await next
      } catch {
        return mine.signal.aborted ? "superseded" : "failed"
      }
      if (mine.signal.aborted) return "superseded"
      startTransition(() => setNetwork(next))
      return read
    },
    []
  )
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
        toast.error("Done in store. Studio could not read it again.", {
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
        if (dataSource() === "fixture" && shown) kept.current.set(from, shown)
        // A read of the network being left changes nothing when it answers.
        reading.current?.abort()
        // Nothing of the view comes along: not the selection, the filters or
        // the search, not the link the screen opened on, not the map's place.
        useCamera.setState({ zoom: null, center: null })
        useStudio.getState().resetForNetwork(key)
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
  const [panel, setPanel] = useState<LeftPanel>("pipelines")
  const [leftOpen, setLeftOpen] = useState(true)
  const [asked, setAsked] = useState(0)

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

  const selection = useStudio((s) => s.selection)
  // The right panel shows while it holds something: a selection, or a
  // pipeline its own boxes emptied (B4).
  const hasSelection = useStudio(panelHolds)
  const narrow = useNarrow()
  const front = useFront(asked, selection)
  // Hiding the side panels hides both; the rail stays. On a narrow screen
  // only one shows: the left panel asked for last, or the Selection.
  const both = !narrow || !hasSelection
  const shown = leftOpen && (both || front.left)
  const rightShown = leftOpen && hasSelection && (!narrow || !front.left)

  const leftPanel = useMemo(() => {
    const openPanel = (next: LeftPanel) => {
      setLeftOpen(true)
      setAsked((n) => n + 1)
      startTransition(() => setPanel(next))
    }
    return {
      panel,
      open: leftOpen,
      shown,
      rightShown,
      openPanel,
      togglePanel: (next: LeftPanel) => {
        // Behind the Selection: the rail brings it in front.
        if (leftOpen && !shown) openPanel(next)
        // In front of the Selection: its own item puts it behind again.
        else if (leftOpen && !both && next === panel) front.toSelection()
        else if (leftOpen && next === panel) setLeftOpen(false)
        else openPanel(next)
      },
      toggleOpen: () => setLeftOpen((open) => !open),
      keep: () => setAsked((n) => n + 1),
    }
  }, [panel, leftOpen, shown, rightShown, both, front])

  // "/" jumps to the pipeline search from anywhere outside a text field.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "/" || event.metaKey || event.ctrlKey || event.altKey) {
        return
      }
      const target = event.target instanceof Element ? event.target : null
      if (target?.closest("input, textarea, select, [contenteditable]")) return
      event.preventDefault()
      setLeftOpen(true)
      setAsked((n) => n + 1)
      setPanel("pipelines")
      requestAnimationFrame(() =>
        document.getElementById(SEARCH_INPUT_ID)?.focus()
      )
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [])

  return (
    <LeftPanelContext value={leftPanel}>
      <NetworkSwitchContext value={networkSwitch}>
        {/* While a network loads, or could not be, the frame still speaks its words. */}
        <WordsContext value={wordsOf({ network: networkKey })}>
          <div className="relative flex h-svh flex-col overflow-hidden">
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
              <Suspense fallback={<Frame busy />}>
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
    </LeftPanelContext>
  )
}

/** The least the map keeps when the list is widened into a table. */
const MAP_MIN_WIDTH = 400

function listMaxWidth(rightOpen: boolean): number {
  const token = (name: string) =>
    parseFloat(
      getComputedStyle(document.documentElement).getPropertyValue(name)
    ) || 0
  return (
    window.innerWidth -
    token("--layout-rail") -
    MAP_MIN_WIDTH -
    (rightOpen ? token("--layout-panel-right") : 0)
  )
}

/**
 * True when the window has no room for both side panels beside a working
 * map, as at 200% zoom (WCAG 1.4.10). Then only one side panel shows.
 */
function useNarrow(): boolean {
  return useSyncExternalStore(
    (changed) => {
      window.addEventListener("resize", changed)
      return () => window.removeEventListener("resize", changed)
    },
    () => {
      const token = (name: string) =>
        parseFloat(
          getComputedStyle(document.documentElement).getPropertyValue(name)
        ) || 0
      return (
        window.innerWidth <
        token("--layout-rail") +
          token("--layout-panel-left") +
          token("--layout-panel-right") +
          MAP_MIN_WIDTH
      )
    }
  )
}

/**
 * Which side panel is in front on a narrow screen: the left one when the
 * person asked for it after the selection was made, else the Selection.
 */
function useFront(asked: number, selection: unknown) {
  const [last, setLast] = useState({ asked, selection, left: false })
  let front = last
  if (last.asked !== asked || last.selection !== selection) {
    front = { asked, selection, left: last.asked !== asked }
    setLast(front)
  }
  return {
    left: front.left,
    /** The open panel's own rail item puts it behind the Selection. */
    toSelection: () => setLast({ ...front, left: false }),
  }
}

/** The screen's frame. Used empty while loading and around a load error. */
function Frame({
  networkName,
  trail,
  onHome,
  agentWaiting = false,
  attributes,
  left,
  right,
  busy = false,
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
  left?: ReactNode
  right?: ReactNode
  busy?: boolean
  /** The centre: the map, or a message. */
  children?: ReactNode
}) {
  const {
    panel,
    open,
    shown: leftShown,
    rightShown,
    togglePanel,
    openPanel,
  } = useLeftPanel()
  const networks = useNetworkSwitch()
  // No switching in the middle of a change: Pick on the map folds its window
  // into a bar, and the top bar is in reach again.
  const changing = useStudio((s) => s.editing !== null)
  const agentActivity = useAgentActivity((s) => s.activity)
  const setHelpOpen = useHelp((s) => s.setDialogOpen)
  const startTour = useHelp((s) => s.start)
  const askAgent = useStudio((s) => s.askAgent)
  const rightOpen = rightShown
  const leftRef = useRef<HTMLDivElement>(null)
  const rightRef = useRef<HTMLDivElement>(null)
  // A panel that gives way takes no focus with it: what was focused in it
  // moves to the panel now in front (the Selection, when a row is chosen).
  useEffect(() => {
    // Only a swap: hiding both panels is the toggle's to handle.
    if (leftShown === rightShown) return
    const [from, to] = leftShown ? [rightRef, leftRef] : [leftRef, rightRef]
    if (!from.current?.contains(document.activeElement)) return
    // The first that takes focus: a row's ⋮ is there but hidden at rest.
    for (const el of to.current?.querySelectorAll<HTMLElement>(
      "button, [href], input, [tabindex]:not([tabindex='-1'])"
    ) ?? []) {
      el.focus()
      if (document.activeElement === el) return
    }
  }, [leftShown, rightShown])
  return (
    <>
      <TopBar
        networkName={networkName}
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
        trail={trail}
        onRoot={onHome}
        help={
          attributes
            ? {
                tour: () => startTour(),
                ask: () => {
                  openPanel("agent")
                  // After the menu has closed and handed focus back to Help,
                  // so the cursor ends up in the message box.
                  setTimeout(() => askAgent([]))
                },
                topics: () => setHelpOpen(true),
              }
            : undefined
        }
      />
      {attributes && (
        <>
          <HelpDialog />
          <Tour />
          <CitationDialog />
        </>
      )}
      <div className="flex min-h-0 flex-1" aria-busy={busy}>
        <nav
          aria-label="Panels"
          className="flex w-rail shrink-0 flex-col gap-1 border-r bg-muted py-2"
        >
          {/* One list of the network; the switch in it says how much of it. */}
          <RailItem
            icon="line"
            label="Network"
            active={leftShown && panel === "pipelines"}
            onClick={() => togglePanel("pipelines")}
          />
          <RailItem
            icon={
              <AppMark
                fit="icon"
                state={agentActivity === "idle" ? "still" : agentActivity}
              />
            }
            aria-busy={agentActivity !== "idle"}
            label="Agent"
            indicator={
              agentWaiting ? { label: "waiting for you", tone: "ai" } : null
            }
            active={leftShown && panel === "agent"}
            data-tour="agent"
            onClick={() => togglePanel("agent")}
          />
        </nav>
        <SidePanel
          side="left"
          open={leftShown}
          // Named as its rail item is, so a screen reader's landmarks read
          // as the screen does.
          label={panel === "pipelines" ? "Network" : "Agent"}
          // The list and the Agent each keep their own width.
          storageKey={
            panel === "agent"
              ? "studio.agent-panel-width"
              : "studio.left-panel-width"
          }
          widthToken="--layout-panel-left"
          {...(panel === "pipelines" && {
            // The list widens into a table; the map keeps room to work in.
            maxWidth: listMaxWidth(rightOpen),
            wideWidth: TABLE_SHOWN ? 760 : undefined,
          })}
          className="border-sidebar-border bg-sidebar"
        >
          <div ref={leftRef} className="contents">
            {left}
          </div>
        </SidePanel>
        <main
          id="map"
          tabIndex={-1}
          aria-label="Map"
          data-tour="map"
          className="relative min-w-0 flex-1 bg-map-basemap outline-none"
        >
          {children}
          {!open && <ShowPanels className="absolute top-3 left-3 z-10" />}
        </main>
        {/* The properties panel is there only while something is selected. */}
        <SidePanel
          side="right"
          open={rightOpen}
          label="Selection"
          storageKey="studio.right-panel-width"
          widthToken="--layout-panel-right"
          className="bg-background"
        >
          <div
            ref={rightRef}
            data-tour="claims"
            className="flex min-h-0 flex-1 flex-col"
          >
            {right}
          </div>
        </SidePanel>
      </div>
    </>
  )
}

/**
 * The breadcrumb after the app name: selected pipeline, selected section.
 * `home` clears the selection and shows the whole network again.
 */
function useTrail(): { trail: Crumb[]; home: () => void } {
  const w = useWords()
  const { everySection: summaries, sectionById } = useStudioData()
  const groups = useSelectionGroups()
  const sectionId = useStudio((s) => s.selectedSectionId)
  const select = useStudio((s) => s.select)
  const requestFit = useStudio((s) => s.requestFit)

  const section = sectionId ? sectionById.get(sectionId) : undefined
  const trail: Crumb[] = []
  // Back to the whole of every pipeline touched.
  const whole = () => {
    select(groups.flatMap((g) => g.summary.sections.map((s) => s.id)))
    requestFit(
      unionBounds(
        groups.flatMap((g) => (g.summary.bounds ? [g.summary.bounds] : []))
      )
    )
  }
  if (groups.length === 1) {
    // As the row in the list names it: a pipeline's name, or the edition.
    trail.push({ label: groups[0].summary.label, onClick: whole })
  } else if (groups.length > 1) {
    trail.push({
      label: groupsLabel(
        groups.map((g) => g.summary),
        w
      ),
      onClick: whole,
    })
  }
  if (groups.length > 0 && section) trail.push({ label: sectionLabel(section) })
  const home = () => {
    select([])
    requestFit(
      unionBounds(summaries.flatMap((s) => (s.bounds ? [s.bounds] : []))),
      true
    )
  }
  return { trail, home }
}

function Loaded({ linked }: { linked: UrlView }) {
  const { network, everySection: summaries } = useStudioData()
  useLinkedView(linked)
  const { panel } = useLeftPanel()
  const agentWaiting = summaries.some((s) => s.needsDecision)
  const { trail, home } = useTrail()
  const attributes = useMemo(() => attributeNames(summaries), [summaries])
  return (
    <Frame
      networkName={network.name}
      shown={network}
      trail={trail}
      onHome={home}
      agentWaiting={agentWaiting}
      attributes={attributes}
      left={
        <ViewTransition key={panel}>
          <div
            data-tour={panel === "pipelines" ? "sections" : "agent-panel"}
            className="flex min-h-0 flex-1 flex-col"
          >
            {panel === "pipelines" && <PipelinesPanel />}
            {panel === "agent" && <AgentPanel />}
          </div>
        </ViewTransition>
      }
      right={<PropertiesPanel />}
    >
      <MapArea />
      <EditingModals />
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
        // A size asked for means nothing on a network with no size fact.
        ...(wordsOf(network).size ? {} : { diameters: [] }),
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
        <Hint>{error.message} The app reads the Lineage store.</Hint>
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
