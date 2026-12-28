import { act, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, expect, it } from "vitest"

import type { AgentRef } from "@/data/question"
import { testNetwork } from "@/test/network"
import { renderInStudio } from "@/test/in-studio"

import { lookingOf } from "../looking"
import { useStudio, type StudioState } from "../studio-store"
import { AgentContextCard } from "./agent-context-card"

beforeEach(() => {
  useStudio.setState(useStudio.getInitialState(), true)
})

const lines = () =>
  screen.queryAllByRole("listitem").map((item) => item.textContent)

async function carrying(state: Partial<StudioState>, network = testNetwork()) {
  useStudio.setState(state)
  await renderInStudio(<AgentContextCard />, network)
  return userEvent.setup()
}

const takeOff = (name: string) =>
  screen.getByRole("button", { name: `Take off ${name}` })

const picked = [{ pipelineId: "p-1", sectionIds: ["s-1"] }]

const owner: AgentRef = {
  kind: "claim",
  owner: "pipeline",
  ownerId: "p-1",
  attribute: "Owner",
}

it("is not there while nothing goes along", async () => {
  await carrying({})
  expect(screen.queryByRole("region")).toBeNull()
})

it("has a line each for the selection and what was attached by hand", async () => {
  await carrying({
    agentSelection: [{ pipelineId: "p-1", sectionIds: ["s-1"] }],
    agentAttachments: [
      { pipelineId: "p-2", sectionIds: "all" },
      { pipelineId: "p-1", sectionIds: ["s-2"] },
    ],
    agentRefs: [owner],
  })
  expect(lines()).toEqual([
    "SelectionAlder to Birch",
    "AttachedSouth linewhole pipeline",
    "AttachedBirch to Cedar",
    "Asking aboutOwnerNorth line",
  ])
})

it("does not say twice what is attached and selected", async () => {
  await carrying({
    agentSelection: [{ pipelineId: "p-1", sectionIds: ["s-1"] }],
    agentAttachments: [{ pipelineId: "p-1", sectionIds: ["s-1"] }],
  })
  expect(lines()).toEqual(["SelectionAlder to Birch"])
})

it("takes one thing off and leaves the rest", async () => {
  const user = await carrying({
    agentSelection: [{ pipelineId: "p-1", sectionIds: ["s-1"] }],
    agentAttachments: [{ pipelineId: "p-2", sectionIds: "all" }],
    agentRefs: [owner],
  })
  await user.click(takeOff("selection Alder to Birch"))
  expect(lines()).toHaveLength(2)
  await user.click(takeOff("attached South line"))
  await user.click(takeOff("asking about Owner"))
  expect(screen.queryByRole("region")).toBeNull()
})

it("counts several selected, and names them and their states in full on hover", async () => {
  const network = testNetwork()
  const at: Record<string, [number, number][]> = {
    "s-1": [
      [-97.5, 35.5],
      [-97, 35.6],
    ],
    "s-3": [
      [-98, 38.2],
      [-97.5, 38.4],
    ],
  }
  await carrying(
    {
      agentSelection: [
        { pipelineId: "p-1", sectionIds: ["s-1"] },
        { pipelineId: "p-2", sectionIds: ["s-3"] },
      ],
    },
    {
      ...network,
      sections: network.sections.map((s) =>
        s.id in at
          ? { ...s, geometry: { type: "LineString", coordinates: at[s.id] } }
          : s
      ),
    }
  )
  expect(lines()).toEqual(["Selection2 sectionsOklahoma, Kansas"])
  expect(screen.getByRole("listitem")).toHaveAttribute(
    "title",
    "Alder to Birch, Dale to Elm · Oklahoma, Kansas"
  )
})

it("says which pipeline a whole selection is", async () => {
  await carrying({
    agentSelection: [{ pipelineId: "p-1", sectionIds: "all" }],
  })
  expect(lines()).toEqual(["Selection2 sectionsNorth line"])
})

it("is not there for filters alone, which the map and table say", async () => {
  await carrying({ companies: ["Alder Gas Co."], query: "birch" })
  expect(screen.queryByRole("region")).toBeNull()
})

it("lists each filter, and its cross keeps it from the question, not the screen", async () => {
  const user = await carrying({
    agentSelection: picked,
    companies: ["Alder Gas Co."],
    query: "birch",
  })
  const [selected, company, search] = lines()
  expect(company).toContain("Alder Gas Co.")
  expect(search).toBe("FilterSearch “birch”")
  await user.click(takeOff("filter Search “birch”"))
  expect(lines()).toEqual([selected, company])
  const state = useStudio.getState()
  expect(state.query).toBe("birch")
  const told = lookingOf(state, testNetwork(), state.filtersLeftOut)
  expect(told.query).toBeUndefined()
  expect(told.filters).toHaveLength(1)
})

it("lists a search again once it is another", async () => {
  const user = await carrying({ agentSelection: picked, query: "birch" })
  await user.click(takeOff("filter Search “birch”"))
  expect(lines()).toHaveLength(1)
  act(() => useStudio.getState().setQuery("dale"))
  expect(lines()[1]).toBe("FilterSearch “dale”")
})

it("clears everything that goes along, and touches no filter", async () => {
  const user = await carrying({
    agentSelection: [{ pipelineId: "p-1", sectionIds: ["s-1"] }],
    companies: ["Alder Gas Co."],
  })
  await user.click(screen.getByRole("button", { name: "Clear" }))
  expect(screen.queryByRole("region")).toBeNull()
  expect(useStudio.getState().companies).toEqual(["Alder Gas Co."])
})

it("stands while sections are picked, with nothing on it yet", async () => {
  await carrying({ agentPicking: true })
  const card = within(
    screen.getByRole("region", { name: "Context for this chat" })
  )
  expect(card.queryByRole("list")).toBeNull()
  expect(card.queryByRole("button")).toBeNull()
})
