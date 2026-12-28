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

type Places = ReadonlyMap<Element, number>

const still = () =>
  typeof Element.prototype.animate !== "function" ||
  window.matchMedia("(prefers-reduced-motion: reduce)").matches

export class PanelSlide extends Component<Props> {
  row = createRef<HTMLDivElement>()
  running: Animation[] = []

  getSnapshotBeforeUpdate(before: Props): Places | null {
    const { shown } = this.props
    const same =
      before.shown.agent === shown.agent &&
      before.shown.list === shown.list &&
      before.shown.right === shown.right
    if (same || still()) return null
    return new Map(
      this.moving().map((el) => [el, el.getBoundingClientRect().left])
    )
  }

  componentDidUpdate(_: Props, __: unknown, places: Places | null) {
    const row = this.row.current
    if (!places || !row) return
    for (const animation of this.running) animation.cancel()
    const scale = row.getBoundingClientRect().width / row.offsetWidth || 1
    const moves = this.moving().flatMap((el) => {
      const from = places.get(el)
      if (from === undefined) return []
      const by = (from - el.getBoundingClientRect().left) / scale
      return Math.abs(by) < 0.5 ? [] : [{ el, by }]
    })
    this.running = moves.map(({ el, by }) =>
      el.animate(
        [{ transform: `translateX(${by}px)` }, { transform: "translateX(0)" }],
        { duration: DURATION, easing: EASING }
      )
    )
    row.dataset.sliding = ""
    const ended = Promise.allSettled(this.running.map((a) => a.finished))
    void startSlide(ended).then((last) => {
      if (last) delete row.dataset.sliding
    })
  }

  moving(): Element[] {
    return [...(this.row.current?.querySelectorAll(MOVES) ?? [])]
  }

  render() {
    return (
      <div
        ref={this.row}
        className="group/regions isolate flex min-h-0 flex-1 overflow-hidden"
        aria-busy={this.props.busy}
      >
        {this.props.children}
      </div>
    )
  }
}
