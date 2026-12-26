import { act, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { parseNetwork } from "@/data/schema"
import type { Question, QuestionItem } from "@/data/question"
import { testNetwork } from "@/test/network"
import { openAgent } from "@/test/open-agent"

import { StudioScreen } from "./studio-screen"
import { useStudio } from "./studio-store"

const agent = vi.hoisted(() => ({
  turns: [] as unknown[],
  ask: vi.fn<(question: Question) => Promise<void>>(() => Promise.resolve()),
}))

vi.mock("@/data/load-network", async (original) => ({
  ...(await original<typeof import("@/data/load-network")>()),
  dataSource: () => "store",
  loadNetwork: () => Promise.resolve(parseNetwork(testNetwork())),
}))
vi.mock("./map/map-area", () => ({ MapArea: () => null }))
vi.mock("@/data/agent/use-agent", () => ({
  useSharedThread: () => "ready",
  useAgent: () => ({
    turns: agent.turns,
    searching: false,
    carried: 0,
    liveSteps: [],
    ask: agent.ask,
    stop: vi.fn(),
    clear: vi.fn(),
    working: false,
    reading: false,
    error: null,
  }),
}))

beforeEach(() => {
  Element.prototype.scrollTo = () => undefined
  localStorage.clear()
  window.history.replaceState(null, "", "/")
  useStudio.setState(useStudio.getInitialState(), true)
  agent.turns = []
  agent.ask.mockClear()
})

async function open() {
  await act(async () => {
    render(<StudioScreen />)
  })
  await openAgent()
  await waitFor(
    () => expect(screen.queryByText("Reading the conversation")).toBeNull(),
    { timeout: 10_000 }
  )
  await screen.findByRole("textbox", { name: "Message to the Agent" })
  return userEvent.setup()
}

const panel = () => within(screen.getByRole("complementary", { name: "Agent" }))
const attach = (
  ...items: Parameters<
    ReturnType<typeof useStudio.getState>["attachToAgent"]
  >[0]
) => act(() => useStudio.getState().attachToAgent(items))
const removes = () =>
  panel()
    .queryAllByRole("button", { name: /^Take off attached / })
    .map((b) => b.getAttribute("aria-label"))
const asked = (...about: QuestionItem[]) => {
  agent.turns = [
    {
      id: "q1",
      question: { words: "Who owns these?", about, network: "gas" },
      answer: null,
      tools: [],
      steps: [],
    },
  ]
}

describe("what the next question is about", () => {
  it("attaches a pipeline picked with @ as the pipeline itself", async () => {
    const user = await open()
    await user.type(
      panel().getByRole("textbox", { name: "Message to the Agent" }),
      "@"
    )
    await user.type(panel().getByRole("combobox"), "North")
    await user.click(await screen.findByRole("option", { name: /^North line/ }))
    expect(removes()).toEqual(["Take off attached North line"])
    expect(panel().getByText("whole pipeline")).toBeVisible()

    await user.type(
      panel().getByRole("textbox", { name: "Message to the Agent" }),
      "Who owns it?{Enter}"
    )
    expect(agent.ask.mock.calls[0][0].about).toEqual([
      { kind: "pipeline", id: "p-1" },
    ])
  })

  it("counts sections of a pipeline, and never calls them the whole of it", async () => {
    await open()
    attach({ pipelineId: "p-1", sectionIds: ["s-1", "s-2"] })
    expect(removes()).toEqual(["Take off attached North line"])
    expect(panel().getByText("2 of 2")).toBeVisible()
  })

  it("keeps a pipeline's pill while the list shows only what is unplaced", async () => {
    const user = await open()
    attach({ pipelineId: "p-1", sectionIds: "all" })
    act(() => useStudio.getState().setScope("unplaced"))
    expect(removes()).toEqual(["Take off attached North line"])
    await user.click(
      panel().getByRole("button", { name: "Take off attached North line" })
    )
    expect(useStudio.getState().agentAttachments).toEqual([])
  })

  it("counts sections of a group the list no longer has", async () => {
    await open()
    attach({ pipelineId: "gone", sectionIds: ["s-1", "s-2"] })
    expect(removes()).toEqual(["Take off attached 2 sections"])
  })
})

describe("what a sent question was about", () => {
  it("names each section, though one pipeline holds them", async () => {
    asked({ kind: "section", id: "s-1" }, { kind: "section", id: "s-2" })
    await open()
    const log = within(panel().getByRole("log"))
    expect(log.getByTitle("Alder to Birch")).toBeVisible()
    expect(log.getByTitle("Birch to Cedar")).toBeVisible()
    expect(log.queryByText(/whole pipeline/)).toBeNull()
  })

  it("says what kind of thing a claim is", async () => {
    asked({
      kind: "claim",
      id: null,
      on: { sectionId: "s-1", attribute: "Owner" },
    })
    await open()
    expect(
      within(panel().getByRole("log")).getByText(
        "Owner · Claim · Alder to Birch"
      )
    ).toBeInTheDocument()
  })
})
