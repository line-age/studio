import { act, render, screen, within, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { parseNetwork } from "@/data/schema"
import { evidenceNetwork } from "@/test/network"
import { openAgent } from "@/test/open-agent"

import { StudioScreen } from "./studio-screen"
import { useCamera, useStudio } from "./studio-store"

/*
 * The Agent speaks in three parts (redesign Figma, AgentPanel `10:798`):
 * the person's message on the right, done lines for what it did, waiting
 * rows for what saves or costs, and one working line while it works, which
 * Esc stops. The header names the chat; New chat asks in a waiting row,
 * never a window. Invented data.
 */

const agent = vi.hoisted(() => ({
  working: false,
  stop: vi.fn(() => Promise.resolve()),
  clear: vi.fn(() => Promise.resolve()),
  turns: [] as unknown[],
  liveSteps: [] as { text: string; done: boolean }[],
}))

const turn = {
  id: "q1",
  question: {
    words: "Who owns Alder to Birch?",
    about: [{ kind: "section", id: "s-1" }],
    network: "gas",
  },
  tools: ["read_feature"],
  steps: [
    { text: "Read 1 section", done: true },
    { text: "Checking the answer", done: true },
  ],
  answer: {
    version: 4,
    checked: true,
    statements: [
      {
        kind: "change_offer",
        text: "Add Unnamed section to North line",
        refs: [],
        change: {
          id: "offer-1",
          kind: "add",
          section_ids: ["s-4"],
          pipeline_id: "p-1",
          left_out: [],
          basis: [{ section_id: "s-4", pipeline_id: null }],
        },
      },
    ],
  },
}

vi.mock("@/data/load-network", async (original) => ({
  ...(await original<typeof import("@/data/load-network")>()),
  dataSource: () => "store",
  loadNetwork: () => Promise.resolve(parseNetwork(evidenceNetwork())),
}))
vi.mock("./map/map-area", () => ({ MapArea: () => null }))
vi.mock("@/data/agent/use-agent", () => ({
  useSharedThread: () => "ready",
  useAgent: () => ({
    turns: agent.turns,
    liveSteps: agent.liveSteps,
    ask: () => Promise.resolve(),
    stop: agent.stop,
    clear: agent.clear,
    working: agent.working,
    error: null,
  }),
}))

async function open() {
  await act(async () => {
    render(<StudioScreen />)
  })
  await openAgent()
  // The conversation's code comes in its own chunk.
  await waitFor(
    () => expect(screen.queryByText("Reading the conversation")).toBeNull(),
    { timeout: 10_000 }
  )
  return {
    user: userEvent.setup(),
    panel: within(screen.getByRole("complementary", { name: "Agent" })),
  }
}

beforeEach(() => {
  Element.prototype.scrollTo = () => undefined
  localStorage.clear()
  window.history.replaceState(null, "", "/")
  useStudio.setState(useStudio.getInitialState(), true)
  useCamera.setState(useCamera.getInitialState(), true)
  agent.working = false
  agent.turns = [turn]
  agent.liveSteps = []
  agent.stop.mockClear()
  agent.clear.mockClear()
})

describe("the Agent panel", () => {
  it("names the chat by its first question, with New chat and Close", async () => {
    const { panel } = await open()
    expect(
      panel.getByRole("heading", { name: "Who owns Alder to Birch?" })
    ).toBeVisible()
    expect(panel.getByRole("button", { name: "New chat" })).toBeVisible()
    expect(panel.getByRole("button", { name: "Close the Agent" })).toBeVisible()
  })

  it("shows the message, a done line for what it read, and a waiting row", async () => {
    const { panel } = await open()
    const log = within(panel.getByRole("log"))
    expect(log.getByText("Who owns Alder to Birch?")).toBeVisible()
    expect(log.getByRole("button", { name: /^Read 1 thing/ })).toBeVisible()
    const row = log.getByRole("article", {
      name: "Add Unnamed section to North line",
    })
    expect(within(row).getByRole("button", { name: "Approve" })).toBeVisible()
    expect(within(row).getByRole("button", { name: "Decline" })).toBeVisible()
  })

  it("asks before a new chat in a waiting row, never a window", async () => {
    const { user, panel } = await open()
    await user.click(panel.getByRole("button", { name: "New chat" }))
    expect(screen.queryByRole("dialog")).toBeNull()
    const row = panel.getByRole("article", {
      name: "Clear your chat and start a new one?",
    })
    await user.click(within(row).getByRole("button", { name: "Cancel" }))
    expect(panel.queryByRole("article", { name: /Clear your chat/ })).toBeNull()
    expect(agent.clear).not.toHaveBeenCalled()
  })

  it("is one working line while it works, and Esc stops it", async () => {
    agent.working = true
    agent.turns = [{ ...turn, answer: null, steps: [] }]
    agent.liveSteps = [{ text: "Reading the section", done: false }]
    const { user, panel } = await open()
    expect(panel.getByRole("status")).toHaveTextContent("Reading the section")
    expect(panel.getByText("(esc to cancel)")).toBeVisible()
    await user.click(panel.getByRole("textbox"))
    await user.keyboard("{Escape}")
    expect(agent.stop).toHaveBeenCalledOnce()
  })

  it("shows only what is attached in the composer: no network chip, no example", async () => {
    const { panel } = await open()
    expect(panel.queryByText(/^@ /)).toBeNull()
    expect(panel.queryByText(/to use this example/)).toBeNull()
  })
})
