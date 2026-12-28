import { describe, expect, it } from "vitest"

import { GAS_WORDS } from "@/data/network-words"
import { testNetwork } from "@/test/network"

import { movesWords } from "./new-pipeline"

describe("which sections a new pipeline takes from another", () => {
  const { pipelines } = testNetwork()
  const inLine = (...ids: (string | null)[]) =>
    movesWords(
      ids.map((pipelineId) => ({ pipelineId })),
      pipelines,
      GAS_WORDS
    )

  it("says nothing when none is in a pipeline", () => {
    expect(inLine(null, null)).toBeNull()
  })

  it("names the pipeline they leave, for one and for several", () => {
    expect(inLine("p-1", null)).toBe("1 is in North line now. It moves.")
    expect(inLine("p-1", "p-1")).toBe("2 are in North line now. They move.")
  })

  it("counts the pipelines when they leave more than one", () => {
    expect(inLine("p-1", "p-2", null)).toBe(
      "2 are in 2 pipelines now. They move."
    )
  })
})
