import type { ExpressionSpecification } from "mapbox-gl"
import { useMemo } from "react"
import { Layer, Source } from "react-map-gl/mapbox"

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
/** A selected dotted line's colour between its dots, so it reads from afar. */
const SELECTED_TINT = 0.45
const FAR_ZOOM = 4
const FAR_SCALE = 0.5
const FULL_WIDTH_ZOOM = 7

/** A line's own width at each zoom, and `extra` pixels more at every one. */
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
const LINE_WIDTH_BY_ZOOM = widthWith(0)
const BAND_WIDTH = widthWith(LINE_WIDTH.selectedBand)
const GAP_WIDTH = widthWith(LINE_WIDTH.selectedGap)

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
  selected,
  litIds,
  colors,
  editing,
}: {
  lines: SectionFeature[]
  /** The selected ones, drawn wherever they are. */
  selected: SectionFeature[]
  /** Sections whose line wears the halo; one that is not drawn has none. */
  litIds: ReadonlySet<string>
  colors: MapColors
  /**
   * The sections whose geometry is being edited, drawn by the edit and not
   * here; the rest are faint meanwhile. Null while none is.
   */
  editing: ReadonlySet<string> | null
}) {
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

  // A selected line keeps its own look over a band in the selection's blue, so
  // its colour, weight and dots can still be told (the owner, 2026-12-27).
  const selectedLines = useMemo(
    () =>
      collection(
        editing
          ? selected.filter((f) => !editing.has(f.properties.id))
          : selected
      ),
    [selected, editing]
  )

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
          id="sections-selected-band"
          type="line"
          layout={{ "line-cap": "round", "line-join": "round" }}
          paint={{
            "line-color": colors.selected,
            "line-width": BAND_WIDTH,
          }}
        />
        <Layer
          id="sections-selected-gap"
          type="line"
          layout={{ "line-cap": "round", "line-join": "round" }}
          paint={{
            "line-color": colors.halo,
            "line-width": GAP_WIDTH,
          }}
        />
        <Layer
          id="sections-selected-tint"
          type="line"
          filter={["==", ["get", "unknown"], true]}
          layout={{ "line-cap": "round", "line-join": "round" }}
          paint={{
            "line-color": ["get", "color"],
            "line-width": LINE_WIDTH_BY_ZOOM,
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
            "line-width": LINE_WIDTH_BY_ZOOM,
          }}
        />
        <Layer
          id="sections-selected-dotted"
          type="line"
          filter={["==", ["get", "unknown"], true]}
          layout={{ "line-cap": "round", "line-join": "round" }}
          paint={{
            "line-color": ["get", "color"],
            "line-width": LINE_WIDTH_BY_ZOOM,
            "line-dasharray": DOTTED,
          }}
        />
      </Source>
    </>
  )
}
