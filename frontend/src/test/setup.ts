import "@testing-library/jest-dom/vitest"

import { cleanup } from "@testing-library/react"
import { afterEach, beforeEach } from "vitest"

import { useHelp } from "@/screens/studio/help/help-store"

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
})

afterEach(cleanup)

// jsdom has no pointer capture; Sonner's toasts call it on a press.
if (!Element.prototype.setPointerCapture) {
  Element.prototype.setPointerCapture = () => {}
  Element.prototype.releasePointerCapture = () => {}
  Element.prototype.hasPointerCapture = () => false
}

// TEMPORARY (plan 2026-11-29-002, unit 1; deleted in unit 9): with
// WORDS_FREEZE set, every text a test puts on screen is written down, so the
// words refactor can be compared with what was shown before it.
if (process.env.WORDS_FREEZE) {
  const { appendFileSync, mkdirSync } = await import("node:fs")
  const { expect } = await import("vitest")
  const dir = process.env.WORDS_FREEZE
  mkdirSync(dir, { recursive: true })
  let seen = new Set<string>()
  const take = (node: Node) => {
    const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT)
    if (node.nodeType === Node.TEXT_NODE) seen.add(node.textContent ?? "")
    while (walker.nextNode()) seen.add(walker.currentNode.textContent ?? "")
    if (node instanceof Element) {
      for (const el of [node, ...node.querySelectorAll("*")]) {
        for (const name of ["aria-label", "placeholder", "title"]) {
          const value = el.getAttribute(name)
          if (value) seen.add(`[${name}] ${value}`)
        }
      }
    }
  }
  const observer = new MutationObserver((records) => {
    for (const record of records) {
      if (record.type === "characterData") take(record.target)
      else if (record.type === "attributes") take(record.target)
      else record.addedNodes.forEach(take)
    }
  })
  beforeEach(() => {
    seen = new Set()
    observer.observe(document.documentElement, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: ["aria-label", "placeholder", "title"],
    })
  })
  afterEach(() => {
    observer.takeRecords().forEach((record) => {
      if (record.type === "childList") record.addedNodes.forEach(take)
      else take(record.target)
    })
    take(document.body)
    observer.disconnect()
    const state = expect.getState()
    appendFileSync(
      `${dir}/${process.pid}.jsonl`,
      JSON.stringify({
        test: `${state.testPath?.split("/src/")[1]} > ${state.currentTestName}`,
        text: [...seen].filter((t) => t.trim() !== "").sort(),
      }) + "\n"
    )
  })
}
