import { Component, createRef, type ReactNode } from "react"

import type { Region } from "./left-panel-context"
import { startSlide } from "./slide"

const DURATION = 200
const EASING = "cubic-bezier(0, 0, 0.2, 1)"
const MOVES = "[data-glide], .mapboxgl-ctrl-bottom-left"

interface Props {
  shown: Readonly<Record<Region, boolean>>
  busy: boolean
  children: ReactNode
}

type Places = ReadonlyMap<Element, DOMRect>

const isHeld = (el: Element): el is HTMLElement =>
  el instanceof HTMLElement && el.dataset.glide === "hold"
const keepsEnd = (el: Element) =>
  el instanceof HTMLElement && el.dataset.glide === "end"

const still = () =>
  typeof Element.prototype.animate !== "function" ||
  window.matchMedia("(prefers-reduced-motion: reduce)").matches

export class PanelSlide extends Component<Props> {
  row = createRef<HTMLDivElement>()
  running: Animation[] = []
  held: HTMLElement[] = []

  getSnapshotBeforeUpdate(before: Props): Places | null {
    const { shown } = this.props
    const same =
      before.shown.agent === shown.agent &&
      before.shown.list === shown.list &&
      before.shown.right === shown.right
    if (same || still()) return null
    return new Map(this.moving().map((el) => [el, el.getBoundingClientRect()]))
  }

  componentDidUpdate(_: Props, __: unknown, places: Places | null) {
    const row = this.row.current
    if (!places || !row) return
    for (const animation of this.running) animation.cancel()
    this.release()
    const scale = row.getBoundingClientRect().width / row.offsetWidth || 1
    const steps = new Map(
      this.moving().flatMap((el) => {
        const was = places.get(el)
        if (!was) return []
        const is = el.getBoundingClientRect()
        const by = (was.left - is.left) / scale
        const lost = isHeld(el) ? Math.max(0, was.width - is.width) / scale : 0
        return [[el, { by, lost }] as const]
      })
    )
    this.running = [...steps].flatMap(([el, { by }]) => {
      const around = keepsEnd(el) && el.closest("[data-glide=hold]")
      const outer = (around && steps.get(around)) || { by: 0, lost: 0 }
      const from = by - outer.by - outer.lost
      const to = -outer.lost
      if (Math.abs(from) < 0.5 && Math.abs(to) < 0.5) return []
      return el.animate(
        [
          { transform: `translateX(${from}px)` },
          { transform: `translateX(${to}px)` },
        ],
        { duration: DURATION, easing: EASING }
      )
    })
    for (const [el, { lost }] of steps) {
      if (!isHeld(el) || lost < 0.5) continue
      el.style.marginRight = `${-lost}px`
      this.held.push(el)
    }
    row.dataset.sliding = ""
    const ended = Promise.allSettled(this.running.map((a) => a.finished))
    void startSlide(ended).then((last) => {
      if (!last) return
      this.release()
      delete row.dataset.sliding
    })
  }

  release() {
    for (const el of this.held) el.style.marginRight = ""
    this.held = []
  }

  moving(): Element[] {
    return [...(this.row.current?.querySelectorAll(MOVES) ?? [])]
  }

  render() {
    return (
      <div
        ref={this.row}
        className="group/regions isolate flex min-h-0 flex-1 overflow-clip"
        aria-busy={this.props.busy}
      >
        {this.props.children}
      </div>
    )
  }
}
