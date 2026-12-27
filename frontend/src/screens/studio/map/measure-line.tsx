import { Layer, Source } from "react-map-gl/mapbox"

import type { MapColors } from "./map-colors"
import { measuredPath, type LngLat, type Measure } from "./measure"

/** A measurement on the map: its line, on to the pointer, and its points. */
export function MeasureLine({
  measure,
  pointer,
  colors,
}: {
  measure: Measure
  pointer: LngLat | null
  colors: MapColors
}) {
  return (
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
  )
}
