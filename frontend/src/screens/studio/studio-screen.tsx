import {
  Suspense,
  ViewTransition,
  startTransition,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react"

import { toast } from "sonner"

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
import { fixtureUrl, loadNetwork, openingNetwork } from "@/data/load-network"
import { FixtureError, type Network } from "@/data/schema"
import { StoreError } from "@/data/store/client"

import { CitationDialog } from "./citation-dialog/citation-dialog"
import { HelpDialog } from "./help/help-dialog"
import { useHelp } from "./help/help-store"
import { Tour } from "./help/tour"
import { LeftPanelContext, useLeftPanel } from "./left-panel-context"
import { MapArea } from "./map/map-area"
import { ShowPanels } from "./panel-toggle"
import { AgentPanel } from "./panels/agent-panel"
import { PipelinesPanel, SEARCH_INPUT_ID } from "./panels/pipelines-panel"
import { PropertiesPanel } from "./panels/properties-panel"
import { wordsOf } from "@/data/network-words"
import { requiredFor } from "@/data/status"
import { SidePanel } from "./side-panel"
import {
  StudioDataProvider,
  useSelectionGroups,
  useStudioData,
} from "./studio-data"
import { useStudio, type LeftPanel } from "./studio-store"
import { EditingModals } from "./panels/editing-modals"
import { TopBar, type Crumb } from "./top-bar"
import { applyUrl, followView, type UrlView } from "./url-state"
import { TABLE_SHOWN } from "./panels/table-shown"
import { useWords } from "./words-context"

/**
 * The first read of the network, started once however often React runs the
 * initialiser (StrictMode runs it twice in development).
 */
let started: Promise<Network> | null = null
function firstLoad(key: string): Promise<Network> {
  started ??= loadNetwork(key)
  const load = started
  // The next screen mounted (a test, a remount) reads again.
  queueMicrotask(() => {
    started = null
  })
  return load
}

/*
 * Studio: the map desk. Top bar, rail, one left panel (the list or the
 * Agent), the map, and the properties of what is selected. One
 * button hides both side panels and leaves the rail. Read-only: it
 * shows the network and what the AI proposes; nothing can be changed here yet.
 */
export function StudioScreen() {
  // The view in the URL is applied once, before anything draws.
  const [linked] = useState(() => applyUrl(window.location.search))
  // Which of the networks is on screen.
  const [networkKey] = useState(openingNetwork)
  const [network, setNetwork] = useState(() => firstLoad(networkKey))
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
      const next = loadNetwork(networkKey, mine.signal)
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
    [networkKey]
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
  const [panel, setPanel] = useState<LeftPanel>("pipelines")
  const [leftOpen, setLeftOpen] = useState(true)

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

  const leftPanel = useMemo(
    () => ({
      panel,
      open: leftOpen,
      openPanel: (next: LeftPanel) => {
        setLeftOpen(true)
        startTransition(() => setPanel(next))
      },
      togglePanel: (next: LeftPanel) => {
        if (leftOpen && next === panel) setLeftOpen(false)
        else {
          setLeftOpen(true)
          startTransition(() => setPanel(next))
        }
      },
      toggleOpen: () => setLeftOpen((open) => !open),
    }),
    [panel, leftOpen]
  )

  // "/" jumps to the pipeline search from anywhere outside a text field.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "/" || event.metaKey || event.ctrlKey || event.altKey) {
        return
      }
      const target = event.target as HTMLElement | null
      if (target?.closest("input, textarea, select, [contenteditable]")) return
      event.preventDefault()
      setLeftOpen(true)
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
      <div className="relative flex h-svh flex-col overflow-hidden">
        <LoadBar loading={loading} />
        <ErrorBoundary
          fallback={(error) => (
            <Frame>
              <LoadError error={error} />
            </Frame>
          )}
        >
          <Suspense fallback={<Frame busy />}>
            <StudioDataProvider
              network={network}
              reload={reload}
              readAgain={readAgain}
            >
              <Loaded linked={linked} />
            </StudioDataProvider>
          </Suspense>
        </ErrorBoundary>
      </div>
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
  children,
}: {
  networkName?: string
  trail?: Crumb[]
  onHome?: () => void
  /** The Agent has proposals the person has not decided on. */
  agentWaiting?: boolean
  /** The attributes of the data. With them, Settings can open. */
  attributes?: readonly string[]
  left?: ReactNode
  right?: ReactNode
  busy?: boolean
  /** The centre: the map, or a message. */
  children?: ReactNode
}) {
  const { panel, open, togglePanel, openPanel } = useLeftPanel()
  const hasSelection = useStudio((s) => s.selection.size > 0)
  const setHelpOpen = useHelp((s) => s.setDialogOpen)
  const startTour = useHelp((s) => s.start)
  const askAgent = useStudio((s) => s.askAgent)
  // Hiding the side panels hides both; the rail stays.
  const rightOpen = open && hasSelection
  return (
    <>
      <TopBar
        networkName={networkName}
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
            active={open && panel === "pipelines"}
            onClick={() => togglePanel("pipelines")}
          />
          <RailItem
            icon="ask"
            label="Agent"
            indicator={
              agentWaiting ? { label: "waiting for you", tone: "ai" } : null
            }
            active={open && panel === "agent"}
            data-tour="agent"
            onClick={() => togglePanel("agent")}
          />
        </nav>
        <SidePanel
          side="left"
          open={open}
          label={panel}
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
          {left}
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
          label="Properties"
          storageKey="studio.right-panel-width"
          widthToken="--layout-panel-right"
          className="bg-background"
        >
          <div data-tour="claims" className="flex min-h-0 flex-1 flex-col">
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
    trail.push({ label: groups[0].summary.name, onClick: whole })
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
          {error.message} The app reads <code>{fixtureUrl()}</code>. See
          docs/fixtures.md for the format.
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
