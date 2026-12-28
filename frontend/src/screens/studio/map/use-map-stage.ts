import { useEffect, useRef, type RefObject } from "react"
import type { MapRef } from "react-map-gl/mapbox"

import { onSlideStart, slideEnd } from "../slide"

const PLACE_TRIES = 4

type Map = ReturnType<MapRef["getMap"]>

export interface Edges {
  left: number
  right: number
}

const NOTHING: Edges = { left: 0, right: 0 }

const same = (a: Edges, b: Edges) => a.left === b.left && a.right === b.right

const edgesOf = (element: Element): Edges => {
  const { left, right } = element.getBoundingClientRect()
  return { left, right }
}

function drawNow(map: Map) {
  // Not in Mapbox's public API; without it the map falls back to
  // drawing a frame late, which is only the flicker again.
  // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- a private method, checked before it is called
  const render = (map as unknown as { _render?: (now: number) => void })._render
  if (typeof render === "function") render.call(map, performance.now())
}

export function useMapStage({
  boxRef,
  stageRef,
  mapRef,
  redoesMove,
  onResize,
  onSlide,
}: {
  boxRef: RefObject<HTMLDivElement | null>
  stageRef: RefObject<HTMLDivElement | null>
  mapRef: RefObject<MapRef | null>
  redoesMove: () => boolean
  onResize: (map: Map, box: HTMLElement) => void
  onSlide: (map: Map, box: HTMLElement, moved: number, covered: Edges) => void
}): RefObject<Edges> {
  const coveredRef = useRef(NOTHING)
  useEffect(() => {
    const box = boxRef.current
    const stage = stageRef.current
    if (!box || !stage) return
    let held = edgesOf(box)
    let seen = { ...held, height: box.offsetHeight }
    let waiting = false
    let gone = false

    const scale = () => box.getBoundingClientRect().width / box.offsetWidth || 1

    const lay = (next: Edges): Edges => {
      const inner = edgesOf(box)
      const by = scale()
      const covered = {
        left: (inner.left - next.left) / by,
        right: (next.right - inner.right) / by,
      }
      stage.style.left = `${-covered.left}px`
      stage.style.right = `${-covered.right}px`
      stage.style.setProperty("--map-covered-left", `${covered.left}px`)
      held = next
      coveredRef.current = covered
      return covered
    }

    const resizeInPlace = (map: Map, next: Edges): Edges => {
      if (map.isMoving() && !redoesMove()) {
        const covered = lay(next)
        map.resize()
        return covered
      }
      const inner = edgesOf(box)
      const by = scale()
      const middle = (inner.left + inner.right) / 2
      const { y } = map.project(map.getCenter())
      const ground = map.unproject([(middle - held.left) / by, y])
      const wanted = (middle - next.left) / by
      const covered = lay(next)
      map.resize()
      for (let tries = 0; tries < PLACE_TRIES; tries++) {
        const off = map.project(ground).x - wanted
        if (Math.abs(off) <= 0.5) break
        const center = map.getCenter()
        const { x, y } = map.project(center)
        map.jumpTo({ center: [map.unproject([x + off, y]).lng, center.lat] })
      }
      return covered
    }

    const settle = () => {
      if (gone) return
      const map = mapRef.current?.getMap()
      const end = slideEnd()
      if (end) return void end.then(settle)
      if (map?.isMoving()) {
        map.once("moveend", () => queueMicrotask(settle))
        return
      }
      waiting = false
      const inner = edgesOf(box)
      if (same(inner, held)) return
      if (!map) return void lay(inner)
      resizeInPlace(map, inner)
      drawNow(map)
    }

    const follow = () => {
      if (gone) return
      const map = mapRef.current?.getMap()
      const inner = edgesOf(box)
      const { height } = seen
      const placed = same(inner, seen)
      seen = { ...inner, height: box.offsetHeight }
      if (map && placed && slideEnd()) {
        if (height === seen.height) return
        map.resize()
        drawNow(map)
        return
      }
      if (!map) {
        lay(inner)
        return
      }
      if (!slideEnd()) {
        lay(inner)
        map.resize()
        onResize(map, box)
        drawNow(map)
        return
      }
      const moved = (held.left - inner.left) / scale()
      const covered = resizeInPlace(map, {
        left: Math.min(held.left, inner.left),
        right: Math.max(held.right, inner.right),
      })
      onSlide(map, box, moved, covered)
      drawNow(map)
      if (waiting) return
      waiting = true
      settle()
    }
    const observer = new ResizeObserver(follow)
    observer.observe(box)
    const unlisten = onSlideStart(() =>
      requestAnimationFrame(() => {
        if (slideEnd()) follow()
      })
    )
    return () => {
      gone = true
      observer.disconnect()
      unlisten()
    }
  }, [boxRef, stageRef, mapRef, redoesMove, onResize, onSlide])
  return coveredRef
}
