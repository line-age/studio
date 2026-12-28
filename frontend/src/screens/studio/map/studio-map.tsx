import "mapbox-gl/dist/mapbox-gl.css"

import type { ExpressionSpecification } from "mapbox-gl"

import { useEffect, useMemo, useRef, useState } from "react"
import MapGL, {
  Layer,
  Source,
  type MapMouseEvent,
  type MapRef,
} from "react-map-gl/mapbox"

import { pipelineLabel, unionBounds, type Bounds } from "@/data/derive"
import { useSectionDetail } from "@/data/detail-store"
import { proposedEndsFor } from "@/data/evidence"
import { cn } from "@/lib/utils"

import { useCriteria, useStudioData } from "../studio-data"
import {
  agentBarShown,
  factInDetails,
  useCamera,
  useStudio,
} from "../studio-store"
import { useLengthUnit } from "../units/length-unit-store"
import { holdsAddKey, mapClick } from "./click-selection"
import { keepInView } from "./keep-in-view"
import { linesInLoop, type Point } from "./lasso"
import { MapAttribution } from "./map-attribution"
import { MAP_ARRIVE, MAP_GAP, MAP_SURFACE } from "./map-control"
import { solidStateBoundaries } from "./map-basemap"
import { readMapColors } from "./map-colors"
import { MapKey } from "./map-key"
import {
  addPoint,
  endMeasure,
  measuredPath,
  measureWords,
  startMeasure,
  type LngLat,
  type Measure,
} from "./measure"
import { useChatColouring } from "../use-chat-colouring"
import { usePipelineStyles } from "./pipeline-style"
import { LINE_WIDTH } from "./map-line"
import { MAP_STYLE } from "./map-style"
import { nearestLine } from "./nearest-line"
import { MapTile } from "./map-tile"
import { PlaceSearch } from "./place-search"
import type { Place } from "./places"
import { ScaleBar } from "./scale-bar"
import {
  sectionFeatures,
  selectedFeatures,
  type LineLook,
  type SectionFeature,
} from "./section-features"
import { AgentBar } from "./selection-bar"
import { PickForAgentBar } from "./pick-for-agent-bar"
import { useAttachedToQuestion, useSectionIdsOf } from "../add-to-agent"
import { escapesUsed, useAgentActivity } from "../agent-activity"
import { ToolBar } from "./tool-bar"
import { ZoomControl } from "./zoom-control"

const HIT_LAYER = "sections-hit"

const NO_ENDS: never[] = []
/** How the map frames a selection it is asked to show. */
const FIT_OPTIONS = { padding: 96, maxZoom: 11 }
/** How long after a move a resize redoes it: a panel's slide, and some. */
const REFIT_WINDOW = 800

/** Dash patterns are in units of the line width. Dotted needs round caps. */
const DASHED = [3, 3]
const DOTTED = [0.1, 2.5]
/** The halo under a line pointed at: pale (MapLine "Pointed at"). */
const HALO_OPACITY = 0.25
/** A selected dotted line's colour between its dots, so it reads from afar. */
const SELECTED_TINT = 0.45
const FAR_ZOOM = 4
const FAR_SCALE = 0.5
const FULL_WIDTH_ZOOM = 7

type Feature = SectionFeature

type LineGeometry =
  | { type: "LineString"; coordinates: number[][] }
  | { type: "MultiLineString"; coordinates: number[][][] }

const screenPaths = (
  geometry: LineGeometry,
  project: (position: [number, number]) => { x: number; y: number }
): Point[][] =>
  (geometry.type === "LineString"
    ? [geometry.coordinates]
    : geometry.coordinates
  ).map((path) =>
    path.map((position): Point => {
      const at = project([position[0], position[1]])
      return [at.x, at.y]
    })
  )

function sectionUnder(event: MapMouseEvent): string | null {
  const found = (event.features ?? []).flatMap(({ geometry, properties }) =>
    properties?.id ? [{ geometry, id: String(properties.id), properties }] : []
  )
  if (new Set(found.map((f) => f.id)).size < 2) return found.at(0)?.id ?? null
  return nearestLine(
    [event.point.x, event.point.y],
    found.flatMap(({ geometry, id, properties }) =>
      geometry.type === "LineString" || geometry.type === "MultiLineString"
        ? [
            {
              id,
              faint: properties.faint === true,
              paths: screenPaths(geometry, (at) => event.target.project(at)),
            },
          ]
        : []
    )
  )
}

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
  const { network, everySection, shows } = useStudioData()
  const mapRef = useRef<MapRef>(null)
  const [hoveredId, setHoveredId] = useState<string | null>(null)
  const [dragging, setDragging] = useState(false)
  const [mouseFocus, setMouseFocus] = useState(false)
  // Sections a row or a button elsewhere is about, lit while the pointer is on it.
  const pointedIds = useStudio((s) => s.pointedIds)
  const [failed, setFailed] = useState(false)

  const criteria = useCriteria()
  const selected = useStudio((s) => s.selection)
  const openFact = useStudio(factInDetails)
  const fit = useStudio((s) => s.fit)
  const selectSection = useStudio((s) => s.selectSection)
  const toggleSelected = useStudio((s) => s.toggleSelected)
  const lengthUnit = useLengthUnit()
  const focusSection = useStudio((s) => s.focusSection)
  const select = useStudio((s) => s.select)
  const setClicked = useStudio((s) => s.setClicked)
  const setRightTab = useStudio((s) => s.setRightTab)
  const tool = useStudio((s) => s.tool)
  const setTool = useStudio((s) => s.setTool)
  const zoom = useCamera((s) => s.zoom)
  const center = useCamera((s) => s.center)

  // A measurement on the map (Measure tile), and where the pointer is.
  const [measure, setMeasure] = useState<Measure | null>(null)
  const [pointer, setPointer] = useState<LngLat | null>(null)
  const measuring = measure !== null && !measure.done

  // The place search beside its tile, open or not.
  const [searching, setSearching] = useState(false)
  /** A place picked in the search: the map goes there, quietly. */
  const goToPlace = (place: Place) => {
    setSearching(false)
    const map = mapRef.current
    if (!map) return
    const duration = reducedMotion() ? 0 : 800
    // Quiet, read back in report(): going to a place changes neither the
    // list nor the selection.
    if (place.bbox) {
      const [west, south, east, north] = place.bbox
      map.fitBounds(
        [
          [west, south],
          [east, north],
        ],
        { padding: 64, maxZoom: 12, duration },
        { quiet: true }
      )
    } else {
      map.flyTo({ center: place.center, zoom: 12, duration }, { quiet: true })
    }
  }

  // The loop being drawn with the Lasso, in screen pixels.
  const [loop, setLoop] = useState<Point[] | null>(null)
  const loopRef = useRef<Point[] | null>(null)
  // The bar at the top of the map offers the Agent for the selection,
  // until it is put away (see AgentBar).
  const barShown = useStudio(agentBarShown)
  const dismissAgentBar = useStudio((s) => s.dismissAgentBar)
  const agentPicking = useStudio((s) => s.agentPicking)
  const pickForAgent = useStudio((s) => s.pickForAgent)
  const onQuestion = useSectionIdsOf(useAttachedToQuestion())
  // While picking, the sections on the question wear the pointed halo, so a
  // person sees what a click has put on it.
  const pickedIds = useMemo(
    () => (agentPicking ? onQuestion : []),
    [agentPicking, onQuestion]
  )
  // A click can follow the release that ends a loop; it must not select.
  const skipClick = useRef(false)
  const setView = useStudio((s) => s.setView)
  const setCamera = useCamera((s) => s.setCamera)

  const boxRef = useRef<HTMLDivElement>(null)
  /** The last move asked for, so a resize right after can redo it. */
  const lastFit = useRef<{
    bounds: Bounds
    follow: boolean
    at: number
  } | null>(null)
  const lastClick = useRef<{
    place: [number, number]
    point: Point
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
      const click = lastClick.current
      if (click && performance.now() - click.at < REFIT_WINDOW) {
        const now = map.project(click.place)
        map.panBy(
          [
            ...keepInView([now.x, now.y], click.point, {
              width: box.clientWidth,
              height: box.clientHeight,
            }),
          ],
          { duration: 0 },
          { quiet: true }
        )
      } else if (last && performance.now() - last.at < REFIT_WINDOW) {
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
  // The chat's colours win over a pipeline's own while they are on (KTD9).
  const colouring = useChatColouring()
  const look = useMemo(() => {
    const names = new Map(
      network.pipelines.map((p) => [p.id, pipelineLabel(p)])
    )
    return (section: { id: string; pipelineId: string | null }): LineLook => {
      const style = section.pipelineId ? styles[section.pipelineId] : undefined
      const chat = colouring?.colourOf.get(section.id)
      return {
        faint: colouring?.faint(section.id) ?? false,
        color: chat ? colors.series[chat] : (style?.color ?? colors.line),
        // The chat's labels win over a pipeline's name while they are on.
        label: colouring?.labelOf
          ? colouring.labelOf(section.id)
          : style?.label && section.pipelineId
            ? (names.get(section.pipelineId) ?? "")
            : "",
      }
    }
  }, [colors, styles, network, colouring])

  // Every section that passes the filters: what the left list chose at full
  // strength, the rest faint. A hidden pipeline is not drawn; it stays listed.
  const hidden = useStudio((s) => s.hiddenPipelines)
  const lines = useMemo(
    () =>
      collection(
        sectionFeatures({
          every: everySection,
          shows,
          criteria,
          hidden,
          look,
        })
      ),
    [everySection, shows, criteria, hidden, look]
  )

  // A selected line keeps its own look over a band in the selection's blue, so
  // its colour, weight and dots can still be told (the owner, 2026-12-27).
  const selectedLines = useMemo(
    () =>
      collection(
        selectedFeatures({
          every: everySection,
          selected: new Set(selected),
          rule: criteria.rule,
          look,
        })
      ),
    [everySection, selected, criteria.rule, look]
  )

  // The lines traced as gone behind the proposal being read: an end on Last
  // seen, a cut on Geometry. Drawn only while that claim is open.
  const readingSection = useMemo(
    () => network.sections.find((s) => s.id === openFact?.sectionId),
    [network, openFact]
  )
  // Their routes come with the section's detail, read when it was opened.
  const readingDetail = useSectionDetail(readingSection).detail
  const readingEnds = useMemo(() => {
    if (!readingSection || !openFact || !readingDetail) return NO_ENDS
    const ends = proposedEndsFor(
      { ...readingSection, proposedEnds: readingDetail.proposedEnds },
      openFact.attribute
    ).flatMap((end) =>
      end.geometry ? [{ ...end, geometry: end.geometry }] : []
    )
    return ends.length > 0 ? ends : NO_ENDS
  }, [readingSection, openFact, readingDetail])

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
    lastClick.current = null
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
        paths: screenPaths(feature.geometry, (at) => map.project(at)),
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

  // V and L pick the tool; Esc drops a loop, then the place search, then
  // a measurement, then stops the Agent (its panel does it), then the bar,
  // then the Lasso. A release outside the map still ends the loop.
  const measureOn = measure !== null
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return
      if (
        event.target instanceof Element &&
        event.target.closest("input, textarea, select, [contenteditable]")
      ) {
        return
      }
      if (event.key === "Enter" && measuring) {
        // Enter ends the line, and does not also press the focused tile.
        event.preventDefault()
        setMeasure((m) => (m ? endMeasure(m) : m))
      } else if (event.key === "Escape") {
        const s = useStudio.getState()
        const inHand =
          loopRef.current || s.agentPicking || searching || measureOn
        // An answer going on is stopped before the bar or the Lasso goes.
        if (!inHand && useAgentActivity.getState().activity !== "idle") return
        if (inHand) escapesUsed.add(event)
        if (loopRef.current) cancelLoop()
        else if (s.agentPicking) s.setAgentPicking(false)
        else if (searching) setSearching(false)
        else if (measureOn) setMeasure(null)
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
  }, [barShown, dismissAgentBar, setTool, measuring, measureOn, searching])

  const onMouseDown = (event: MapMouseEvent) => {
    lastClick.current = null
    const { button, ctrlKey } = event.originalEvent
    if (tool !== "lasso" || button !== 0 || ctrlKey) return
    event.preventDefault()
    loopRef.current = [[event.point.x, event.point.y]]
    setLoop(loopRef.current)
  }

  const onClick = (event: MapMouseEvent) => {
    const id = sectionUnder(event)
    if (measuring) {
      setMeasure(addPoint(measure, [event.lngLat.lng, event.lngLat.lat]))
      return
    }
    if (skipClick.current) return
    // Picking for the question: a section goes on it or comes off; the
    // selection stays as it was, whatever tool is in hand.
    if (agentPicking) {
      const row = id
        ? everySection.find((r) => r.sections.some((s) => s.id === id))
        : undefined
      const pipelineId = network.sections.find((s) => s.id === id)?.pipelineId
      if (id && pipelineId)
        pickForAgent(id, {
          id: pipelineId,
          sectionIds: network.sections
            .filter((s) => s.pipelineId === pipelineId)
            .map((s) => s.id),
        })
      else if (id && row)
        pickForAgent(id, {
          id: row.id,
          sectionIds: row.sections.map((s) => s.id),
        })
      return
    }
    if (tool === "lasso") return
    // A click selects one section, marks it blue and opens it in Details in
    // the right panel, open or not (the owner, 2026-12-13: the section card
    // is not used for now). With Shift (or Cmd, Ctrl off a Mac) held it adds
    // one, or takes a selected one off.
    const action = mapClick({
      onSection: id !== null,
      addKey: holdsAddKey(event.originalEvent),
      empty: selected.size === 0,
    })
    if (action === "nothing") return
    if (action === "clear" || id === null) {
      select([])
      return
    }
    lastClick.current = {
      place: [event.lngLat.lng, event.lngLat.lat],
      point: [event.point.x, event.point.y],
      at: performance.now(),
    }
    if (action === "select-one") {
      selectSection(id)
      setRightTab("details")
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
    if (measuring) setPointer([event.lngLat.lng, event.lngLat.lat])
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
    setHoveredId(sectionUnder(event))
  }

  const clickPicks =
    !dragging && !measuring && (agentPicking || tool !== "lasso")
  const litId = clickPicks ? hoveredId : null
  const pointedLines = useMemo(() => {
    const ids = new Set([...(pointedIds ?? []), ...pickedIds])
    if (litId) ids.add(litId)
    return collection(
      ids.size === 0
        ? []
        : lines.features.filter((f) => ids.has(f.properties.id))
    )
  }, [lines, pointedIds, pickedIds, litId])

  const widthWith = (extra: number): ExpressionSpecification => {
    const widthAt = (scale: number): ExpressionSpecification => [
      "case",
      ["get", "placed"],
      LINE_WIDTH.placed * scale + extra,
      LINE_WIDTH.unplaced * scale + extra,
    ]
    return [
      "interpolate",
      ["linear"],
      ["zoom"],
      FAR_ZOOM,
      widthAt(FAR_SCALE),
      FULL_WIDTH_ZOOM,
      widthAt(1),
    ]
  }
  const lineWidth = widthWith(0)

  if (failed) {
    throw new Error("The map could not load its style.")
  }

  return (
    <div ref={boxRef} className="@container/map absolute inset-0">
      {/* No right-click menu: a section's changes are in Details. */}
      <div
        className={cn(
          "absolute inset-0",
          mouseFocus && "[&_.mapboxgl-canvas]:outline-none"
        )}
        onPointerDown={() => setMouseFocus(true)}
        onBlur={() => setMouseFocus(false)}
      >
        <MapGL
          ref={mapRef}
          mapboxAccessToken={token}
          mapStyle={MAP_STYLE}
          initialViewState={initialView}
          interactiveLayerIds={[HIT_LAYER]}
          cursor={
            tool === "lasso" || measuring
              ? "crosshair"
              : dragging
                ? "grabbing"
                : litId
                  ? "pointer"
                  : "grab"
          }
          // While measuring, a double click ends the line, not a zoom.
          doubleClickZoom={!measuring}
          onDblClick={() => {
            if (measuring) setMeasure(endMeasure(measure))
          }}
          dragPan={tool !== "lasso"}
          boxZoom={false}
          onMouseDown={onMouseDown}
          onDragStart={() => setDragging(true)}
          onDragEnd={() => setDragging(false)}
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
          }}
          onError={(event) => {
            console.error(event.error)
            if (!mapRef.current?.isStyleLoaded()) setFailed(true)
          }}
          style={{ width: "100%", height: "100%" }}
        >
          {/* A line pointed at, here or in a panel, or picked for the
              question: a wide pale halo, under every line. */}
          <Source id="pointed" type="geojson" data={pointedLines}>
            <Layer
              id="sections-pointed"
              type="line"
              layout={{ "line-cap": "round", "line-join": "round" }}
              paint={{
                "line-color": colors.selected,
                "line-width": LINE_WIDTH.halo,
                "line-opacity": HALO_OPACITY,
              }}
            />
          </Source>

          <Source id="sections" type="geojson" data={lines}>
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
                "line-opacity": 1,
                "line-color": ["get", "color"],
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
                "line-opacity": 1,
                "line-color": ["get", "color"],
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
                "text-anchor": "bottom",
                "text-offset": [0, -0.35],
              }}
              paint={{
                "text-color": colors.line,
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
              id="sections-selected-band"
              type="line"
              layout={{ "line-cap": "round", "line-join": "round" }}
              paint={{
                "line-color": colors.selected,
                "line-width": widthWith(LINE_WIDTH.selectedBand),
              }}
            />
            <Layer
              id="sections-selected-gap"
              type="line"
              layout={{ "line-cap": "round", "line-join": "round" }}
              paint={{
                "line-color": colors.halo,
                "line-width": widthWith(LINE_WIDTH.selectedGap),
              }}
            />
            <Layer
              id="sections-selected-tint"
              type="line"
              filter={["==", ["get", "unknown"], true]}
              layout={{ "line-cap": "round", "line-join": "round" }}
              paint={{
                "line-color": ["get", "color"],
                "line-width": lineWidth,
                "line-opacity": SELECTED_TINT,
              }}
            />
            <Layer
              id="sections-selected-solid"
              type="line"
              filter={["==", ["get", "unknown"], false]}
              layout={{ "line-cap": "round", "line-join": "round" }}
              paint={{
                "line-color": ["get", "color"],
                "line-width": lineWidth,
              }}
            />
            <Layer
              id="sections-selected-dotted"
              type="line"
              filter={["==", ["get", "unknown"], true]}
              layout={{ "line-cap": "round", "line-join": "round" }}
              paint={{
                "line-color": ["get", "color"],
                "line-width": lineWidth,
                "line-dasharray": DOTTED,
              }}
            />
          </Source>

          {measure && (
            <Source
              id="measure"
              type="geojson"
              data={{
                type: "FeatureCollection",
                features: [
                  {
                    type: "Feature",
                    properties: {},
                    geometry: {
                      type: "LineString",
                      coordinates: measuredPath(measure, pointer),
                    },
                  },
                  ...measure.points.map((point) => ({
                    type: "Feature" as const,
                    properties: {},
                    geometry: { type: "Point" as const, coordinates: point },
                  })),
                ],
              }}
            >
              <Layer
                id="measure-line"
                type="line"
                filter={["==", ["geometry-type"], "LineString"]}
                layout={{ "line-cap": "round", "line-join": "round" }}
                paint={{ "line-color": colors.line, "line-width": 2 }}
              />
              <Layer
                id="measure-points"
                type="circle"
                filter={["==", ["geometry-type"], "Point"]}
                paint={{
                  "circle-radius": 3.5,
                  "circle-color": colors.halo,
                  "circle-stroke-color": colors.line,
                  "circle-stroke-width": 2,
                }}
              />
            </Source>
          )}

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

      {agentPicking ? (
        <PickForAgentBar count={onQuestion.length} />
      ) : (
        <AgentBar />
      )}

      {/* Every control on the map shares one size system and one inset
          (`map-control.ts`): 12 from the sides. The tiles stand at the top
          right (the owner, 2026-12-13); what a tile opens stands to its
          left, so nothing in the column moves. */}
      <div
        className={cn(
          MAP_GAP,
          "pointer-events-none absolute top-3 right-3 flex flex-col items-end *:pointer-events-auto"
        )}
      >
        <div className="relative">
          <MapTile
            tool="search a place"
            on={searching}
            expanded={searching}
            onClick={() => setSearching((open) => !open)}
          />
          {searching && (
            <div className="absolute top-0 right-full z-10 mr-1.5">
              <PlaceSearch
                token={token}
                near={() => {
                  const at = mapRef.current?.getCenter()
                  return { center: at ? [at.lng, at.lat] : [0, 0] }
                }}
                onPick={goToPlace}
                onClose={() => setSearching(false)}
              />
            </div>
          )}
        </div>
        <div className="relative">
          <MapTile
            tool="measure"
            on={measureOn}
            onClick={() => {
              setPointer(null)
              setMeasure(measureOn ? null : startMeasure())
            }}
          />
          {measure && (
            <div
              role="status"
              aria-label="Measurement"
              className={cn(
                MAP_SURFACE,
                MAP_ARRIVE,
                "absolute top-0 right-full mr-1.5 flex w-max origin-top-right flex-col px-2.5 py-1.5"
              )}
            >
              <span className="type-label-strong text-strong-foreground">
                {measureWords(measure, pointer, lengthUnit)}
              </span>
              <span className="type-meta text-muted-foreground">
                {measure.done
                  ? "Press Measure again to clear it"
                  : "Double click or Enter ends it; Esc cancels"}
              </span>
            </div>
          )}
        </div>
        {/* One area of the Help tour. */}
        <div data-tour="layers">
          <MapKey colours={colouring?.legend} />
        </div>
      </div>

      {/* The credits line along the foot: Mapbox's logo (bottom left, drawn
          by Mapbox), the scale beside it, the attribution at the right. */}
      {zoom !== null && center !== null && (
        <div className="pointer-events-none absolute bottom-20.5 left-3 @xl/map:bottom-9 @3xl/map:bottom-2 @3xl/map:left-27">
          <ScaleBar
            metresPerPixel={metresPerPixel(zoom, center[1])}
            unit={lengthUnit}
          />
        </div>
      )}

      <div className="absolute right-3 bottom-9">
        <ZoomControl
          level={zoom}
          onZoomIn={() => mapRef.current?.zoomIn()}
          onZoomOut={() => mapRef.current?.zoomOut()}
        />
      </div>

      <div className="pointer-events-none absolute inset-x-3 bottom-9 flex justify-center @xl/map:bottom-3">
        <div data-tour="tools" className="pointer-events-auto">
          <ToolBar tool={tool} onToolChange={setTool} />
        </div>
      </div>

      <div className="absolute right-1 bottom-1">
        <MapAttribution />
      </div>
    </div>
  )
}
