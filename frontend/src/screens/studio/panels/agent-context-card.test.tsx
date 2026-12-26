import { screen, within } from "@testing-library/react"
import { beforeEach, expect, it } from "vitest"

import { testNetwork } from "@/test/network"
import type { AgentAttachment, AgentRef } from "@/data/question"
import { renderInStudio } from "@/test/in-studio"

import { useStudio } from "../studio-store"
import { AgentContextCard } from "./agent-context-card"

beforeEach(() => {
  useStudio.setState(useStudio.getInitialState(), true)
})

async function carrying(
  agentAttachments: AgentAttachment[],
  agentRefs: AgentRef[] = []
) {
  useStudio.setState({ agentAttachments, agentRefs })
  await renderInStudio(<AgentContextCard />)
  return within(screen.getByRole("listitem"))
}

const owner: AgentRef = {
  kind: "claim",
  owner: "pipeline",
  ownerId: "p-1",
  attribute: "Owner",
}

it("names the one section, and the pipeline it is in", async () => {
  const card = await carrying([{ pipelineId: "p-1", sectionIds: ["s-1"] }])
  expect(card.getByText("Section")).toBeVisible()
  expect(card.getByText("Alder to Birch")).toBeVisible()
  expect(card.getByText("in North line")).toBeVisible()
})

it("names a whole pipeline, with how many sections it has", async () => {
  const card = await carrying([{ pipelineId: "p-1", sectionIds: "all" }])
  expect(card.getByText("Pipeline")).toBeVisible()
  expect(card.getByText("North line")).toBeVisible()
  expect(card.getByText("2 sections")).toBeVisible()
})

it("names the first three of several sections and counts the rest", async () => {
  const card = await carrying([
    { pipelineId: "p-1", sectionIds: ["s-1", "s-2"] },
    { pipelineId: "p-2", sectionIds: ["s-3", "s-5"] },
  ])
  expect(card.getByText("4 sections")).toBeVisible()
  expect(
    card.getByText("Alder to Birch, Birch to Cedar, Dale to Elm, and 1 more")
  ).toBeVisible()
})

it("names the claim asked about", async () => {
  const card = await carrying([], [owner])
  expect(card.getByText("Asking about")).toBeVisible()
  expect(card.getByText("Owner")).toBeVisible()
  expect(card.getByText("Claim · North line")).toBeVisible()
})

it("names several claims asked about", async () => {
  const card = await carrying([], [owner, { ...owner, attribute: "Operator" }])
  expect(card.getByText("2 things")).toBeVisible()
  expect(card.getByText("Owner, Operator")).toBeVisible()
})

it("names a claim beside the section it goes with", async () => {
  const card = await carrying(
    [{ pipelineId: "p-1", sectionIds: ["s-1"] }],
    [owner]
  )
  expect(card.getByText("in North line, Owner")).toBeVisible()
})

it("says which states the sections run through", async () => {
  const network = testNetwork()
  const lines: Record<string, [number, number][]> = {
    "s-1": [
      [-97.5, 35.5],
      [-97, 35.6],
    ],
    "s-3": [
      [-98, 38.2],
      [-97.5, 38.4],
    ],
  }
  const placed = {
    ...network,
    sections: network.sections.map((s) =>
      s.id in lines
        ? {
            ...s,
            geometry: { type: "LineString" as const, coordinates: lines[s.id] },
          }
        : s
    ),
  }
  useStudio.setState({
    agentAttachments: [
      { pipelineId: "p-1", sectionIds: ["s-1"] },
      { pipelineId: "p-2", sectionIds: ["s-3"] },
    ],
  })
  await renderInStudio(<AgentContextCard />, placed)
  expect(
    screen.getByText("Alder to Birch, Dale to Elm · Oklahoma, Kansas")
  ).toBeVisible()
})
