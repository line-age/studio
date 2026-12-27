import { Layer, Source } from "react-map-gl/mapbox"

import type { Geometry } from "@/data/schema"

import { useStudio } from "../studio-store"
import type { MapColors } from "./map-colors"
import { LINE_WIDTH } from "./map-line"

/** Lines as they were, thin and grey: under an edit, or from History. */
export function EarlierLines({
  id,
  lines,
  colors,
}: {
  id: string
  lines: readonly Geometry[]
  colors: MapColors
}) {
  return (
    <Source
      id={id}
      type="geojson"
      data={{
        type: "FeatureCollection",
        features: lines.map((geometry) => ({
          type: "Feature",
          geometry,
          properties: {},
        })),
      }}
    >
      <Layer
        id={id}
        type="line"
        layout={{ "line-cap": "round", "line-join": "round" }}
        paint={{
          "line-color": colors.before,
          "line-width": LINE_WIDTH.before,
          "line-opacity": 0.7,
        }}
      />
    </Source>
  )
}

/** The line a History entry replaced, while the entry is pointed at. */
export function EarlierLine({ colors }: { colors: MapColors }) {
  const line = useStudio((s) => s.earlierLine)
  return (
    line && <EarlierLines id="earlier-line" lines={[line]} colors={colors} />
  )
}
