import "mapbox-gl/dist/mapbox-gl.css"

import type { ExpressionSpecification } from "mapbox-gl"

import { useEffect, useMemo, useRef, useState } from "react"
import { flushSync } from "react-dom"
import MapGL, {
  Layer,
  Source,
  type MapMouseEvent,
  type MapRef,
} from "react-map-gl/mapbox"

import { pipelineLabel, unionBounds, type Bounds } from "@/data/derive"
import { useSectionDetail } from "@/data/detail-store"
import { proposedEndsFor } from "@/data/evidence"

import { AddToAgentMenu, useSelectionAttachments } from "../add-to-agent"
import { useSectionChanges } from "../pipeline-actions"
import { useRegions } from "../left-panel-context"
import { useCriteria, useSelectionGroups, useStudioData } from "../studio-data"
import { agentBarShown, useCamera, useStudio } from "../studio-store"
import { useWords } from "../words-context"
import { cardFacts } from "./card-facts"
import { holdsAddKey, mapClick, mapRightClick } from "./click-selection"
import { linesInLoop, type Point } from "./lasso"
import { MapAttribution } from "./map-attribution"
import { solidStateBoundaries } from "./map-basemap"
import { readMapColors } from "./map-colors"
import { MapKey } from "./map-key"
import { usePipelineStyles } from "./pipeline-style"
import { LINE_WIDTH } from "./map-line"
import { MapPickLabel } from "./map-pick-label"
import { MapTile } from "./map-tile"
import { PickingBar } from "./pick-bar"
import { ScaleBar } from "./scale-bar"
import { SectionCard } from "./section-card"
import {
  everyFeature,
  sectionFeatures,
  type LineLook,
  type SectionFeature,
} from "./section-features"
import { AgentBar } from "./selection-bar"
import { ToolBar } from "./tool-bar"
import { ZoomControl } from "./zoom-control"

const MAP_STYLE = "mapbox://styles/mapbox/light-v11"
const HIT_LAYER = "sections-hit"
/** How the map frames a selection it is asked to show. */
const FIT_OPTIONS = { padding: 96, maxZoom: 11 }
/** How long after a move a resize redoes it: a panel's slide, and some. */
const REFIT_WINDOW = 800

/** Dash patterns are in units of the line width. Dotted needs round caps. */
const DASHED = [3, 3]
const DOTTED = [0.1, 2.5]
/** The halo under a line pointed at: pale (MapLine "Pointed at"). */
const HALO_OPACITY = 0.25
/** A section Pick will remove: red, at half strength (B13). */
const REMOVED_OPACITY = 0.5

type Feature = SectionFeature

const collection = (features: Feature[]) => ({
  type: "FeatureCollection" as const,
  features,
})

const reducedMotion = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches

/** What one pixel covers on the ground: Mapbox's 512 pixel tiles. */
const metresPerPixel = (zoom: number, latitude: number) =>
  (40075016.686 * Math.cos((latitude * Math.PI) / 180)) / (512 * 2 ** zoom)

function toBounds(map: MapRef): Bounds | null {
  const b = map.getBounds()
  return b ? [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()] : null
}

export function StudioMap({ token }: { token: string }) {
  const w = useWords()
  const { network, everySection, shows } = useStudioData()
  const regions = useRegions()
  const mapRef = useRef<MapRef>(null)
  const [hoveredId, setHoveredId] = useState<string | null>(null)
  /** Where the pointer is, for the label beside it while picking. */
  const [pointer, setPointer] = useState<{ x: number; y: number } | null>(null)
  /** The section whose row the pointer is on, in the right panel. */
  const pointedId = useStudio((s) => s.pointedSectionId)
  // Sections a button in the chat would select, lit before it is pressed.
  const pointedIds = useStudio((s) => s.pointedIds)
  const [failed, setFailed] = useState(false)

  const criteria = useCriteria()
  const selected = useStudio((s) => s.selection)
  /** The section being read in the right panel, ticked or not. */
  const readingId = useStudio((s) => s.selectedSectionId)
  const readingAttribute = useStudio((s) => s.selectedAttribute)
  const groups = useSelectionGroups()
  const fit = useStudio((s) => s.fit)
  const selectSection = useStudio((s) => s.selectSection)
  const toggleSelected = useStudio((s) => s.toggleSelected)
  const focusSection = useStudio((s) => s.focusSection)
  const stepBack = useStudio((s) => s.stepBack)
  const select = useStudio((s) => s.select)
  const setClicked = useStudio((s) => s.setClicked)
  const tool = useStudio((s) => s.tool)
  // Picking a pipeline's sections on the map (Figma 475:17477): clicks
  // change the Sections modal's draft, never the selection.
  const editing = useStudio((s) => s.editing)
  const togglePick = useStudio((s) => s.togglePick)
  const draft = editing?.kind === "sections" && editing.picking ? editing : null
  const setTool = useStudio((s) => s.setTool)
  const zoom = useCamera((s) => s.zoom)
  const center = useCamera((s) => s.center)

  /**
   * The section whose card is open at the top right: set by a click on its
   * line, cleared by Close or Dock. The card shows while that section is
   * the one selected; with it closed, a tile brings it back.
   */
  const [cardId, setCardId] = useState<string | null>(null)
  const only = selected.size === 1 ? [...selected][0] : null
  const cardSection =
    only !== null && only === cardId
      ? network.sections.find((s) => s.id === only)
      : undefined

  // The loop being drawn with the Lasso, in screen pixels.
  const [loop, setLoop] = useState<Point[] | null>(null)
  const loopRef = useRef<Point[] | null>(null)
  // The bar at the top of the map offers the Agent for the selection,
  // until it is put away (see AgentBar).
  const barShown = useStudio(agentBarShown)
  const dismissAgentBar = useStudio((s) => s.dismissAgentBar)
  // A click can follow the release that ends a loop; it must not select.
  const skipClick = useRef(false)
  const setView = useStudio((s) => s.setView)
  const setCamera = useCamera((s) => s.setCamera)

  const selection = useSelectionAttachments()
  const sectionChanges = useSectionChanges()
  const edit = useStudio((s) => s.edit)
  const boxRef = useRef<HTMLDivElement>(null)
  /** The last move asked for, so a resize right after can redo it. */
  const lastFit = useRef<{
    bounds: Bounds
    follow: boolean
    at: number
  } | null>(null)
  const colors = useMemo(() => readMapColors(), [])

  // The side panels slide open and shut, so the map's box changes size on
  // every frame of the slide. Changing a canvas's size clears it, and Mapbox
  // draws again only on the next frame, which shows as flicker. So Mapbox's
  // own resize tracking is off (trackResize) and this does it: resize, then
  // draw at once, inside the same frame.
  useEffect(() => {
    const box = boxRef.current
    if (!box) return
    const observer = new ResizeObserver(() => {
      const map = mapRef.current?.getMap()
      if (!map) return
      map.resize()
      // Selecting often opens the right panel too: the map was fitted to
      // its old, wider box and would leave part of the selection outside.
      // While the panel slides, fit again to the box as it is now.
      const last = lastFit.current
      if (last && performance.now() - last.at < REFIT_WINDOW) {
        const [west, south, east, north] = last.bounds
        map.fitBounds(
          [
            [west, south],
            [east, north],
          ],
          { ...FIT_OPTIONS, duration: 0 },
          { quiet: !last.follow }
        )
      }
      // Not in Mapbox's public API; without it the map falls back to
      // drawing a frame late, which is only the flicker again.
      // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- a private method, checked before it is called
      const drawNow = (map as unknown as { _render?: (now: number) => void })
        ._render
      if (typeof drawNow === "function") drawNow.call(map, performance.now())
    })
    observer.observe(box)
    return () => observer.disconnect()
  }, [])

  // How each line looks apart from where it is: its colour, and the name
  // along it when Label is on.
  const styles = usePipelineStyles()
  const look = useMemo(() => {
    const names = new Map(
      network.pipelines.map((p) => [p.id, pipelineLabel(p)])
    )
    return (section: { pipelineId: string | null }): LineLook => {
      const style = section.pipelineId ? styles[section.pipelineId] : undefined
      return {
        color: style?.color ?? colors.line,
        label:
          style?.label && section.pipelineId
            ? (names.get(section.pipelineId) ?? "")
            : "",
      }
    }
  }, [colors, styles, network])
  const keyColours = useMemo(
    () =>
      network.pipelines.flatMap((p) => {
        const color = styles[p.id]?.color
        return color ? [{ label: pipelineLabel(p), color }] : []
      }),
    [styles, network]
  )

  // Every section that passes the filters: what the left list chose at full
  // strength, the rest faint. A hidden pipeline is not drawn; it stays listed.
  const picking = draft !== null
  const hidden = useStudio((s) => s.hiddenPipelines)
  const lines = useMemo(
    () =>
      collection(
        picking
          ? everyFeature(network.sections, criteria.rule, look)
          : sectionFeatures({
              every: everySection,
              shows,
              criteria,
              hidden,
              look,
            })
      ),
    [picking, network, everySection, shows, criteria, hidden, look]
  )

  // What is selected is drawn blue wherever it is, a hidden pipeline's too;
  // while picking, what the clicks added.
  const selectedLines = useMemo(() => {
    const ids = new Set(draft ? draft.add : selected)
    return collection(
      network.sections
        .filter((section) => ids.has(section.id))
        .map((section) => ({
          type: "Feature" as const,
          geometry: section.geometry,
          properties: {
            id: section.id,
            placed: true,
            unknown: false,
            faint: false,
            color: colors.selected,
            label: "",
          },
        }))
    )
  }, [draft, selected, network, colors])

  // The lines traced as gone behind the proposal being read: an end on Last
  // seen, a cut on Geometry. Drawn only while that claim is open.
  const readingSection = useMemo(
    () => network.sections.find((s) => s.id === readingId),
    [network, readingId]
  )
  // Their routes come with the section's detail, read when it was opened.
  const readingDetail = useSectionDetail(readingSection).detail
  const readingEnds = useMemo(
    () =>
      readingSection && readingAttribute && readingDetail
        ? proposedEndsFor(
            { ...readingSection, proposedEnds: readingDetail.proposedEnds },
            readingAttribute
          ).flatMap((end) =>
            end.geometry ? [{ ...end, geometry: end.geometry }] : []
          )
        : [],
    [readingSection, readingAttribute, readingDetail]
  )

  const proposed = useMemo(
    () => ({
      type: "FeatureCollection" as const,
      features: [
        ...network.proposedPaths.map((p) => ({
          type: "Feature" as const,
          geometry: p.geometry,
          properties: { id: p.id },
        })),
        ...readingEnds.map((end) => ({
          type: "Feature" as const,
          geometry: end.geometry,
          properties: { id: end.id },
        })),
      ],
    }),
    [network, readingEnds]
  )

  const initialBounds = useMemo(
    () =>
      unionBounds(everySection.flatMap((s) => (s.bounds ? [s.bounds] : []))),
    [everySection]
  )

  // Where the map opens: the place a link gave, else a section a link
  // points at, else the whole network. Read once; the map keeps its own place.
  const [initialView] = useState(() => {
    const { zoom, center } = useCamera.getState()
    if (zoom !== null && center !== null) {
      return { longitude: center[0], latitude: center[1], zoom }
    }
    const open = useStudio.getState().fit?.bounds ?? initialBounds
    if (!open) return { longitude: 0, latitude: 0, zoom: 1 }
    const bounds: [[number, number], [number, number]] = [
      [open[0], open[1]],
      [open[2], open[3]],
    ]
    return { bounds, fitBoundsOptions: { padding: 64, maxZoom: 11 } }
  })

  // A selection made in a list asks the map to show it.
  useEffect(() => {
    if (!fit) return
    lastFit.current = {
      bounds: fit.bounds,
      follow: fit.follow,
      at: performance.now(),
    }
    const [west, south, east, north] = fit.bounds
    mapRef.current?.fitBounds(
      [
        [west, south],
        [east, north],
      ],
      {
        ...FIT_OPTIONS,
        // Back to where the map was: the same bounds, not a wider look at them.
        ...(fit.exact && { padding: 0, maxZoom: 22 }),
        duration: reducedMotion() ? 0 : 500,
      },
      // Read back in report(): a quiet move does not change the list.
      { quiet: !fit.follow }
    )
  }, [fit])

  // Tells the list what the map shows. A move the app made to show a
  // selection is quiet: zooming to one pipeline must not drop the others
  // from the "in view" list. The next move by hand brings the list along.
  const report = (event?: object) => {
    const map = mapRef.current
    if (!map) return
    const quiet = event !== undefined && "quiet" in event && event.quiet
    const view = toBounds(map)
    if (view && !quiet) setView(view)
    const center = map.getCenter()
    setCamera(map.getZoom(), [center.lng, center.lat])
  }

  const cancelLoop = () => {
    loopRef.current = null
    setLoop(null)
  }

  // Releasing the mouse closes the loop: what it touches is selected. Only
  // lines at full strength: the faint rest of the network is not caught.
  const finishLoop = (shift: boolean) => {
    const points = loopRef.current
    if (!points) return
    cancelLoop()
    skipClick.current = true
    setTimeout(() => (skipClick.current = false), 0)
    const map = mapRef.current
    if (!map) return
    const strong = lines.features.filter((f) => !f.properties.faint)
    const caught = linesInLoop(
      points,
      strong.map((feature) => ({
        id: feature.properties.id,
        paths: (feature.geometry.type === "LineString"
          ? [feature.geometry.coordinates]
          : feature.geometry.coordinates
        ).map((path) =>
          path.map((position): Point => {
            const at = map.project([position[0], position[1]])
            return [at.x, at.y]
          })
        ),
      }))
    )
    // Nothing caught changes nothing; the Lasso stays in hand to try again.
    if (caught.length === 0) return
    select(shift ? [...new Set([...selected, ...caught])] : caught)
    setClicked({ kind: "selection" })
    setTool("select")
  }
  const finishRef = useRef(finishLoop)
  useEffect(() => {
    finishRef.current = finishLoop
  })

  // V and L pick the tool; Esc drops a loop, then the card, then the bar,
  // then the Lasso. A release outside the map still ends the loop.
  const cardOpen = cardSection !== undefined
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return
      if (
        event.target instanceof Element &&
        event.target.closest("input, textarea, select, [contenteditable]")
      ) {
        return
      }
      if (event.key === "Escape") {
        if (loopRef.current) cancelLoop()
        else if (useStudio.getState().editing?.kind === "sections") return
        else if (cardOpen) setCardId(null)
        else if (barShown) dismissAgentBar()
        else setTool("select")
      } else if (event.key === "v" || event.key === "V") setTool("select")
      else if (event.key === "l" || event.key === "L") setTool("lasso")
    }
    const onMouseUp = (event: MouseEvent) => finishRef.current(event.shiftKey)
    window.addEventListener("keydown", onKeyDown)
    window.addEventListener("mouseup", onMouseUp)
    return () => {
      window.removeEventListener("keydown", onKeyDown)
      window.removeEventListener("mouseup", onMouseUp)
    }
  }, [barShown, cardOpen, dismissAgentBar, setTool])

  const onMouseDown = (event: MapMouseEvent) => {
    const { button, ctrlKey } = event.originalEvent
    if (tool !== "lasso" || picking || button !== 0 || ctrlKey) return
    event.preventDefault()
    loopRef.current = [[event.point.x, event.point.y]]
    setLoop(loopRef.current)
  }

  const onClick = (event: MapMouseEvent) => {
    const properties = event.features?.[0]?.properties
    const id = properties?.id ? String(properties.id) : null
    if (draft) {
      // A click adds a section or takes it off; one of the pipeline's own
      // is marked for removal, or kept. Empty map does nothing.
      const section = id ? network.sections.find((s) => s.id === id) : null
      if (section)
        togglePick(section.id, section.pipelineId === draft.pipelineId)
      return
    }
    if (skipClick.current || tool === "lasso") return
    // A click selects one section, marks it blue, opens its card and shows
    // it in Details. With Shift (or Cmd, Ctrl off a Mac) held it adds one,
    // or takes a selected one off.
    const action = mapClick({
      onSection: id !== null,
      addKey: holdsAddKey(event.originalEvent),
      empty: selected.size === 0,
    })
    if (action === "nothing") return
    if (action === "step-back" || id === null) {
      stepBack(groups.flatMap((g) => g.summary.sections.map((s) => s.id)))
      return
    }
    if (action === "select-one") {
      selectSection(id)
      setCardId(id)
      setClicked({ kind: "section", id })
      return
    }
    toggleSelected([id])
    const now = useStudio.getState().selection
    // Of several, the one just added is the one opened on the right.
    if (now.size > 1 && now.has(id)) focusSection(id)
    setClicked(
      now.size === 1
        ? { kind: "section", id: [...now][0] }
        : now.size > 1
          ? { kind: "selection" }
          : null
    )
  }

  const onMouseMove = (event: MapMouseEvent) => {
    const points = loopRef.current
    if (points) {
      const last = points[points.length - 1]
      const { x, y } = event.point
      if (Math.hypot(x - last[0], y - last[1]) >= 2) {
        loopRef.current = [...points, [x, y]]
        setLoop(loopRef.current)
      }
      return
    }
    const id = event.features?.[0]?.properties?.id
    setHoveredId(id ? String(id) : null)
    setPointer(id ? { x: event.point.x, y: event.point.y } : null)
  }

  // While picking, what the person is working on stands out: the pipeline's
  // own sections and the ones added; the rest of the network is dimmed, and
  // what will be taken out is faint red (B13; never dashed: that means
  // proposed).
  const focusFilter = useMemo(
    (): ExpressionSpecification => [
      "in",
      ["get", "id"],
      [
        "literal",
        draft
          ? [
              ...network.sections
                .filter((s) => s.pipelineId === draft.pipelineId)
                .map((s) => s.id),
              ...draft.add,
            ]
          : [],
      ],
    ],
    [draft, network]
  )
  const removedFilter = useMemo(
    (): ExpressionSpecification => [
      "in",
      ["get", "id"],
      ["literal", draft ? [...draft.remove] : []],
    ],
    [draft]
  )
  const lineOpacity: ExpressionSpecification | number = draft
    ? ["case", removedFilter, REMOVED_OPACITY, focusFilter, 1, 0.35]
    : 1
  const lineColor: ExpressionSpecification = [
    "case",
    removedFilter,
    colors.removed,
    ["get", "color"],
  ]
  const lineWidth: ExpressionSpecification = [
    "case",
    ["get", "placed"],
    LINE_WIDTH.placed,
    LINE_WIDTH.unplaced,
  ]
  const hoverLabel = (() => {
    if (!draft || !hoveredId || !pointer) return null
    const section = network.sections.find((s) => s.id === hoveredId)
    if (!section) return null
    const nameOf = (id: string | null) => {
      const p = network.pipelines.find((x) => x.id === id)
      return p ? pipelineLabel(p) : null
    }
    const own = section.pipelineId === draft.pipelineId
    const where = draft.add.includes(section.id)
      ? "Picked"
      : draft.remove.includes(section.id)
        ? "Will be removed"
        : section.pipelineId
          ? `In ${nameOf(section.pipelineId)}`
          : `In no ${w.line}`
    const click =
      draft.add.includes(section.id) || draft.remove.includes(section.id)
        ? "click to undo"
        : own
          ? "click to remove"
          : "click to add"
    return {
      section: [section.code, section.name].filter(Boolean).join(" · "),
      where,
      click,
      ...pointer,
    }
  })()

  if (failed) {
    throw new Error("The map could not load its style.")
  }

  const card = cardSection ? cardFacts(cardSection, network) : null

  return (
    <div ref={boxRef} className="absolute inset-0">
      {/* Right click on the map offers what is selected to the Agent. */}
      <AddToAgentMenu
        items={selection}
        changes={sectionChanges([...selected])}
        edit={
          selected.size > 0
            ? {
                name: "",
                count: selected.size,
                // On the map no row was clicked: one is Edit, several are
                // Edit selected (n) alone, never more than the menu says.
                ...(selected.size === 1
                  ? {
                      onEditOne: () =>
                        edit({
                          kind: "edit-sections",
                          sectionIds: [...selected],
                        }),
                    }
                  : {}),
                onEditAll: () =>
                  edit({ kind: "edit-sections", sectionIds: [...selected] }),
              }
            : undefined
        }
      >
        <div className="absolute inset-0">
          {/* On a Mac, Ctrl and click is a right click: the map must not
              open the menu then. */}
          <div
            className="absolute inset-0"
            onContextMenu={(event) => {
              if (event.ctrlKey) {
                event.stopPropagation()
                return
              }
              if (draft || tool === "lasso") return
              const action = mapRightClick({
                onSection: hoveredId !== null,
                selected: hoveredId !== null && selected.has(hoveredId),
              })
              if (action !== "select-then-menu" || hoveredId === null) return
              // The menu offers what is selected as it opens, so the line
              // pointed at is selected first and the menu opened again on it.
              event.preventDefault()
              event.stopPropagation()
              const { clientX, clientY } = event
              const target = event.currentTarget
              flushSync(() => selectSection(hoveredId))
              target.dispatchEvent(
                new MouseEvent("contextmenu", {
                  bubbles: true,
                  cancelable: true,
                  clientX,
                  clientY,
                })
              )
            }}
          >
            <MapGL
              ref={mapRef}
              mapboxAccessToken={token}
              mapStyle={MAP_STYLE}
              initialViewState={initialView}
              interactiveLayerIds={[HIT_LAYER]}
              cursor={
                tool === "lasso" ? "crosshair" : hoveredId ? "pointer" : "grab"
              }
              dragPan={tool !== "lasso"}
              boxZoom={false}
              onMouseDown={onMouseDown}
              logoPosition="bottom-left"
              attributionControl={false}
              // The map never turns or tilts: there is no north to reset.
              dragRotate={false}
              touchPitch={false}
              pitchWithRotate={false}
              trackResize={false}
              onLoad={(event) => {
                event.target.touchZoomRotate.disableRotation()
                solidStateBoundaries(event.target)
                report(event)
              }}
              onMoveEnd={report}
              onMove={(event) => {
                setCamera(event.viewState.zoom, [
                  event.viewState.longitude,
                  event.viewState.latitude,
                ])
              }}
              onClick={onClick}
              onMouseMove={onMouseMove}
              onMouseLeave={() => {
                setHoveredId(null)
                setPointer(null)
              }}
              onError={(event) => {
                console.error(event.error)
                if (!mapRef.current?.isStyleLoaded()) setFailed(true)
              }}
              style={{ width: "100%", height: "100%" }}
            >
              <Source id="sections" type="geojson" data={lines}>
                {/* A line pointed at, here or in a panel: a wide pale halo. */}
                <Layer
                  id="sections-pointed"
                  type="line"
                  filter={[
                    "in",
                    ["get", "id"],
                    [
                      "literal",
                      [...(pointedIds ?? []), pointedId ?? "", hoveredId ?? ""],
                    ],
                  ]}
                  layout={{ "line-cap": "round", "line-join": "round" }}
                  paint={{
                    "line-color": colors.selected,
                    "line-width": LINE_WIDTH.halo,
                    "line-opacity": HALO_OPACITY,
                  }}
                />
                <Layer
                  id="sections-faint"
                  type="line"
                  filter={["==", ["get", "faint"], true]}
                  layout={{ "line-join": "round", "line-cap": "round" }}
                  paint={{
                    "line-color": colors.faint,
                    "line-width": lineWidth,
                  }}
                />
                <Layer
                  id="sections-solid"
                  type="line"
                  filter={[
                    "all",
                    ["==", ["get", "faint"], false],
                    ["==", ["get", "unknown"], false],
                  ]}
                  layout={{ "line-join": "round", "line-cap": "round" }}
                  paint={{
                    "line-opacity": lineOpacity,
                    "line-color": lineColor,
                    "line-width": lineWidth,
                  }}
                />
                <Layer
                  id="sections-dotted"
                  type="line"
                  filter={[
                    "all",
                    ["==", ["get", "faint"], false],
                    ["==", ["get", "unknown"], true],
                  ]}
                  layout={{ "line-join": "round", "line-cap": "round" }}
                  paint={{
                    "line-opacity": lineOpacity,
                    "line-color": lineColor,
                    "line-width": lineWidth,
                    "line-dasharray": DOTTED,
                  }}
                />
                {/* A pipeline's name along its line, when Label is on. */}
                <Layer
                  id="sections-label"
                  type="symbol"
                  filter={["!=", ["get", "label"], ""]}
                  layout={{
                    "symbol-placement": "line",
                    "text-field": ["get", "label"],
                    "text-size": 11,
                    "text-font": ["DIN Pro Medium", "Arial Unicode MS Regular"],
                    "symbol-spacing": 320,
                  }}
                  paint={{
                    "text-color": ["get", "color"],
                    "text-halo-color": colors.halo,
                    "text-halo-width": 1.5,
                  }}
                />
                <Layer
                  id={HIT_LAYER}
                  type="line"
                  paint={{
                    "line-color": colors.line,
                    "line-width": 14,
                    "line-opacity": 0,
                  }}
                />
              </Source>

              <Source id="selected" type="geojson" data={selectedLines}>
                <Layer
                  id="sections-selected"
                  type="line"
                  layout={{ "line-cap": "round", "line-join": "round" }}
                  paint={{
                    "line-color": colors.selected,
                    "line-width": LINE_WIDTH.selected,
                  }}
                />
              </Source>

              <Source id="proposed" type="geojson" data={proposed}>
                <Layer
                  id="proposed-paths"
                  type="line"
                  paint={{
                    "line-color": colors.proposed,
                    "line-width": LINE_WIDTH.proposed,
                    "line-dasharray": DASHED,
                  }}
                />
              </Source>
            </MapGL>
          </div>
        </div>
      </AddToAgentMenu>

      {loop && loop.length > 1 && (
        <svg
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 size-full"
        >
          <polygon
            points={loop.map((p) => p.join(",")).join(" ")}
            className="fill-map-selected/10 stroke-map-selected"
            strokeWidth={1.5}
            strokeDasharray="4 3"
            strokeLinejoin="round"
          />
        </svg>
      )}

      {picking ? <PickingBar /> : <AgentBar />}
      {hoverLabel && <MapPickLabel {...hoverLabel} />}

      {/* The section card at the top right; closed, a tile brings it back. */}
      <div className="absolute top-3 right-3">
        {card && cardSection ? (
          <SectionCard
            title={card.title}
            facts={card.facts}
            onClose={() => setCardId(null)}
            onDock={() => {
              setClicked({ kind: "section", id: cardSection.id })
              regions.show("right")
              setCardId(null)
            }}
            onOpenPipeline={(id) => setClicked({ kind: "pipeline", id })}
          />
        ) : (
          only !== null &&
          !picking && (
            <MapTile tool="reopen the card" onClick={() => setCardId(only)} />
          )
        )}
      </div>

      <div className="pointer-events-none absolute bottom-9 left-3 flex flex-col items-start gap-2">
        <div className="pointer-events-auto flex flex-col gap-1.5">
          <MapTile tool="search a place" />
          <MapTile tool="measure" />
        </div>
        {/* One area of the Help tour. */}
        <div data-tour="layers" className="pointer-events-auto">
          <MapKey colours={keyColours} />
        </div>
        {zoom !== null && center !== null && (
          <ScaleBar metresPerPixel={metresPerPixel(zoom, center[1])} />
        )}
      </div>

      <div className="absolute right-3 bottom-16">
        <ZoomControl
          level={zoom}
          onZoomIn={() => mapRef.current?.zoomIn()}
          onZoomOut={() => mapRef.current?.zoomOut()}
        />
      </div>

      <div className="pointer-events-none absolute inset-x-3 bottom-3 flex justify-center">
        <div data-tour="tools" className="pointer-events-auto">
          <ToolBar tool={tool} onToolChange={setTool} />
        </div>
      </div>

      <div className="absolute right-3 bottom-1">
        <MapAttribution />
      </div>
    </div>
  )
}
