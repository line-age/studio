import { useMemo, type ReactElement } from "react"
import { Layer, Marker, Source } from "react-map-gl/mapbox"

import { isPlaced } from "@/data/derive"
import type { Geometry, Position } from "@/data/schema"

import { useStudioData } from "../studio-data"
import { useCamera } from "../studio-store"
import {
  halfways,
  linePoints,
  movedSections,
  pixelsInDegrees,
  samePoint,
  type PointRef,
} from "./geometry-edit"
import {
  sectionsToSave,
  shownEdit,
  useGeometrySession,
  type GeometrySession,
} from "./geometry-edit-session"
import { EarlierLines } from "./earlier-line"
import type { MapColors } from "./map-colors"
import { LINE_WIDTH } from "./map-line"
import { PointHandle } from "./point-handle"
import { FIRST_LINE_LAYER } from "./section-lines"
import type { GeometryEditActions } from "./use-geometry-edit"

export const SCAN_SOURCE = "edit-scan"

/** Two dots closer than this, in pixels, leave no room for one between. */
const ROOM_FOR_MIDPOINT = 40

const collection = (
  lines: readonly { geometry: Geometry; placed?: boolean }[]
) => ({
  type: "FeatureCollection" as const,
  features: lines.map(({ geometry, placed = true }) => ({
    type: "Feature" as const,
    geometry,
    properties: { placed },
  })),
})

const ROUND = { "line-cap": "round", "line-join": "round" } as const

/**
 * The geometry being edited, on the map: the scan it was traced from under
 * every line, the lines as saved in grey, the joined ones that move, the
 * line itself in blue, and its dots.
 */
export function GeometryEditLayers({
  colors,
  actions,
}: {
  colors: MapColors
  actions: GeometryEditActions
}) {
  const session = useGeometrySession((s) => s.session)
  return (
    session && <Layers session={session} colors={colors} actions={actions} />
  )
}

function Layers({
  session,
  colors,
  actions,
}: {
  session: GeometrySession
  colors: MapColors
  actions: GeometryEditActions
}) {
  const { sectionById } = useStudioData()
  const { map, mapTry, saved } = session
  const edit = shownEdit(session)
  const [edited, ...joined] = useMemo(() => movedSections(edit), [edit])
  const before = sectionsToSave(session, edit).flatMap(
    ({ id }) => saved.get(id) ?? []
  )
  const joinedLines = collection(
    joined.map(({ id, geometry }) => {
      const section = sectionById.get(id)
      return { geometry, placed: section ? isPlaced(section) : true }
    })
  )
  const { tiles, bounds, minzoom, maxzoom } = map.tiles
  return (
    <>
      <Source
        key={`${SCAN_SOURCE}-${mapTry}`}
        id={SCAN_SOURCE}
        type="raster"
        // Mapbox asks for tiles by whole address.
        tiles={[tiles.startsWith("/") ? window.location.origin + tiles : tiles]}
        tileSize={256}
        bounds={bounds}
        minzoom={minzoom}
        maxzoom={maxzoom}
      >
        <Layer
          id="edit-scan"
          type="raster"
          beforeId={FIRST_LINE_LAYER}
          paint={{ "raster-fade-duration": 150 }}
        />
      </Source>
      <EarlierLines id="edit-before" lines={before} colors={colors} />
      <Source id="edit-joined" type="geojson" data={joinedLines}>
        <Layer
          id="edit-joined"
          type="line"
          layout={ROUND}
          paint={{
            "line-color": colors.line,
            "line-width": [
              "case",
              ["get", "placed"],
              LINE_WIDTH.placed,
              LINE_WIDTH.unplaced,
            ],
          }}
        />
      </Source>
      <Source id="edit-line" type="geojson" data={collection([edited])}>
        <Layer
          id="edit-line"
          type="line"
          layout={ROUND}
          paint={{
            "line-color": colors.selected,
            "line-width": LINE_WIDTH.selected,
          }}
        />
      </Source>
      <Dots session={session} actions={actions} />
    </>
  )
}

function Dots({
  session,
  actions,
}: {
  session: GeometrySession
  actions: GeometryEditActions
}) {
  const zoom = useCamera((s) => s.zoom) ?? 0
  const focus = useGeometrySession((s) => s.focus)
  const edit = shownEdit(session)
  const parts = linePoints(edit)
  // None during a drag.
  const spots = session.dragged ? [] : halfways(edit)
  const inPart = (part: number) =>
    parts.length > 1 ? `, part ${part + 1}` : ""
  const wide = pixelsInDegrees(ROOM_FOR_MIDPOINT, zoom)
  const heldAt = heldPoint(session)
  return (
    <>
      {/* Under the points: where the two touch, the point is pressed. */}
      {spots
        .filter((spot) => spot.apart >= wide)
        .map(({ after, at }) => (
          <Dot key={`new-${after.part}-${after.index}`} at={at}>
            <PointHandle
              kind="midpoint"
              label={`Add a point between ${after.index + 1} and ${after.index + 2}${inPart(after.part)}`}
              onPress={(event) =>
                actions.press({ kind: "midpoint", after }, at, event)
              }
              onEnter={() => actions.add(after, at)}
            />
          </Dot>
        ))}
      {parts.flatMap((points, part) =>
        points.map((at, index) => {
          const point: PointRef = { part, index }
          const mine = focus && samePoint(focus, point)
          return (
            <Dot key={`${part}-${index}`} at={at}>
              <PointHandle
                kind="point"
                label={`Point ${index + 1} of ${points.length}${inPart(part)}`}
                held={samePoint(heldAt, point)}
                focus={mine ? focus.nonce : undefined}
                onPress={(event) =>
                  actions.press({ kind: "point", at: point }, at, event)
                }
                onArrow={(arrow, far) => actions.nudge(point, arrow, far)}
                onDelete={() => actions.remove(point)}
              />
            </Dot>
          )
        })
      )}
    </>
  )
}

/** The point being dragged: the one that is not where it was. */
function heldPoint({ edit, dragged }: GeometrySession): PointRef | null {
  if (!dragged) return null
  const before = linePoints(edit)
  const now = linePoints(dragged)
  for (const [part, points] of now.entries()) {
    const index = points.findIndex((at, i) => at !== before[part][i])
    if (index !== -1) return { part, index }
  }
  return null
}

function Dot({ at, children }: { at: Position; children: ReactElement }) {
  return (
    <Marker longitude={at[0]} latitude={at[1]} anchor="center">
      {children}
    </Marker>
  )
}
