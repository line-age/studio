import { useEffect, useEffectEvent, useRef, useState } from "react"
import type { RefObject } from "react"
import type { MapMouseEvent, MapRef } from "react-map-gl/mapbox"

import { useStudio } from "../studio-store"
import { linesInLoop, screenPaths, type Point } from "./lasso"
import type { SectionFeature } from "./section-features"

/**
 * The Lasso: a press starts a loop, moving draws it, and releasing the mouse,
 * on the map or outside it, selects what the loop touches.
 */
export function useLasso(
  mapRef: RefObject<MapRef | null>,
  /** What the map draws; the faint ones are not caught. */
  lines: readonly SectionFeature[]
) {
  const tool = useStudio((s) => s.tool)
  const setTool = useStudio((s) => s.setTool)
  const selected = useStudio((s) => s.selection)
  const select = useStudio((s) => s.select)
  const setClicked = useStudio((s) => s.setClicked)
  const setRightTab = useStudio((s) => s.setRightTab)

  // The loop being drawn, in screen pixels. The ref is what the handlers
  // read: moves come faster than the screen draws.
  const [loop, setLoop] = useState<readonly Point[] | null>(null)
  const loopRef = useRef<readonly Point[] | null>(null)
  // A click can follow the release that ends a loop; it must not select.
  const skipClick = useRef(false)

  const start = (event: MapMouseEvent) => {
    const { button, ctrlKey } = event.originalEvent
    if (tool !== "lasso" || button !== 0 || ctrlKey) return
    event.preventDefault()
    loopRef.current = [[event.point.x, event.point.y]]
    setLoop(loopRef.current)
  }

  /** Draws the loop on to the pointer; false when none is being drawn. */
  const draw = (event: MapMouseEvent) => {
    const points = loopRef.current
    if (!points) return false
    const last = points[points.length - 1]
    const { x, y } = event.point
    if (Math.hypot(x - last[0], y - last[1]) >= 2) {
      loopRef.current = [...points, [x, y]]
      setLoop(loopRef.current)
    }
    return true
  }

  /** Drops the loop; false when there is none. */
  const drop = () => {
    if (!loopRef.current) return false
    loopRef.current = null
    setLoop(null)
    return true
  }

  // Releasing the mouse closes the loop: what it touches is selected. Only
  // lines at full strength: the faint rest of the network is not caught.
  const finish = useEffectEvent((event: MouseEvent) => {
    const points = loopRef.current
    if (!points) return
    drop()
    skipClick.current = true
    setTimeout(() => (skipClick.current = false), 0)
    const map = mapRef.current
    if (!map) return
    const strong = lines.filter((f) => !f.properties.faint)
    const caught = linesInLoop(
      points,
      strong.map((feature) => ({
        id: feature.properties.id,
        paths: screenPaths(feature.geometry, (at) => map.project(at)),
      }))
    )
    // Nothing caught changes nothing; the Lasso stays in hand to try again.
    if (caught.length === 0) return
    select(event.shiftKey ? [...new Set([...selected, ...caught])] : caught)
    setRightTab("details")
    setClicked({ kind: "selection", opened: true })
    setTool("select")
  })
  // On the window: a release outside the map still ends the loop.
  useEffect(() => {
    const onMouseUp = (event: MouseEvent) => finish(event)
    window.addEventListener("mouseup", onMouseUp)
    return () => window.removeEventListener("mouseup", onMouseUp)
  }, [])

  return {
    loop,
    start,
    draw,
    drop,
    /** Whether the click now reported is only the release that ended a loop. */
    justReleased: () => skipClick.current,
  }
}
