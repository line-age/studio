import { beforeEach, describe, expect, it } from "vitest"

import { sectionIdsOf } from "@/data/question"
import { useStudio } from "./studio-store"

/*
 * Picking sections on the map for the question (Figma `122:291`): a click
 * puts a section on the question, a second takes it off; the selection is
 * not touched.
 */

beforeEach(() => {
  useStudio.setState(useStudio.getInitialState(), true)
})

const on = () => useStudio.getState().agentAttachments
/** A pipeline of three sections, as the map's row gives it. */
const P1 = { id: "p-1", sectionIds: ["s-1", "s-2", "s-3"] }

describe("picking for the question", () => {
  it("adds a section, then takes it off on a second click", () => {
    useStudio.getState().pickForAgent("s-1", P1)
    useStudio.getState().pickForAgent("s-2", P1)
    expect(on()).toEqual([{ pipelineId: "p-1", sectionIds: ["s-1", "s-2"] }])
    useStudio.getState().pickForAgent("s-1", P1)
    expect(on()).toEqual([{ pipelineId: "p-1", sectionIds: ["s-2"] }])
    useStudio.getState().pickForAgent("s-2", P1)
    expect(on()).toEqual([])
    expect(useStudio.getState().selection.size).toBe(0)
  })

  it("takes one section off a whole pipeline on the question", () => {
    useStudio.setState({
      agentAttachments: [{ pipelineId: "p-1", sectionIds: "all" }],
    })
    useStudio.getState().pickForAgent("s-1", P1)
    expect(on()).toEqual([{ pipelineId: "p-1", sectionIds: ["s-2", "s-3"] }])
  })

  it("takes a section off whichever group it was attached under", () => {
    useStudio
      .getState()
      .askAgent([{ pipelineId: "none", sectionIds: ["s-1", "s-2"] }])
    useStudio.getState().pickForAgent("s-1", P1)
    expect(on()).toEqual([{ pipelineId: "none", sectionIds: ["s-2"] }])
  })

  it("does not attach a section twice under two groups", () => {
    const { askAgent } = useStudio.getState()
    askAgent([{ pipelineId: "none", sectionIds: ["s-1"] }])
    askAgent([{ pipelineId: "e-1", sectionIds: ["s-1", "s-2"] }])
    askAgent([{ pipelineId: "e-2", sectionIds: ["s-1"] }])
    expect(on()).toEqual([
      { pipelineId: "none", sectionIds: ["s-1"] },
      { pipelineId: "e-1", sectionIds: ["s-2"] },
    ])
  })

  it("takes a section off the selection's part of the question too", () => {
    useStudio.setState({
      agentSelection: [{ pipelineId: "p-1", sectionIds: ["s-1", "s-2"] }],
    })
    useStudio.getState().pickForAgent("s-1", P1)
    expect(on()).toEqual([])
    expect(useStudio.getState().agentSelection).toEqual([
      { pipelineId: "p-1", sectionIds: ["s-2"] },
    ])
  })

  it("says which sections the question carries, each once", () => {
    expect(
      sectionIdsOf(
        [
          { pipelineId: "p-1", sectionIds: "all" },
          { pipelineId: "e-1", sectionIds: ["s-9", "s-1"] },
          { pipelineId: "gone", sectionIds: "all" },
        ],
        new Map([["p-1", ["s-1", "s-2"]]])
      )
    ).toEqual(["s-1", "s-2", "s-9"])
  })

  it("clears the map view off when nothing else is on the question", () => {
    useStudio.getState().setAgentPicking(true)
    useStudio.getState().clearAgentContext([])
    expect(useStudio.getState().mapViewOff).toBe(true)
  })

  it("clears what is attached, leaves the map view to come back, and ends picking", () => {
    useStudio.getState().setAgentPicking(true)
    useStudio.getState().pickForAgent("s-1", P1)
    useStudio.getState().clearAgentContext([])
    expect(on()).toEqual([])
    expect(useStudio.getState().mapViewOff).toBe(false)
    expect(useStudio.getState().agentPicking).toBe(false)
  })
})
