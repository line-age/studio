import { act, render, screen, within, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { AgentTurn } from "@/data/agent/use-agent"
import { parseNetwork } from "@/data/schema"
import { testNetwork } from "@/test/network"
import { openAgent } from "@/test/open-agent"

import { StudioScreen } from "./studio-screen"
import { useCamera, useStudio } from "./studio-store"

/*
 * A next step (Figma section 34), through the screen: a press is sent as an
 * action, and the card it brings follows the line, with no message of the
 * person's above it. On the invented test network.
 */

const service = vi.hoisted(() => ({
  turns: [] as unknown[],
  ask: vi.fn<(question: unknown) => Promise<void>>(() => Promise.resolve()),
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
    turns: service.turns,
    liveSteps: [],
    carried: 0,
    ask: service.ask,
    stop: () => Promise.resolve(),
    clear: () => Promise.resolve(),
    working: false,
    error: null,
  }),
}))

const LABEL = "Search our sources for the owner"

const asked: AgentTurn = {
  id: "q-1",
  question: {
    words: "Who owned it?",
    about: [{ kind: "section", id: "s-4" }],
    network: "gas",
  },
  tools: [],
  steps: [],
  answer: {
    version: 3,
    checked: true,
    carried: [],
    statements: [
      {
        kind: "unknown",
        text: "Store holds no owner for it.",
        refs: [],
        way: [
          {
            id: "w-1",
            kind: "search",
            label: LABEL,
            section_id: "s-4",
            attribute: "owner",
          },
        ],
      },
    ],
  },
}

const pressed: AgentTurn = {
  id: "q-2",
  question: {
    words: LABEL,
    about: [{ kind: "section", id: "s-4" }],
    network: "gas",
    action: { kind: "way", offer: "w-1" },
  },
  tools: [],
  steps: [],
  answer: {
    version: 3,
    checked: true,
    carried: [],
    statements: [
      {
        kind: "search_offer",
        text: LABEL,
        refs: [],
        search: {
          id: "o-1",
          section_id: "s-4",
          attributes: ["owner"],
          years: [1931, 1932],
          places: ["Alder"],
          from_line: true,
          ready: true,
          ruled_out: [],
          web_searches: 6,
          pages: 6,
          line_type: "natural gas",
        },
      },
    ],
  },
}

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
  return { user, agent: screen.getByRole("complementary", { name: "Agent" }) }
}

beforeEach(() => {
  Element.prototype.scrollTo = () => undefined
  localStorage.clear()
  window.history.replaceState(null, "", "/")
  useStudio.setState(useStudio.getInitialState(), true)
  useCamera.setState(useCamera.getInitialState(), true)
  service.turns = []
  service.ask.mockClear()
})

describe("a next step, in the conversation", () => {
  it("sends a press as an action, with the way's id", async () => {
    service.turns = [asked]
    const { user, agent } = await open()
    await user.click(within(agent).getByRole("button", { name: LABEL }))
    expect(service.ask).toHaveBeenCalledWith(
      expect.objectContaining({ action: { kind: "way", offer: "w-1" } })
    )
  })

  it("shows the card a press brought under the line, and no message of the person's", async () => {
    service.turns = [asked, pressed]
    const { agent } = await open()
    const log = within(within(agent).getByRole("log"))
    expect(log.getByText("Store holds no owner for it.")).toBeVisible()
    // The line keeps its words and loses its button: the card is below it.
    expect(log.queryByRole("button", { name: LABEL })).toBeNull()
    expect(log.getByRole("button", { name: "Search" })).toBeVisible()
    // The search's card, and no message of the person's with the line's words.
    expect(log.getByRole("region", { name: /^Find a source: / })).toBeVisible()
    expect(log.queryAllByText(LABEL)).toHaveLength(0)
  })
})
