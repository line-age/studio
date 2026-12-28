import { act, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { PanelSlide } from "./panel-slide"
import { slideEnd } from "./slide"

interface Fake {
  element: Element
  from: string
  to: string
  finish: () => void
  cancel: () => void
}

let animations: Fake[] = []
let reduced = false

const place = (element: Element) =>
  Number(element.getAttribute("data-left") ?? 0)

function row(open: boolean, right = false) {
  return (
    <PanelSlide shown={{ agent: false, list: open, right }} busy={false}>
      <div data-glide data-testid="panel" data-left={open ? 0 : -300} />
      <div data-glide data-testid="bar" data-left={open ? 300 : 0} />
      <div data-glide data-testid="tiles" data-left={900} />
    </PanelSlide>
  )
}

const moved = () =>
  animations.map((a) => [a.element.getAttribute("data-testid"), a.from])
const sliding = () =>
  screen.getByTestId("panel").parentElement?.hasAttribute("data-sliding")
const finish = (which: Fake[]) =>
  act(async () => {
    which.forEach((a) => a.finish())
    await Promise.resolve()
  })

beforeEach(() => {
  animations = []
  reduced = false
  vi.stubGlobal("matchMedia", () => ({ matches: reduced }))
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
    function (this: Element) {
      return new DOMRect(
        place(this),
        0,
        Number(this.getAttribute("data-width") ?? 0),
        0
      )
    }
  )
  Element.prototype.animate = function (this: Element, frames: unknown) {
    let finish = () => {}
    let cancel = () => {}
    const finished = new Promise<void>((resolve, reject) => {
      finish = resolve
      cancel = () => reject(new DOMException("", "AbortError"))
    })
    const [first, last] = frames as { transform: string }[]
    animations.push({
      element: this,
      from: first.transform,
      to: last.transform,
      finish,
      cancel,
    })
    return { finished, cancel } as unknown as Animation
  }
})
afterEach(async () => {
  await finish(animations)
  Reflect.deleteProperty(Element.prototype, "animate")
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe("PanelSlide", () => {
  it("moves what changed place from where it was, and nothing else", () => {
    const { rerender } = render(row(false))
    rerender(row(true))
    expect(moved()).toEqual([
      ["panel", "translateX(-300px)"],
      ["bar", "translateX(-300px)"],
    ])
  })

  it("does not move on a render that opens and closes nothing", () => {
    const { rerender } = render(row(true))
    rerender(row(true))
    expect(animations).toEqual([])
    expect(slideEnd()).toBeNull()
  })

  it("is sliding until every part has arrived", async () => {
    const { rerender } = render(row(false))
    rerender(row(true))
    expect(sliding()).toBe(true)
    await finish(animations.slice(0, 1))
    expect(sliding()).toBe(true)
    await finish(animations)
    expect(sliding()).toBe(false)
    expect(slideEnd()).toBeNull()
  })

  it("turned back halfway, ends with the last slide and not the first", async () => {
    const { rerender } = render(row(false))
    rerender(row(true))
    rerender(row(false))
    await finish([])
    expect(sliding()).toBe(true)
    await finish(animations.slice(2))
    expect(sliding()).toBe(false)
  })

  it("does not slide when the person asked for less motion", () => {
    reduced = true
    const { rerender } = render(row(false))
    rerender(row(true))
    expect(animations).toEqual([])
    expect(sliding()).toBe(false)
  })

  it("keeps the table's old width until the panel covers it, its buttons in view", async () => {
    const withTable = (open: boolean) => (
      <PanelSlide
        shown={{ agent: false, list: false, right: open }}
        busy={false}
      >
        <div
          data-glide="hold"
          data-testid="table"
          data-left={0}
          data-width={open ? 700 : 1000}
        >
          <div
            data-glide="end"
            data-testid="buttons"
            data-left={open ? 600 : 900}
          />
        </div>
      </PanelSlide>
    )
    const { rerender } = render(withTable(false))
    rerender(withTable(true))
    const table = screen.getByTestId("table")
    expect(table.style.marginRight).toBe("-300px")
    expect(animations.map((a) => [a.from, a.to])).toEqual([
      ["translateX(0px)", "translateX(-300px)"],
    ])
    await finish(animations)
    expect(table.style.marginRight).toBe("")
  })
})
