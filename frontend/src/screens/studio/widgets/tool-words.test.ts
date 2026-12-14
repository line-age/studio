import { describe, expect, it } from "vitest"

import { runningWords, TOOLS, type ToolKey } from "./tool-words"

// Figma "Agent: working states", board 2 (`127:368`): the tool, its icon on the
// page, and the word its done line leaves.
const BOARD: [ToolKey, string, string][] = [
  ["filter", "filter", "Undo"],
  ["style", "colour", "Undo"],
  ["column", "column-add", "Undo"],
  ["store", "card", "Show"],
  ["count", "chart", "Select"],
  ["places", "pin", "Show"],
  ["journals", "journal", "Open"],
  ["web", "search", "Open"],
  ["history", "history", "Show"],
  ["help", "help", "Open"],
  ["map", "focus", "Show again"],
]

describe("the words for each tool", () => {
  it.each(BOARD)("%s has its icon and its word", (tool, icon, word) => {
    expect(TOOLS[tool].icon).toBe(icon)
    expect(TOOLS[tool].word).toBe(word)
  })

  it("names every tool on the board, and no other", () => {
    expect(Object.keys(TOOLS).sort()).toEqual(BOARD.map(([t]) => t).sort())
  })

  it("adds a count after the words when there is one", () => {
    expect(runningWords("web", "source 3 of 12")).toBe(
      "Searching the web · source 3 of 12"
    )
    expect(runningWords("journals")).toBe("Searching the journals")
  })
})
