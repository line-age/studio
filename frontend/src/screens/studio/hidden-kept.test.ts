import { beforeEach, describe, expect, it } from "vitest"

import { HIDDEN_KEY, useStudio } from "./studio-store"
import { applyUrl } from "./url-state"

beforeEach(() => {
  useStudio.setState(useStudio.getInitialState(), true)
})

describe("pipelines hidden on the map", () => {
  it("are kept in this browser for the network they were hidden in", () => {
    useStudio.getState().resetForNetwork("gas")
    useStudio.getState().toggleHidden("p-1")
    expect(JSON.parse(localStorage.getItem(HIDDEN_KEY) ?? "{}")).toEqual({
      gas: ["p-1"],
    })

    // Another network has its own; coming back, as after a reload, the
    // hidden pipeline is hidden again.
    useStudio.getState().resetForNetwork("electric")
    expect(useStudio.getState().hiddenPipelines.size).toBe(0)
    useStudio.getState().resetForNetwork("gas")
    expect([...useStudio.getState().hiddenPipelines]).toEqual(["p-1"])

    useStudio.getState().toggleHidden("p-1")
    useStudio.getState().resetForNetwork("gas")
    expect(useStudio.getState().hiddenPipelines.size).toBe(0)
  })

  it("are the linked network's own when a link opens another network", () => {
    localStorage.setItem(HIDDEN_KEY, JSON.stringify({ electric: ["p-9"] }))
    applyUrl("?net=electric")
    expect([...useStudio.getState().hiddenPipelines]).toEqual(["p-9"])
  })
})
