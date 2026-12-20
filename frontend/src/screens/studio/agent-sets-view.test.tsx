import { act, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { AgentTurn } from "@/data/agent/use-agent"
import { parseNetwork } from "@/data/schema"
import { testNetwork } from "@/test/network"
import { openAgent } from "@/test/open-agent"

import { chatRule } from "./map/selection-bar"
import { StudioScreen } from "./studio-screen"
import { useCamera, useStudio } from "./studio-store"

/*
 * The Agent sets the view (Figma section 33; plan 2026-12-06-004), through
 * the screen: a question tells the Agent what the screen shows; an answer
 * that arrives with a change to the view told for is made at once; one the
 * thread already held never is. On the invented test network.
 */

const service = vi.hoisted(() => ({
  working: false,
  turns: [] as unknown[],
  listeners: new Set<() => void>(),
  subscribe(listener: () => void) {
    service.listeners.add(listener)
    return () => service.listeners.delete(listener)
  },
  set(working: boolean, turns?: unknown[]) {
    service.working = working
    if (turns) service.turns = turns
    service.listeners.forEach((listener) => listener())
  },
  ask: vi.fn<(question: unknown, onFailed?: () => void) => Promise<void>>(() =>
    Promise.resolve()
  ),
}))

vi.mock("@/data/load-network", async (original) => ({
  ...(await original<typeof import("@/data/load-network")>()),
  dataSource: () => "store",
  loadNetwork: () => Promise.resolve(parseNetwork(testNetwork())),
}))
vi.mock("./map/map-area", () => ({ MapArea: () => null }))
vi.mock("@/data/agent/use-agent", async () => {
  const { useSyncExternalStore } = await import("react")
  return {
    useSharedThread: () => "ready",
    useAgent: () => ({
      turns: useSyncExternalStore(service.subscribe, () => service.turns),
      liveSteps: [],
      carried: 0,
      ask: service.ask,
      stop: () => Promise.resolve(),
      clear: () => Promise.resolve(),
      working: useSyncExternalStore(service.subscribe, () => service.working),
      error: null,
    }),
  }
})

const WORDS = "select the sections in Calder County"

const answered = (told: boolean): AgentTurn[] => [
  {
    id: "q-1",
    question: { words: WORDS, about: [], network: "gas" },
    tools: ["find_sections"],
    steps: [],
    answer: {
      version: 3,
      checked: true,
      carried: [],
      statements: [
        {
          kind: "view_change",
          text: "Found 2 sections in Calder County, for Studio to select.",
          refs: [],
          view: {
            id: "v-1",
            told,
            select: "replace",
            section_ids: ["s-1", "s-2"],
            rule: "in Calder County",
            cut_short: false,
            parts: [],
            settings: [],
          },
        },
      ],
    },
  },
]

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
  const user = userEvent.setup()
  const agent = screen.getByRole("complementary", { name: "Agent" })
  return { user, agent, box: within(agent).getByRole("textbox") }
}

const selected = () => [...useStudio.getState().selection].sort()

beforeEach(() => {
  // jsdom does not scroll; the conversation keeps its newest turn in view.
  Element.prototype.scrollTo = () => undefined
  localStorage.clear()
  window.history.replaceState(null, "", "/")
  useStudio.setState(useStudio.getInitialState(), true)
  useCamera.setState(useCamera.getInitialState(), true)
  service.working = false
  service.turns = []
  service.ask.mockClear()
})

describe("the Agent sets the view", () => {
  it("tells the Agent what the screen shows, in counts and words", async () => {
    const { user, box } = await open()
    act(() =>
      useStudio.setState({ chosen: { kind: "unplaced" }, lengthFrom: 5 })
    )

    await user.type(box, `${WORDS}{Enter}`)

    await waitFor(() => expect(service.ask).toHaveBeenCalledOnce())
    const [question] = service.ask.mock.calls[0] as unknown as [
      { view: { filters: string[] } },
    ]
    expect(question).toMatchObject({
      words: WORDS,
      view: { selected: 0, chosen: "Unplaced" },
    })
    expect(question.view.filters).toHaveLength(1)
    expect(JSON.stringify(question.view)).not.toMatch(/s-\d/)
  })

  it("makes a change told for when its answer arrives, and attaches nothing", async () => {
    const { agent } = await open()

    act(() => service.set(true))
    act(() => service.set(false, answered(true)))

    await waitFor(() => expect(selected()).toEqual(["s-1", "s-2"]))
    expect(
      within(agent).getByText("Selected 2 sections: in Calder County.")
    ).toBeVisible()
    expect(within(agent).getByRole("button", { name: "Undo" })).toBeVisible()
    // "These" reads the selection; no chip is added for it.
    expect(useStudio.getState().agentAttachments).toEqual([])
    // What came of it is recorded in the thread.
    await waitFor(() =>
      expect(service.ask).toHaveBeenCalledWith(
        expect.objectContaining({
          action: {
            kind: "outcome",
            offer: "v-1",
            state: "done",
            detail: "Selected 2 sections: in Calder County.",
          },
        }),
        expect.anything()
      )
    )
  })

  it("says the rule that made the selection with the next question", async () => {
    const { user, box } = await open()
    act(() => service.set(true))
    act(() => service.set(false, answered(true)))
    await waitFor(() => expect(selected()).toHaveLength(2))
    service.ask.mockClear()

    await user.type(box, "of these, only the ones with no owner{Enter}")

    await waitFor(() => expect(service.ask).toHaveBeenCalled())
    expect(service.ask.mock.calls.at(-1)![0]).toMatchObject({
      about: [],
      view: { selected: 2, selected_by: "in Calder County" },
    })
  })

  it("never makes a change the thread already held when Studio opened", async () => {
    service.turns = answered(true)
    const { agent } = await open()

    expect(selected()).toEqual([])
    expect(
      within(agent).getByRole("button", { name: "Select these 2" })
    ).toBeVisible()
    expect(service.ask).not.toHaveBeenCalled()
  })

  it("a question's answer only offers the set", async () => {
    const { user, agent } = await open()
    act(() => service.set(true))
    act(() => service.set(false, answered(false)))

    expect(selected()).toEqual([])
    await user.click(
      within(agent).getByRole("button", { name: "Select these 2" })
    )

    expect(selected()).toEqual(["s-1", "s-2"])
  })
})

describe("the bar on the map", () => {
  const rule = () => chatRule(useStudio.getState())

  it("says the rule beside the count while the selection is the chat's", () => {
    useStudio.getState().applyChatView({
      id: "v-1",
      select: ["s-1", "s-2", "s-4"],
      rule: "in Calder County",
    })
    expect(rule()).toBe("in Calder County")

    useStudio.getState().select(["s-1", "s-3"])
    expect(rule()).toBe("")
  })
})
