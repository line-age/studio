import { act, render } from "@testing-library/react"
import { useRef } from "react"
import type { MapRef } from "react-map-gl/mapbox"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { startSlide } from "../slide"
import { useMapStage } from "./use-map-stage"

let box = { left: 0, right: 0 }
let boxChanged: () => void = () => {}
let boxHeight = 100
let moving = false
let afterMove: (() => void) | null = null
let stage: HTMLElement

const map = {
  center: 0,
  width: 0,
  getCenter: () => ({ lng: map.center, lat: 0 }),
  project: (at: { lng: number } | [number, number]) => ({
    x: (Array.isArray(at) ? at[0] : at.lng) - map.center + map.width / 2,
    y: 50,
  }),
  unproject: ([x]: [number, number]) => ({
    lng: x + map.center - map.width / 2,
    lat: 0,
  }),
  resize: vi.fn(() => {
    map.width = stageEdges().right - stageEdges().left
  }),
  jumpTo: vi.fn(({ center }: { center: [number, number] }) => {
    map.center = center[0]
  }),
  isMoving: () => moving,
  once: (_: string, done: () => void) => {
    afterMove = done
  },
}

const px = (value: string) => Number.parseFloat(value || "0")
const stageEdges = () => ({
  left: box.left + px(stage.style.left),
  right: box.right - px(stage.style.right),
})
const groundAt = (screenX: number) =>
  map.unproject([screenX - stageEdges().left, 50]).lng

let redoes = false
const redoesMove = () => redoes
const onResize = vi.fn()
const onSlide = vi.fn()

function Stage() {
  const boxRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef({ getMap: () => map } as unknown as MapRef)
  useMapStage({ boxRef, stageRef, mapRef, redoesMove, onResize, onSlide })
  return (
    <div ref={boxRef}>
      <div ref={stageRef} data-testid="stage" />
    </div>
  )
}

const change = (next: typeof box) => {
  box = next
  act(() => boxChanged())
}

function slide() {
  let end = () => {}
  void startSlide(new Promise<void>((resolve) => (end = resolve)))
  return () =>
    act(async () => {
      end()
      await new Promise((resolve) => setTimeout(resolve))
    })
}

beforeEach(() => {
  box = { left: 0, right: 1000 }
  boxHeight = 100
  moving = false
  redoes = false
  afterMove = null
  map.center = 0
  map.width = 1000
  vi.clearAllMocks()
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(callback: () => void) {
        boxChanged = callback
      }
      observe() {}
      disconnect() {}
    }
  )
  vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockImplementation(
    () => box.right - box.left
  )
  vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockImplementation(
    () => boxHeight
  )
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
    () => new DOMRect(box.left, 0, box.right - box.left, 100)
  )
  stage = render(<Stage />).getByTestId("stage")
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe("the map's stage", () => {
  it("takes each new size at once while nothing slides", () => {
    change({ left: 0, right: 900 })
    expect(map.resize).toHaveBeenCalledOnce()
    expect(onResize).toHaveBeenCalledOnce()
    expect(onSlide).not.toHaveBeenCalled()
  })

  it("keeps its size under a panel that opens, and takes the new one once it is open", async () => {
    const end = slide()
    const ground = groundAt(600)
    change({ left: 300, right: 1000 })
    expect(stageEdges()).toEqual({ left: 0, right: 1000 })
    expect(map.width).toBe(1000)
    expect(onSlide).toHaveBeenCalledExactlyOnceWith(
      map,
      expect.anything(),
      -300,
      { left: 300, right: 0 }
    )
    map.resize.mockClear()
    await end()
    expect(map.resize).toHaveBeenCalledOnce()
    expect(stageEdges()).toEqual({ left: 300, right: 1000 })
    expect(map.width).toBe(700)
    expect(groundAt(600)).toBeCloseTo(ground)
  })

  it("has its full size before a panel leaves, with the ground where it was", async () => {
    change({ left: 300, right: 1000 })
    const ground = groundAt(600)
    map.resize.mockClear()
    const end = slide()
    change({ left: 0, right: 1000 })
    expect(map.width).toBe(1000)
    expect(groundAt(600)).toBeCloseTo(ground)
    await end()
    expect(map.resize).toHaveBeenCalledOnce()
  })

  it("lets a move of the map end before it takes the new size", async () => {
    const end = slide()
    moving = true
    change({ left: 0, right: 680 })
    map.resize.mockClear()
    await end()
    expect(map.resize).not.toHaveBeenCalled()
    moving = false
    await act(async () => afterMove?.())
    expect(map.resize).toHaveBeenCalledOnce()
    expect(stageEdges()).toEqual({ left: 0, right: 680 })
  })

  it("does not stop a move of the map when a panel leaves", () => {
    change({ left: 300, right: 1000 })
    slide()
    moving = true
    map.jumpTo.mockClear()
    change({ left: 0, right: 1000 })
    expect(map.width).toBe(1000)
    expect(map.jumpTo).not.toHaveBeenCalled()
  })

  it("holds the ground still under a move that is asked for again", () => {
    change({ left: 300, right: 1000 })
    const ground = groundAt(600)
    slide()
    moving = true
    redoes = true
    change({ left: 0, right: 1000 })
    expect(groundAt(600)).toBeCloseTo(ground)
  })

  it("waits again when the next move starts as the last one ends", async () => {
    const end = slide()
    moving = true
    change({ left: 0, right: 680 })
    await end()
    map.resize.mockClear()
    await act(async () => {
      moving = false
      afterMove?.()
      moving = true
    })
    expect(map.resize).not.toHaveBeenCalled()
  })

  it("holds the ground still when its box moves and keeps its size", async () => {
    change({ left: 300, right: 1000 })
    const ground = groundAt(500)
    const end = slide()
    box = { left: 0, right: 700 }
    await act(async () => {
      await new Promise((resolve) => requestAnimationFrame(resolve))
    })
    expect(groundAt(500)).toBeCloseTo(ground)
    await end()
    expect(groundAt(500)).toBeCloseTo(ground)
  })

  it("takes a new height while a panel slides", () => {
    slide()
    change({ left: 300, right: 1000 })
    map.resize.mockClear()
    boxHeight = 60
    act(() => boxChanged())
    expect(map.resize).toHaveBeenCalledOnce()
    expect(stageEdges()).toEqual({ left: 0, right: 1000 })
  })
})
