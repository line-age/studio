import "@testing-library/jest-dom/vitest"

import { cleanup } from "@testing-library/react"
import { afterEach, beforeAll, beforeEach } from "vitest"

import { HIDDEN_KEY } from "@/screens/studio/studio-store"

import { useHelp } from "@/screens/studio/help/help-store"
import { useUnits } from "@/screens/studio/units/length-unit-store"
import { loadStateOutlines } from "@/data/us-states"
import { loadSectionTable } from "@/screens/studio/table/table-code"

beforeAll(() => Promise.all([loadSectionTable(), loadStateOutlines()]))

const clientHeight = Object.getOwnPropertyDescriptor(
  Element.prototype,
  "clientHeight"
)
Object.defineProperty(Element.prototype, "clientHeight", {
  configurable: true,
  get(this: Element) {
    return this.matches("[data-slot=table-scroller]")
      ? 600
      : (clientHeight?.get?.call(this) ?? 0)
  },
})

// jsdom has no layout, so it has neither of these.
Element.prototype.scrollIntoView ??= () => {}
if (!("CSS" in globalThis) || typeof CSS.escape !== "function") {
  Object.defineProperty(globalThis, "CSS", {
    value: { escape: (value: string) => value.replace(/["\\]/g, "\\$&") },
    configurable: true,
  })
}

// The Help tour starts by itself on a first visit and covers the screen.
// Tests run as someone who has seen it; a tour test says otherwise.
beforeEach(() => {
  useHelp.setState({ ...useHelp.getInitialState(), seen: true }, true)
  // Lengths are measured in km and the tests read them so; a test of the
  // unit chooses another.
  useUnits.setState({ lengthUnit: "km" })
  // A pipeline hidden in one test is not hidden in the next.
  localStorage.removeItem(HIDDEN_KEY)
})

afterEach(cleanup)

// jsdom has no pointer capture; Sonner's toasts call it on a press.
if (!Element.prototype.setPointerCapture) {
  Element.prototype.setPointerCapture = () => {}
  Element.prototype.releasePointerCapture = () => {}
  Element.prototype.hasPointerCapture = () => false
}
