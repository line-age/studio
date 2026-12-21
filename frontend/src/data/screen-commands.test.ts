import { describe, expect, it } from "vitest"

import { SETS_FILTER } from "@/screens/studio/view-change"

import { isScreenFilter, SCREEN_FILTERS } from "./screen-commands"
import studioCopy from "./screen-commands.json"

/*
 * What the chat may set on the screen. The same file is the Agent's
 * (agent/contract/); the first test keeps the two copies one.
 */

const AGENT_COPY = import.meta.glob(
  "../../../agent/contract/screen-commands.json",
  { eager: true, import: "default" }
)

describe("the screen commands", () => {
  it("are the same file the Agent names its filters from", () => {
    const agentCopy = Object.values(AGENT_COPY)[0]
    expect(agentCopy).toBeDefined()
    expect(studioCopy).toEqual(agentCopy)
  })

  it("each set a filter of this screen, and no filter is set that they lack", () => {
    expect(Object.keys(SETS_FILTER).sort()).toEqual([...SCREEN_FILTERS].sort())
  })

  it("know a filter by its key only", () => {
    expect(isScreenFilter("company")).toBe(true)
    expect(isScreenFilter("voltage")).toBe(false)
    expect(isScreenFilter(null)).toBe(false)
  })
})
