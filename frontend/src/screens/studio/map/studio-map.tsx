import "mapbox-gl/dist/mapbox-gl.css"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import MapGL, { type MapMouseEvent, type MapRef } from "react-map-gl/mapbox"

import { unionBounds, type Bounds } from "@/data/derive"
import { cn } from "@/lib/utils"

import { useStudioData } from "../studio-data"
import { agentBarShown, useCamera, useStudio } from "../studio-store"
import { useLengthUnit } from "../units/length-unit-store"
import { useChatColouring } from "../use-chat-colouring"
import { EarlierLine } from "./earlier-line"
import { GeometryEditBar, GeometryEditNote } from "./geometry-edit-bar"
import { GeometryEditLayers } from "./geometry-edit-layers"
import { canRedo, canUndo } from "./geometry-edit"
import { canSave, useGeometrySession } from "./geometry-edit-session"
import { keepInView } from "./keep-in-view"
import type { Point } from "./lasso"
import { MapAttribution } from "./map-attribution"
import { solidStateBoundaries } from "./map-basemap"
import { readMapColors } from "./map-colors"
import { MAP_ARRIVE, MAP_GAP, MAP_SURFACE } from "./map-control"
import { MapKey } from "./map-key"
import { MAP_STYLE } from "./map-style"
import { MapTile } from "./map-tile"
import { measureWords } from "./measure"
import { MeasureLine } from "./measure-line"
import { sectionUnder } from "./nearest-line"
import { PickForAgentBar } from "./pick-for-agent-bar"
import { PlaceSearch } from "./place-search"
import type { Place } from "./places"
import { ProposedLines } from "./proposed-lines"
import { ScaleBar } from "./scale-bar"
import { HIT_LAYER, SectionLines } from "./section-lines"
import { AgentBar } from "./selection-bar"
import { ToolBar } from "./tool-bar"
import { useEditableSection } from "./traced-map"
import { useGeometryEdit, type GeometryEditActions } from "./use-geometry-edit"
import { useLasso } from "./use-lasso"
import { useMapKeys } from "./use-map-keys"
import { useMapStage, type Edges } from "./use-map-stage"
import { useMeasure } from "./use-measure"
import { usePickForAgent } from "./use-pick-for-agent"
import { useSectionLines } from "./use-section-lines"
import { useSelectClick } from "./use-select-click"
import { ZoomControl } from "./zoom-control"

/** How the map frames a selection it is asked to show. */
const FIT_OPTIONS = { padding: 96, maxZoom: 11 }
/** How long after a move a resize redoes it: a panel's slide, and some. */
const REFIT_WINDOW = 800

const uncovered = (padding: number, covered: Edges) =>
  covered.left || covered.right
    ? {
        padding: {
          top: padding,
          bottom: padding,
          left: padding + covered.left,
          right: padding + covered.right,
        },
        retainPadding: false,
      }
    : { padding }

const reducedMotion = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches

/** What one pixel covers on the ground: Mapbox's 512 pixel tiles. */
const metresPerPixel = (zoom: number, latitude: number) =>
  (40075016.686 * Math.cos((latitude * Math.PI) / 180)) / (512 * 2 ** zoom)

type Map = ReturnType<MapRef["getMap"]>

const cornersOf = ([west, south, east, north]: Bounds): [
  [number, number],
  [number, number],
] => [
  [west, south],
  [east, north],
]

function toBounds(map: MapRef): Bounds | null {
  const b = map.getBounds()
  return b ? [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()] : null
}

export function StudioMap({ token }: { token: string }) {
  const { everySection } = useStudioData()
  const mapRef = useRef<MapRef>(null)
  const [hoveredId, setHoveredId] = useState<string | null>(null)
  const [dragging, setDragging] = useState(false)
  const [mouseFocus, setMouseFocus] = useState(false)
  // Sections a row or a button elsewhere is about, lit while the pointer is on it.
  const pointedIds = useStudio((s) => s.pointedIds)
  const [failed, setFailed] = useState(false)

  const fit = useStudio((s) => s.fit)
  const lengthUnit = useLengthUnit()
  const tool = useStudio((s) => s.tool)
  const setTool = useStudio((s) => s.setTool)
  const zoom = useCamera((s) => s.zoom)
  const center = useCamera((s) => s.center)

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
        {
          ...uncovered(64, coveredRef.current),
          maxZoom: 12,
          duration,
        },
        { quiet: true }
      )
    } else {
      map.flyTo({ center: place.center, zoom: 12, duration }, { quiet: true })
    }
  }

  // The bar at the top of the map offers the Agent for the selection,
  // until it is put away (see AgentBar).
  const barShown = useStudio(agentBarShown)
  const dismissAgentBar = useStudio((s) => s.dismissAgentBar)
  const setView = useStudio((s) => s.setView)
  const setCamera = useCamera((s) => s.setCamera)

  const boxRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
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

  const onResize = useCallback((map: Map, box: HTMLElement) => {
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
      map.fitBounds(
        cornersOf(last.bounds),
        { ...FIT_OPTIONS, duration: 0 },
        { quiet: !last.follow }
      )
    }
  }, [])

  const onSlide = useCallback(
    (map: Map, box: HTMLElement, moved: number, covered: Edges) => {
      const last = lastFit.current
      const click = lastClick.current
      if (click && performance.now() - click.at < REFIT_WINDOW) {
        const now = map.project(click.place)
        const [x, y] = keepInView(
          [now.x - covered.left, now.y],
          [click.point[0] + moved, click.point[1]],
          { width: box.clientWidth, height: box.clientHeight }
        )
        if (Math.abs(x) > 0.5 || Math.abs(y) > 0.5)
          map.panBy([x, y], { duration: 200 }, { quiet: true })
      } else if (last && performance.now() - last.at < REFIT_WINDOW) {
        map.fitBounds(
          cornersOf(last.bounds),
          {
            ...FIT_OPTIONS,
            ...uncovered(FIT_OPTIONS.padding, covered),
            duration: 500,
          },
          { quiet: !last.follow }
        )
      }
    },
    []
  )
  const redoesMove = useCallback(
    () =>
      [lastClick.current, lastFit.current].some(
        (move) => move !== null && performance.now() - move.at < REFIT_WINDOW
      ),
    []
  )
  const coveredRef = useMapStage({
    boxRef,
    stageRef,
    mapRef,
    redoesMove,
    onResize,
    onSlide,
  })

  const colouring = useChatColouring()
  const lines = useSectionLines(colors, colouring)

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
        ...(fit.exact && { maxZoom: 22 }),
        ...uncovered(fit.exact ? 0 : FIT_OPTIONS.padding, coveredRef.current),
        duration: reducedMotion() ? 0 : 500,
      },
      // Read back in report(): a quiet move does not change the list.
      { quiet: !fit.follow }
    )
  }, [fit, coveredRef])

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

  // The map's modes, each with its own clicks and moves (Select, and
  // `use-lasso.ts`, `use-measure.ts`, `use-pick-for-agent.ts`).
  const lasso = useLasso(mapRef, lines)
  const measure = useMeasure()
  const picking = usePickForAgent()
  const selectClick = useSelectClick((event) => {
    lastClick.current = {
      place: [event.lngLat.lng, event.lngLat.lat],
      point: [event.point.x, event.point.y],
      at: performance.now(),
    }
  })

  const geometryEdit = useGeometryEdit(mapRef, () => {
    setSearching(false)
    measure.clear()
  })
  const editable = useEditableSection()
  const editGeometry = (fromKeyboard = false) => {
    if (editable) void geometryEdit.start(editable, fromKeyboard)
  }
  const movingSections = useGeometrySession((s) => s.session?.edit.moving)
  const editing = useMemo(
    () => (movingSections ? new Set(movingSections.map((s) => s.id)) : null),
    [movingSections]
  )

  useMapKeys({
    toolKeys: !geometryEdit.on,
    onEnter: measure.end,
    // The first that is open closes, and Esc does no more.
    escOrder: [
      lasso.drop,
      geometryEdit.dropDrag,
      picking.end,
      () => {
        if (!searching) return false
        setSearching(false)
        return true
      },
      measure.clear,
      geometryEdit.cancel,
    ],
    escLast: [
      () => {
        if (!barShown) return false
        dismissAgentBar()
        return true
      },
      () => {
        setTool("select")
        return true
      },
    ],
  })

  const onMouseDown = (event: MapMouseEvent) => {
    lastClick.current = null
    // A dot is dragged, not the map under it.
    if (geometryEdit.onDot(event)) event.preventDefault()
    else lasso.start(event)
  }

  // One mode answers a click: the first here that is on.
  const onClick = (event: MapMouseEvent) => {
    if (geometryEdit.onDot(event)) return
    if (measure.click(event)) return
    if (lasso.justReleased()) return
    const id = sectionUnder(event)
    if (picking.on) picking.pick(id)
    else if (geometryEdit.on) geometryEdit.click(event)
    else if (tool !== "lasso") selectClick(event, id)
  }

  const onMouseMove = (event: MapMouseEvent) => {
    measure.follow(event)
    if (!lasso.draw(event)) setHoveredId(sectionUnder(event))
  }

  const clickPicks =
    !dragging &&
    !measure.running &&
    (picking.on || (tool !== "lasso" && !geometryEdit.on))
  const litId = clickPicks ? hoveredId : null
  const { pickedIds } = picking
  const litIds = useMemo(() => {
    const ids = new Set([...(pointedIds ?? []), ...pickedIds])
    if (litId) ids.add(litId)
    return ids
  }, [pointedIds, pickedIds, litId])

  if (failed) {
    throw new Error("The map could not load its style.")
  }

  return (
    <div ref={boxRef} className="@container/map absolute inset-0">
      {/* No right-click menu: a section's changes are in Details. */}
      <div
        ref={stageRef}
        className={cn(
          "absolute inset-0 [&_.mapboxgl-ctrl-bottom-left]:left-(--map-covered-left)",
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
            tool === "lasso" || measure.running
              ? "crosshair"
              : dragging
                ? "grabbing"
                : litId
                  ? "pointer"
                  : "grab"
          }
          // While measuring, a double click ends the line, not a zoom.
          doubleClickZoom={!measure.running}
          onDblClick={(event) => {
            if (geometryEdit.onDot(event)) event.preventDefault()
            else measure.end()
          }}
          onTouchStart={(event) => {
            if (geometryEdit.onDot(event)) event.preventDefault()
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
          {/* In the order they are drawn, the first under the rest. */}
          <SectionLines
            lines={lines}
            litIds={litIds}
            colors={colors}
            editing={editing}
            colouring={colouring}
          />
          <EarlierLine colors={colors} />
          <GeometryEditLayers colors={colors} actions={geometryEdit} />
          {measure.line && (
            <MeasureLine
              measure={measure.line}
              pointer={measure.pointer}
              colors={colors}
            />
          )}
          <ProposedLines colors={colors} />
        </MapGL>
      </div>

      {lasso.loop && lasso.loop.length > 1 && (
        <svg
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 size-full"
        >
          <polygon
            points={lasso.loop.map((p) => p.join(",")).join(" ")}
            className="fill-map-selected/10 stroke-map-selected"
            strokeWidth={1.5}
            strokeDasharray="4 3"
            strokeLinejoin="round"
          />
        </svg>
      )}

      {picking.on ? (
        <PickForAgentBar count={picking.count} />
      ) : geometryEdit.on ? (
        <EditNote />
      ) : (
        <AgentBar
          onEditGeometry={editable ? () => editGeometry() : undefined}
        />
      )}

      {/* Every control on the map shares one size system and one inset
          (`map-control.ts`): 12 from the sides. The tiles stand at the top
          right (the owner, 2026-12-13); what a tile opens stands to its
          left, so nothing in the column moves. */}
      <div
        data-glide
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
            on={measure.line !== null}
            onClick={measure.toggle}
          />
          {measure.line && (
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
                {measureWords(measure.line, measure.pointer, lengthUnit)}
              </span>
              <span className="type-meta text-muted-foreground">
                {measure.line.done
                  ? "Press Measure again to clear it"
                  : "Double click or Enter ends it; Esc cancels"}
              </span>
            </div>
          )}
        </div>
        {/* One area of the Help tour. */}
        <div data-tour="layers">
          <MapKey
            colours={colouring?.legend}
            onRemoveColours={() => useStudio.setState({ chatColour: null })}
          />
        </div>
      </div>

      {/* The credits line along the foot: Mapbox's logo (bottom left, drawn
          by Mapbox), the scale beside it, the attribution at the right. */}
      {zoom !== null && center !== null && (
        <div
          data-glide
          className="pointer-events-none absolute bottom-20.5 left-3 @xl/map:bottom-9 @3xl/map:bottom-2 @3xl/map:left-27"
        >
          <ScaleBar
            metresPerPixel={metresPerPixel(zoom, center[1])}
            unit={lengthUnit}
          />
        </div>
      )}

      <div data-glide className="absolute right-3 bottom-9">
        <ZoomControl
          level={zoom}
          onZoomIn={() => mapRef.current?.zoomIn()}
          onZoomOut={() => mapRef.current?.zoomOut()}
        />
      </div>

      <div className="pointer-events-none absolute inset-x-3 bottom-9 flex justify-center @xl/map:bottom-3">
        <div data-tour="tools" data-glide className="pointer-events-auto">
          {geometryEdit.on ? (
            <EditBar actions={geometryEdit} />
          ) : (
            <ToolBar
              tool={tool}
              onToolChange={setTool}
              onEditGeometry={editable ? editGeometry : undefined}
            />
          )}
        </div>
      </div>

      <div data-glide className="absolute right-1 bottom-1">
        <MapAttribution />
      </div>
    </div>
  )
}

function EditNote() {
  return <GeometryEditNote note={useGeometrySession((s) => s.note)} />
}

function EditBar({ actions }: { actions: GeometryEditActions }) {
  const session = useGeometrySession((s) => s.session)
  if (!session) return null
  const { edit, saving } = session
  return (
    <GeometryEditBar
      onUndo={canUndo(edit) ? actions.undo : undefined}
      onRedo={canRedo(edit) ? actions.redo : undefined}
      onCancel={actions.cancel}
      onSave={canSave(session) ? () => void actions.save() : undefined}
      saving={saving}
    />
  )
}
