import { useEffect, useState } from "react"

import { cn } from "@/lib/utils"

import basemap from "./assets/basemap-us.webp"
import { GROWTH, PICTURE } from "./growth"

/** How long one edition stays the newest, the last one rests, and the map is empty. */
const STEP = 2600
const REST = 7000
const EMPTY = 1400

/** Still under reduced motion, and where the browser cannot say. */
const still = () =>
  typeof window.matchMedia !== "function" ||
  window.matchMedia("(prefers-reduced-motion: reduce)").matches

/**
 * Which edition is the newest shown: it counts up through the years, rests on
 * the last, shows none for a moment (-1) and starts again. Still, it stays on
 * the last.
 */
function useNewestEdition(): number {
  const last = GROWTH.length - 1
  const [index, setIndex] = useState(() => (still() ? last : 0))
  useEffect(() => {
    if (still()) return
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
 * The sign-in page's map: one picture of Studio's basemap over the United
 * States, which covers the window at any size, with an invented network that
 * grows edition by edition drawn over it. The newest lines are blue and turn
 * dark as the next arrive. No map library and no map token: a picture and a
 * drawing. Decoration only: the page hides it from assistive technology.
 */
export function SignInMap() {
  const newest = useNewestEdition()
  return (
    <>
      <img
        src={basemap}
        alt=""
        className="absolute inset-0 size-full object-cover"
      />
      <svg
        viewBox={`0 0 ${PICTURE.width} ${PICTURE.height}`}
        preserveAspectRatio="xMidYMid slice"
        className="absolute inset-0 size-full"
        fill="none"
        strokeWidth={1.75}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {GROWTH.map(({ year, paths }, index) => (
          <g
            key={year}
            className={cn(
              "transition-growth motion-reduce:transition-none",
              index === newest ? "stroke-map-selected" : "stroke-map-line",
              index <= newest ? "opacity-100" : "opacity-0"
            )}
          >
            {paths.map((d) => (
              <path key={d} d={d} vectorEffect="non-scaling-stroke" />
            ))}
          </g>
        ))}
      </svg>
    </>
  )
}
