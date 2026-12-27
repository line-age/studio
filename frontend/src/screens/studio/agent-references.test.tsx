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
const box = () => panel().getByRole("textbox", { name: "Message to the Agent" })
const attach = (
  ...items: Parameters<ReturnType<typeof useStudio.getState>["askAgent"]>[0]
) => act(() => useStudio.getState().askAgent(items))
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
  it("asks about what is named with @, each where it stands in the words", async () => {
    const user = await open()
    await user.type(box(), "Is @north{Enter}older than @dale{Enter}")
    expect(box()).toHaveValue("Is @North line older than @Dale to Elm ")
    expect(removes()).toEqual([])
    await user.keyboard("{Enter}")
    const [question] = agent.ask.mock.calls[0]
    expect(question.words).toBe("Is North line older than Dale to Elm")
    expect(question.about).toEqual([
      { kind: "pipeline", id: "p-1" },
      { kind: "section", id: "s-3" },
    ])
    expect(
      question.tags?.map((tag) => question.words.slice(tag.start, tag.end))
    ).toEqual(["North line", "Dale to Elm"])
  })

  it("sends once what is both named and attached", async () => {
    const user = await open()
    attach({ pipelineId: "p-1", sectionIds: ["s-1"] })
    await user.type(box(), "Who owns @alder{Enter}{Enter}")
    expect(agent.ask.mock.calls[0][0].about).toEqual([
      { kind: "section", id: "s-1" },
    ])
  })

  it("lists a pipeline that has only proposed sections", async () => {
    await open()
    attach({ pipelineId: "p-3", sectionIds: "all" })
    expect(removes()).toHaveLength(1)
  })

  it("sends a message that ends in a number, and picks nothing for it", async () => {
    const user = await open()
    await user.type(box(), "Who runs line #1{Enter}")
    expect(agent.ask.mock.calls[0][0].words).toBe("Who runs line #1")
  })

  it("drops a selection the map no longer has while a claim is asked about", async () => {
    await open()
    act(() => useStudio.getState().selectSection("s-1"))
    act(() =>
      useStudio.getState().askAgent([], {
        refs: [
          {
            kind: "claim",
            owner: "section",
            ownerId: "s-1",
            attribute: "Diameter",
          },
        ],
      })
    )
    act(() => useStudio.getState().selectSection("s-3"))
    expect(
      panel().queryByRole("button", { name: /^Take off selection/ })
    ).toBeNull()
    expect(useStudio.getState().agentSelection).toEqual([])
  })

  it("puts a question that failed back as it was", async () => {
    const user = await open()
    act(() => useStudio.getState().selectSection("s-1"))
    act(() => useStudio.getState().setQuery("birch"))
    await user.click(
      panel().getByRole("button", { name: /^Take off filter Search/ })
    )
    await user.type(box(), "Is it near @dale{Enter}?{Enter}")
    const failed = agent.ask.mock.calls[0] as unknown as [Question, () => void]
    expect(box()).toHaveValue("")
    act(() => failed[1]())
    expect(box()).toHaveValue("Is it near @Dale to Elm?")
    expect(useStudio.getState().agentSelection).toEqual([
      { pipelineId: "p-1", sectionIds: ["s-1"] },
    ])
    expect(useStudio.getState().agentAttachments).toEqual([])
    expect(panel().queryByText(/^Search/)).toBeNull()
  })

  it("says nothing of a failure on a network no longer on screen", async () => {
    const user = await open()
    await user.type(box(), "Who owns @alder{Enter}{Enter}")
    const failed = agent.ask.mock.calls[0] as unknown as [Question, () => void]
    act(() => useStudio.setState({ networkKey: "electric" }))
    act(() => failed[1]())
    expect(useStudio.getState().agentDraft).toBeNull()
  })

  it("ends picking on Esc from the message box", async () => {
    const user = await open()
    act(() => useStudio.getState().setAgentPicking(true))
    await user.click(box())
    await user.keyboard("{Escape}")
    expect(useStudio.getState().agentPicking).toBe(false)
  })

  it("finds a thing by its code", async () => {
    const user = await open()
    await user.type(box(), "@P-002")
    expect(
      panel()
        .getAllByRole("option")
        .map((o) => o.textContent)
    ).toEqual(["South line2 sections"])
  })

  it("offers first what is in front of the person", async () => {
    agent.turns = [
      {
        id: "q0",
        question: { words: "Which touch?", about: [], network: "gas" },
        answer: {
          version: 5,
          checked: true,
          statements: [
            {
              kind: "answer",
              text: "Alder to Birch and Birch to Cedar.",
              refs: [
                { type: "feature", id: "s-1" },
                { type: "feature", id: "s-2" },
              ],
            },
          ],
        },
        tools: [],
        steps: [],
      },
    ]
    const user = await open()
    act(() => {
      useStudio.getState().select(["s-1", "s-3"])
      useStudio.getState().setClicked({ kind: "pipeline", id: "p-1" })
    })
    await user.type(box(), "@")
    const here = within(panel().getByRole("group", { name: "Here now" }))
    expect(here.getAllByRole("option").map((o) => o.textContent)).toEqual([
      "2 sectionsselected",
      "2 sectionsfrom the last answer",
      "North lineopen in Details",
    ])
    expect(panel().queryByRole("group", { name: "Sections" })).toBeNull()
    await user.keyboard("{Enter}")
    expect(box()).toHaveValue("@2 sections ")
  })

  it("starts picking on the map from the list", async () => {
    const user = await open()
    await user.type(box(), "@")
    await user.click(panel().getByRole("option", { name: /Pick on the map/ }))
    expect(useStudio.getState().agentPicking).toBe(true)
    expect(box()).toHaveValue("")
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

  it("keeps a tag in its words, and does not say it again above", async () => {
    asked({ kind: "pipeline", id: "p-1" }, { kind: "section", id: "s-3" })
    const [turn] = agent.turns as { question: Question }[]
    turn.question = {
      ...turn.question,
      words: "Who owns North line?",
      tags: [{ start: 9, end: 19, kind: "pipeline", ids: ["p-1"] }],
    }
    await open()
    const log = within(panel().getByRole("log"))
    const sent = screen.getByRole("log").querySelector("[data-tag]")
    expect(sent).toHaveTextContent("North line")
    expect(log.queryByTitle(/North line/)).toBeNull()
    expect(log.getByTitle("Dale to Elm")).toBeVisible()
  })
})
