import { act, render, screen, within, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { parseNetwork } from "@/data/schema"
import { evidenceNetwork } from "@/test/network"
import { openAgent } from "@/test/open-agent"

// The conversation's code, loaded at collection rather than by the screen's
// lazy import inside the first test, whose wait for "Reading the
// conversation" to go it would otherwise spend under a full run's load (as
// agent-widget-select's did).
import "./panels/agent-conversation"
import { StudioScreen } from "./studio-screen"
import { useCamera, useStudio } from "./studio-store"

/*
 * The Agent's working states in the thread (Figma "Agent: working states",
 * `127:244`; plan 003, C4): one working line, always last, in one of its
 * states; a plan when more than one tool runs; each tool that ended leaves
 * its line; a stopped question offers Go on; a card waiting for a press is
 * counted above the message box. Invented data.
 */

type Step = {
  text: string
  done: boolean
  by?: string
  tool?: string
  phase?: string
  plan?: boolean
  waiting?: boolean
  failed?: boolean
  nothing?: boolean
}

const agent = vi.hoisted(() => ({
  working: true,
  turns: [] as unknown[],
  liveSteps: [] as Step[],
  ask: vi.fn(() => Promise.resolve()),
  stop: vi.fn(() => Promise.resolve()),
}))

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
    ask: agent.ask,
    stop: agent.stop,
    clear: () => Promise.resolve(),
    working: agent.working,
    error: null,
  }),
}))

const question = {
  words: "How many sections by owner?",
  about: [],
  network: "gas",
}
const asked = { id: "q1", question, tools: [], steps: [], answer: null }

async function open() {
  let view: ReturnType<typeof render> | undefined
  await act(async () => {
    view = render(<StudioScreen />)
  })
  await openAgent()
  await waitFor(
    () => expect(screen.queryByText("Reading the conversation")).toBeNull(),
    { timeout: 10_000 }
  )
  return {
    user: userEvent.setup(),
    log: within(screen.getByRole("log")),
    rerender: () => view?.rerender(<StudioScreen />),
  }
}

const count = (more: Partial<Step> = {}): Step => ({
  text: "count",
  done: false,
  phase: "tool",
  tool: "count",
  ...more,
})

beforeEach(() => {
  Element.prototype.scrollTo = () => undefined
  localStorage.clear()
  window.history.replaceState(null, "", "/")
  useStudio.setState(useStudio.getInitialState(), true)
  useCamera.setState(useCamera.getInitialState(), true)
  agent.working = true
  agent.turns = [asked]
  agent.liveSteps = []
  agent.ask.mockClear()
  agent.stop.mockClear()
})

describe("Esc while the Agent works", () => {
  it("stops it from the message box", async () => {
    const { user } = await open()
    await user.click(screen.getByLabelText("Message to the Agent"))
    await user.keyboard("{Escape}")
    expect(agent.stop).toHaveBeenCalledTimes(1)
  })

  it("stops it when nothing has focus, as after a pressed button went away", async () => {
    const { user } = await open()
    ;(document.activeElement as HTMLElement | null)?.blur()
    expect(document.activeElement).toBe(document.body)
    await user.keyboard("{Escape}")
    expect(agent.stop).toHaveBeenCalledTimes(1)
  })

  it("stops it from another part of the screen, as after a click there", async () => {
    const { user } = await open()
    act(() => screen.getByRole("button", { name: "Help" }).focus())
    await user.keyboard("{Escape}")
    await waitFor(() => expect(agent.stop).toHaveBeenCalledTimes(1))
  })

  it("leaves it running when Esc is for a field or an open menu", async () => {
    const { user } = await open()
    await user.click(screen.getByRole("button", { name: "Search pipelines" }))
    await user.click(screen.getByRole("searchbox"))
    await user.keyboard("{Escape}")
    await user.click(screen.getByRole("button", { name: "Help" }))
    await screen.findByRole("menu")
    await user.keyboard("{Escape}")
    await act(() => new Promise((done) => setTimeout(done, 10)))
    expect(agent.stop).not.toHaveBeenCalled()
  })
})

describe("the working line", () => {
  it("is Thinking, with no tool icon, before a tool is chosen", async () => {
    agent.liveSteps = [
      { text: "Reading the data", done: false, phase: "thinking" },
    ]
    const { log } = await open()
    const line = log.getByRole("status")
    expect(line).toHaveTextContent("Thinking")
    expect(line).toHaveTextContent("esc to cancel")
    expect(within(line).queryByTestId("tool-icon")).toBeNull()
  })

  it("names a running tool by its words and icon, never its code name", async () => {
    agent.liveSteps = [count({ text: "count_sections" })]
    const { log } = await open()
    const line = log.getByRole("status")
    expect(line).toHaveTextContent("Counting")
    expect(line).not.toHaveTextContent("count_sections")
    expect(within(line).getByTestId("tool-icon")).toBeInTheDocument()
  })

  it("is Planning n steps while a plan has not started", async () => {
    agent.liveSteps = [
      { text: "Writing the answer", done: true, phase: "thinking" },
      count({ plan: true, waiting: true }),
      { ...count({ plan: true, waiting: true }), tool: "store" },
    ]
    const { log } = await open()
    expect(log.getByRole("status")).toHaveTextContent("Planning 2 steps")
    const plan = within(log.getByRole("region", { name: "Plan" }))
    expect(plan.getByText("2 steps")).toBeVisible()
    expect(plan.getAllByRole("listitem")).toHaveLength(2)
  })

  it("ticks a plan off as each tool ends, and the ended one leaves its line", async () => {
    agent.liveSteps = [
      { ...count({ plan: true, done: true }), tool: "store" },
      count({ plan: true }),
    ]
    const { log } = await open()
    const plan = within(log.getByRole("region", { name: "Plan" }))
    expect(plan.getByText("1 of 2 done")).toBeVisible()
    expect(plan.getByRole("listitem", { current: "step" })).toHaveTextContent(
      "Counting"
    )
    expect(log.getByText("Read the records")).toBeVisible()
    expect(log.getByRole("status")).toHaveTextContent("Counting")
  })

  it("has no plan for one tool", async () => {
    agent.liveSteps = [count()]
    const { log } = await open()
    expect(log.queryByRole("region", { name: "Plan" })).toBeNull()
  })

  it("says a tool that found nothing, after what it did", async () => {
    agent.liveSteps = [
      count({ done: true, nothing: true }),
      { text: "Reading the result", done: false, phase: "reading" },
    ]
    const { log } = await open()
    expect(
      log.getByText("Counted from the records: nothing found")
    ).toBeVisible()
  })

  it("says a tool that failed and that nothing was changed", async () => {
    agent.liveSteps = [
      count({ done: true, failed: true }),
      { text: "Reading the result", done: false, phase: "reading" },
    ]
    const { log } = await open()
    expect(log.getByText("Couldn't count. Nothing was changed.")).toBeVisible()
  })

  it("keeps the line before it while reading the result is quick", async () => {
    agent.liveSteps = [count()]
    const { log, rerender } = await open()
    expect(log.getByRole("status")).toHaveTextContent("Counting")
    agent.liveSteps = [
      count({ done: true }),
      { text: "Reading the result", done: false, phase: "reading" },
    ]
    act(() => {
      rerender()
    })
    // Under 400 ms the line still says what ran before.
    expect(log.getByRole("status")).toHaveTextContent("Counting")
    await waitFor(() =>
      expect(log.getByRole("status")).toHaveTextContent("Reading the result")
    )
  })
})

describe("how a step ends", () => {
  it("offers Go on for a question stopped before its answer, which asks it again", async () => {
    agent.working = false
    const { user, log } = await open()
    expect(
      log.getByText("Stopped before an answer. Nothing was changed.")
    ).toBeVisible()
    await user.click(log.getByRole("button", { name: "Go on" }))
    expect(agent.ask).toHaveBeenCalledWith(
      expect.objectContaining({ words: question.words })
    )
  })

  it("says above the message box that a card waits for a press", async () => {
    agent.working = false
    agent.turns = [
      {
        ...asked,
        answer: {
          version: 5,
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
      },
    ]
    await open()
    const line = within(
      screen.getByRole("complementary", { name: "Agent" })
    ).getByRole("status")
    expect(line).toHaveTextContent("1 waiting for you")
    expect(line).not.toHaveTextContent("esc to cancel")
  })

  it("has no waiting line once the card was answered", async () => {
    agent.working = false
    agent.turns = []
    await open()
    expect(screen.queryByText(/waiting for you/)).toBeNull()
  })

  it("keeps the plan with the answer, folded as n steps, done", async () => {
    agent.working = false
    agent.turns = [
      {
        ...asked,
        steps: [
          { ...count({ plan: true, done: true }), tool: "store" },
          count({ plan: true, done: true }),
          { text: "Checking the answer", done: true },
        ],
        answer: {
          version: 5,
          checked: true,
          statements: [
            { kind: "answer", text: "There are 20 sections.", refs: [] },
          ],
        },
      },
    ]
    const { user, log } = await open()
    const plan = within(log.getByRole("region", { name: "Plan" }))
    const fold = plan.getByRole("button", { name: /2 steps, done/ })
    expect(fold).toHaveAttribute("aria-expanded", "false")
    await user.click(fold)
    expect(plan.getAllByRole("listitem")).toHaveLength(2)
    // The plan's steps are not repeated among what was read.
    await user.click(log.getByRole("button", { name: /Wrote and checked/ }))
    expect(log.queryByText("store")).toBeNull()
  })

  it("leaves a plan open with the step that never ran marked stopped", async () => {
    agent.working = false
    agent.turns = [
      {
        ...asked,
        steps: [
          { ...count({ plan: true, done: true }), tool: "store" },
          count({ plan: true, done: true, waiting: true }),
        ],
        answer: {
          version: 5,
          checked: true,
          statements: [
            { kind: "answer", text: "There are 20 sections.", refs: [] },
          ],
        },
      },
    ]
    const { log } = await open()
    const plan = within(log.getByRole("region", { name: "Plan" }))
    expect(plan.getByText("1 of 2 done")).toBeVisible()
    expect(plan.getByText(/stopped/)).toBeInTheDocument()
  })
})
