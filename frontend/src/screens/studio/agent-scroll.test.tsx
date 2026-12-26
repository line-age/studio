import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { parseNetwork } from "@/data/schema"
import { evidenceNetwork } from "@/test/network"
import { openAgent } from "@/test/open-agent"

import "./panels/agent-conversation"
import { StudioScreen } from "./studio-screen"
import { useCamera, useStudio } from "./studio-store"

const agent = vi.hoisted(() => ({
  working: false,
  turns: [] as unknown[],
  liveSteps: [] as unknown[],
  error: null as string | null,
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
    ...agent,
    ask: () => Promise.resolve(),
    stop: () => Promise.resolve(),
    clear: () => Promise.resolve(),
  }),
}))

const VIEW = 400
const TURN = 1000
const ANSWER_AT = 60

const turn = (n: number, statements: unknown[] | null, action?: unknown) => ({
  id: `q${n}`,
  question: { words: `Question ${n}`, about: [], network: "gas", action },
  tools: [],
  steps: [],
  answer: statements && { version: 5, checked: true, statements },
})
const said = (n: number) => [{ kind: "answer", text: `Answer ${n}.`, refs: [] }]
const offer = (n: number) => ({
  kind: "change_offer",
  text: `Add Unnamed section to North line ${n}`,
  refs: [],
  change: {
    id: `offer-${n}`,
    kind: "add",
    section_ids: ["s-4"],
    pipeline_id: "p-1",
    left_out: [],
    basis: [{ section_id: "s-4", pipeline_id: null }],
  },
})

function layOut() {
  const drawn = (log: Element) => [
    ...log.querySelectorAll("[data-turn]:not(:empty)"),
  ]
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(VIEW)
  vi.spyOn(HTMLElement.prototype, "scrollHeight", "get").mockImplementation(
    function (this: HTMLElement) {
      return Math.max(VIEW, drawn(this).length * TURN)
    }
  )
  vi.spyOn(HTMLElement.prototype, "offsetTop", "get").mockImplementation(
    function (this: HTMLElement) {
      const log = this.closest('[role="log"]')
      const own = this.closest("[data-turn]")
      if (!log || !own) return 0
      return drawn(log).indexOf(own) * TURN + (own === this ? 0 : ANSWER_AT)
    }
  )
  Element.prototype.scrollTo = function (this: Element, to?: unknown) {
    this.scrollTop = (to as { top: number }).top
  } as typeof Element.prototype.scrollTo
}

async function open() {
  let view: ReturnType<typeof render> | undefined
  await act(async () => {
    view = render(<StudioScreen />)
  })
  await openAgent()
  const log = await screen.findByRole("log", {}, { timeout: 10_000 })
  return {
    user: userEvent.setup(),
    log,
    panel: within(screen.getByRole("complementary", { name: "Agent" })),
    scroll: (top: number) => {
      log.scrollTop = top
      fireEvent.scroll(log)
    },
    grow: (change: Partial<typeof agent>) => {
      Object.assign(agent, change)
      act(() => view?.rerender(<StudioScreen />))
    },
  }
}

const newAnswer = () => screen.queryByRole("button", { name: "New answer" })

beforeEach(() => {
  layOut()
  localStorage.clear()
  window.history.replaceState(null, "", "/")
  useStudio.setState(useStudio.getInitialState(), true)
  useCamera.setState(useCamera.getInitialState(), true)
  agent.working = false
  agent.liveSteps = []
  agent.error = null
  agent.turns = [turn(1, said(1)), turn(2, said(2))]
})
afterEach(() => {
  vi.restoreAllMocks()
})

describe("where the chat stands as it grows", () => {
  it("opens at the start of the last answer when it is longer than the chat", async () => {
    const { log } = await open()
    expect(log.scrollTop).toBe(TURN - 8)
  })

  it("stays where the person reads while the Agent works, then offers the new answer", async () => {
    const { user, log, scroll, grow } = await open()
    grow({ turns: [...agent.turns, turn(3, null)], working: true })
    expect(log.scrollTop).toBe(2 * TURN - 8)
    scroll(200)
    grow({ liveSteps: [{ text: "Reading the section", done: false }] })
    expect(log.scrollTop).toBe(200)
    expect(newAnswer()).toBeNull()

    grow({
      turns: [...agent.turns.slice(0, 2), turn(3, said(3))],
      working: false,
      liveSteps: [],
    })
    expect(log.scrollTop).toBe(200)
    await user.click(screen.getByRole("button", { name: "New answer" }))
    expect(log.scrollTop).toBe(2 * TURN + ANSWER_AT - 8)
    expect(newAnswer()).toBeNull()
    expect(log).toHaveFocus()
  })

  it("takes the offer away once the person scrolls to the answer", async () => {
    const { scroll, grow } = await open()
    scroll(200)
    grow({
      turns: [...agent.turns, turn(3, said(3), { kind: "way", offer: "w" })],
    })
    expect(newAnswer()).toBeVisible()
    scroll(2 * TURN)
    expect(newAnswer()).toBeNull()
  })

  it("goes to a question just asked, wherever the person was", async () => {
    const { log, scroll, grow } = await open()
    scroll(0)
    grow({ turns: [...agent.turns, turn(3, null)], working: true })
    expect(log.scrollTop).toBe(2 * TURN - 8)
  })

  it("does not move up when a card at the end is pressed", async () => {
    const { log, scroll, grow } = await open()
    scroll(2 * TURN - VIEW)
    grow({
      turns: [
        ...agent.turns,
        turn(3, null, { kind: "outcome", offer: "x", state: "done" }),
      ],
    })
    expect(log.scrollTop).toBe(2 * TURN - VIEW)
  })

  it("shows a change started from a menu, at the foot of the chat", async () => {
    const { log, panel, scroll } = await open()
    scroll(0)
    act(() => useStudio.getState().edit({ kind: "make", sectionIds: ["s-4"] }))
    expect(log.scrollTop).toBe(2 * TURN - VIEW)
    expect(panel.getByText("1 waiting for you")).toBeVisible()
  })

  it("goes to a question just asked while a change from a menu waits", async () => {
    const { user, log, scroll, grow } = await open()
    act(() => useStudio.getState().edit({ kind: "make", sectionIds: ["s-4"] }))
    scroll(0)
    grow({ turns: [...agent.turns, turn(3, null)], working: true })
    expect(log.scrollTop).toBe(2 * TURN - 8)
    grow({ liveSteps: [{ text: "Reading the section", done: false }] })
    expect(log.scrollTop).toBe(2 * TURN - 8)

    scroll(200)
    grow({
      turns: [...agent.turns.slice(0, 2), turn(3, said(3))],
      working: false,
      liveSteps: [],
    })
    expect(log.scrollTop).toBe(200)
    await user.click(screen.getByRole("button", { name: "New answer" }))
    expect(log.scrollTop).toBe(2 * TURN + ANSWER_AT - 8)
  })

  it("keeps a change from a menu in view while the saved chat loads", async () => {
    const saved = agent.turns
    agent.turns = []
    const { log, grow } = await open()
    act(() => useStudio.getState().edit({ kind: "make", sectionIds: ["s-4"] }))
    grow({ turns: saved })
    expect(log.scrollTop).toBe(2 * TURN - VIEW)
  })

  it("says the Agent could not answer beside the message box, wherever the person reads", async () => {
    const { log, panel, scroll, grow } = await open()
    scroll(200)
    grow({ error: "Error: unreachable" })
    expect(panel.getByRole("alert")).toHaveTextContent(
      "The Agent could not answer"
    )
    expect(within(log).queryByText(/could not answer/)).toBeNull()
  })
})

describe("what waits for the person", () => {
  it("is counted after another question, and Show next goes round the cards", async () => {
    const scrolled: Element[] = []
    Element.prototype.scrollIntoView = function (this: Element) {
      scrolled.push(this)
    }
    agent.turns = [turn(1, [offer(1)]), turn(2, [offer(2)]), turn(3, said(3))]
    const { user, panel } = await open()
    expect(panel.getByText("2 waiting for you")).toBeVisible()
    const next = panel.getByRole("button", { name: "Show next" })
    await user.click(next)
    expect(document.activeElement).toHaveTextContent("North line 1")
    await user.click(next)
    expect(document.activeElement).toHaveTextContent("North line 2")
    await user.click(next)
    expect(document.activeElement).toHaveTextContent("North line 1")
    expect(scrolled).toHaveLength(3)
  })

  it("asks about a new chat beside the message box, not inside the scrolled log", async () => {
    const { user, log, panel } = await open()
    await user.click(panel.getByRole("button", { name: "New chat" }))
    const name = "Clear your chat and start a new one?"
    await waitFor(() =>
      expect(panel.getByRole("article", { name })).toBeVisible()
    )
    expect(within(log).queryByRole("article", { name })).toBeNull()
  })
})
