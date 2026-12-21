import "mapbox-gl/dist/mapbox-gl.css"

import { useEffect, useMemo, useState } from "react"
import MapGL, { Layer, Source } from "react-map-gl/mapbox"

import { solidStateBoundaries } from "../studio/map/map-basemap"
import { readMapColors } from "../studio/map/map-colors"
import { MAP_STYLE } from "../studio/map/map-style"
import { GROWTH, VIEW, YEARS } from "./growth"

/** How long one edition stays the newest, the last one rests, and the map is empty. */
const STEP = 2600
const REST = 7000
const EMPTY = 1400
/** How long a line takes to appear, and to turn from new to old. */
const FADE = { duration: 1400, delay: 0 }
const FIT = { padding: 48, duration: 0 }

const reducedMotion = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches

/**
 * Which edition is the newest shown: it counts up through the years, rests on
 * the last, shows none for a moment (-1) and starts again. Under reduced
 * motion it stays on the last.
 */
function useNewestEdition(): number {
  const last = YEARS.length - 1
  const [index, setIndex] = useState(() => (reducedMotion() ? last : 0))
  useEffect(() => {
    if (reducedMotion()) return
    const wait = index === last ? REST : index === -1 ? EMPTY : STEP
    const timer = window.setTimeout(
      () => setIndex(index === last ? -1 : index + 1),
      wait
    )
    return () => window.clearTimeout(timer)
  }, [index, last])
  return index
}

/**
 * The sign-in page's map: Studio's own basemap over the United States, still
 * and not to be touched, with an invented network that grows edition by
 * edition. The newest lines are blue and turn dark as the next arrive. Decoration only: the page hides it
 * from assistive technology.
 */
export default function SignInMap({ token }: { token: string }) {
  const colors = useMemo(() => readMapColors(), [])
  const newest = useNewestEdition()
  return (
    <MapGL
      mapboxAccessToken={token}
      mapStyle={MAP_STYLE}
      projection="mercator"
      initialViewState={{ bounds: VIEW, fitBoundsOptions: FIT }}
      interactive={false}
      attributionControl={false}
      logoPosition="bottom-left"
      onLoad={(event) => solidStateBoundaries(event.target)}
      onResize={(event) => event.target.fitBounds(VIEW, FIT)}
    >
      <Source id="growth" type="geojson" data={GROWTH}>
        {YEARS.map((year, index) => (
          <Layer
            key={year}
            id={`growth-${year}`}
            type="line"
            filter={["==", ["get", "year"], year]}
            layout={{ "line-cap": "round", "line-join": "round" }}
            paint={{
              "line-width": 1.75,
              "line-color": index === newest ? colors.selected : colors.line,
              "line-color-transition": FADE,
              "line-opacity": index <= newest ? 1 : 0,
              "line-opacity-transition": FADE,
            }}
          />
        ))}
      </Source>
    </MapGL>
  )
}
