import type { ExpressionSpecification } from "mapbox-gl"
import { useMemo } from "react"
import { Layer, Source } from "react-map-gl/mapbox"

import type { Colouring } from "../chat-colours"
import { useStudioData } from "../studio-data"
import { useStudio } from "../studio-store"
import type { MapColors } from "./map-colors"
import { LINE_WIDTH } from "./map-line"
import type { SectionFeature } from "./section-features"

/** The layer a click and the pointer are read from: wider than any line. */
export const HIT_LAYER = "sections-hit"
/** The lowest layer here: what goes under every line names it. */
export const FIRST_LINE_LAYER = "sections-pointed"

/** Dotted, in units of the line width. It needs round caps. */
const DOTTED = [0.1, 2.5]
/** The halo under a line pointed at: pale (MapLine "Pointed at"). */
const HALO_OPACITY = 0.25
const FAR_ZOOM = 4
const FAR_SCALE = 0.5
const FULL_WIDTH_ZOOM = 7

const widthAt = (scale: number): ExpressionSpecification => [
  "case",
  ["get", "placed"],
  LINE_WIDTH.placed * scale,
  LINE_WIDTH.unplaced * scale,
]
const LINE_WIDTH_BY_ZOOM: ExpressionSpecification = [
  "interpolate",
  ["linear"],
  ["zoom"],
  FAR_ZOOM,
  widthAt(FAR_SCALE),
  FULL_WIDTH_ZOOM,
  widthAt(1),
]

const collection = <T,>(features: T[]) => ({
  type: "FeatureCollection" as const,
  features,
})

/**
 * The sections on the map: the halo of the ones pointed at, every line, and
 * the selected ones over them, in that order. Each is its own source, so
 * pointing and selecting leave the big one alone.
 */
export function SectionLines({
  lines,
  litIds,
  colors,
  colouring,
  editing,
}: {
  lines: SectionFeature[]
  /** Sections whose line wears the halo; one that is not drawn has none. */
  litIds: ReadonlySet<string>
  colors: MapColors
  /** The chat's colours, while they are on. */
  colouring: Colouring | null
  /**
   * The sections whose geometry is being edited, drawn by the edit and not
   * here; the rest are faint meanwhile. Null while none is.
   */
  editing: ReadonlySet<string> | null
}) {
  const { network } = useStudioData()
  const selected = useStudio((s) => s.selection)

  const sections = useMemo(
    () =>
      collection(
        editing
          ? lines
              .filter((f) => !editing.has(f.properties.id))
              .map((f) => ({
                ...f,
                properties: { ...f.properties, faint: true },
              }))
          : lines
      ),
    [lines, editing]
  )
  const pointedLines = useMemo(
    () =>
      collection(
        litIds.size === 0
          ? []
          : lines.filter(
              ({ properties: { id } }) => litIds.has(id) && !editing?.has(id)
            )
      ),
    [lines, litIds, editing]
  )

  // What is selected is drawn blue wherever it is, a hidden pipeline's too. A
  // line the chat coloured keeps its colour, edged in the selection's blue, so
  // the colour can still be told while it is selected (the owner, 2026-12-14).
  const selectedLines = useMemo(() => {
    const ids = new Set(selected)
    const chat = (id: string) => {
      const colour = colouring?.colourOf.get(id)
      return colour ? colors.series[colour] : ""
    }
    return collection(
      network.sections
        .filter((section) => ids.has(section.id) && !editing?.has(section.id))
        .map((section) => ({
          type: "Feature" as const,
          geometry: section.geometry,
          properties: {
            id: section.id,
            placed: true,
            unknown: false,
            faint: false,
            color: colors.selected,
            chat: chat(section.id),
            label: "",
          },
        }))
    )
  }, [selected, network, colors, colouring, editing])

  return (
    <>
      {/* A line pointed at, here or in a panel, or picked for the
          question: a wide pale halo, under every line. */}
      <Source id="pointed" type="geojson" data={pointedLines}>
        <Layer
          id={FIRST_LINE_LAYER}
          type="line"
          layout={{ "line-cap": "round", "line-join": "round" }}
          paint={{
            "line-color": colors.selected,
            "line-width": LINE_WIDTH.halo,
            "line-opacity": HALO_OPACITY,
          }}
        />
      </Source>

      <Source id="sections" type="geojson" data={sections}>
        <Layer
          id="sections-faint"
          type="line"
          filter={["==", ["get", "faint"], true]}
          layout={{ "line-join": "round", "line-cap": "round" }}
          paint={{
            "line-color": colors.faint,
            "line-width": LINE_WIDTH_BY_ZOOM,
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
            "line-width": LINE_WIDTH_BY_ZOOM,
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
            "line-width": LINE_WIDTH_BY_ZOOM,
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
          id="sections-selected"
          type="line"
          layout={{ "line-cap": "round", "line-join": "round" }}
          paint={{
            "line-color": colors.selected,
            "line-width": [
              "case",
              ["==", ["get", "chat"], ""],
              LINE_WIDTH.selected,
              LINE_WIDTH.selectedEdge,
            ],
          }}
        />
        {/* A selected line the chat coloured: its colour inside the blue. */}
        <Layer
          id="sections-selected-chat"
          type="line"
          filter={["!=", ["get", "chat"], ""]}
          layout={{ "line-cap": "round", "line-join": "round" }}
          paint={{
            "line-color": ["get", "chat"],
            "line-width": LINE_WIDTH.selected,
          }}
        />
      </Source>
    </>
  )
}
