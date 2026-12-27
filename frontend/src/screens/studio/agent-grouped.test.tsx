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
 * An answer about several sections (Figma section 13, frame B): its statements
 * grouped under each section, the store reads folded above, the sections it
 * did not go into listed after, each opening on its own. Invented data.
 */

const turn = vi.hoisted(() => ({
  id: "q1",
  question: {
    words: "What do we know about these sections?",
    about: ["s-1", "s-2", "s-3"].map((id) => ({ kind: "section", id })),
    network: "gas",
  },
  tools: ["read_feature"],
  steps: [
    { text: "Read 3 sections", done: true },
    { text: "Checking the answer", done: true },
  ],
  answer: {
    version: 1,
    checked: true,
    statements: [
      {
        kind: "worked_out",
        text: "Alder to Birch is first shown on the 1932 map.",
        refs: [{ type: "feature", id: "s-1", label: "Alder to Birch" }],
      },
      {
        kind: "fact",
        text: "The owner is Example Gas Co., by 1932.",
        refs: [
          {
            type: "claim",
            id: "c-9",
            feature_id: "s-2",
            attribute: "owner",
            status: "accepted",
            source: "Example Gazette, p. 41",
          },
        ],
      },
    ],
  },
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
    turns: [turn],
    liveSteps: [],
    ask: () => Promise.resolve(),
    stop: () => Promise.resolve(),
    clear: () => Promise.resolve(),
    working: false,
    error: null,
  }),
}))

const grouped = structuredClone(turn.answer.statements)
const about = structuredClone(turn.question.about)

beforeEach(() => {
  turn.answer.statements = structuredClone(grouped)
  turn.question.about = structuredClone(about)
  delete (turn.answer as { carried?: unknown }).carried
  Element.prototype.scrollTo = () => undefined
  localStorage.clear()
  window.history.replaceState(null, "", "/")
  useStudio.setState(useStudio.getInitialState(), true)
  useCamera.setState(useCamera.getInitialState(), true)
})

describe("an answer about several sections", () => {
  it("groups statements by section, folds the reads, and lists the rest", async () => {
    await act(async () => {
      render(<StudioScreen />)
    })
    await openAgent()
    // The conversation's code comes in its own chunk.
    await waitFor(
      () => expect(screen.queryByText("Reading the conversation")).toBeNull(),
      { timeout: 10_000 }
    )
    const answer = screen.getByRole("article", { name: "The Agent's answer" })
    expect(
      within(answer).getByRole("button", { name: /Read 3 things/ })
    ).toBeInTheDocument()
    expect(
      within(answer).getByRole("region", { name: "Alder to Birch" })
    ).toHaveTextContent("Inferred · Alder to Birch is first shown")
    expect(
      within(answer).getByRole("region", { name: "Birch to Cedar" })
    ).toHaveTextContent("The owner is Example Gas Co., by 1932.1")
    expect(
      within(answer).getByRole("region", { name: "Sources" })
    ).toHaveTextContent("Example Gazette, p. 41")
    // s-3 has no statement: listed after, and it opens.
    expect(answer).toHaveTextContent("1 more section is not in this answer.")
    await userEvent.click(
      within(answer).getByRole("button", { name: "Dale to Elm" })
    )
    expect(useStudio.getState().selection).toContain("s-3")
  })
})

describe("a line saying what the Agent cannot do yet", () => {
  it("stands alone, never grouped under the sections attached", async () => {
    turn.answer.statements = [
      {
        kind: "not_implemented",
        text: "I can say who traced one section at a time, not several at once yet. Ask about one section, or use the list's Traced by filter.",
        refs: [],
      },
    ]
    await act(async () => {
      render(<StudioScreen />)
    })
    await openAgent()
    // The conversation's code comes in its own chunk.
    await waitFor(
      () => expect(screen.queryByText("Reading the conversation")).toBeNull(),
      { timeout: 10_000 }
    )
    const answer = screen.getByRole("article", { name: "The Agent's answer" })
    // A fixed line is a done line: one grey line, what happened and what it means.
    expect(
      within(answer).getByText(
        "I can say who traced one section at a time, not several at once yet. Ask about one section, or use the list's Traced by filter."
      )
    ).toBeVisible()
    expect(within(answer).queryByRole("region")).not.toBeInTheDocument()
    expect(answer).not.toHaveTextContent("not in this answer")
  })
})

describe("an answer about the chat, with sections attached", () => {
  it("lists the earlier questions whole, never as sections left out", async () => {
    turn.answer.statements = [
      {
        kind: "asked_before",
        text: "Earlier in this chat you asked, oldest first:\n- “Who owns it?”\n- “How long is it?”",
        refs: [],
      },
    ]
    await act(async () => {
      render(<StudioScreen />)
    })
    await openAgent()
    // The conversation's code comes in its own chunk.
    await waitFor(
      () => expect(screen.queryByText("Reading the conversation")).toBeNull(),
      { timeout: 10_000 }
    )
    const answer = screen.getByRole("article", { name: "The Agent's answer" })
    expect(
      within(answer)
        .getAllByRole("listitem")
        .map((item) => item.textContent)
    ).toContain("“Who owns it?”")
    expect(within(answer).queryByRole("region")).not.toBeInTheDocument()
    expect(answer).not.toHaveTextContent("not in this answer")
  })

  it("reads a question asked again as its line, then its answer, not cut up", async () => {
    turn.answer.statements = [
      {
        kind: "asked_again",
        text: "Asked again, and read now: “Who traced this section?”",
        refs: [],
      },
      {
        kind: "traced",
        text: "Birch to Cedar was traced by Jordan Sample.",
        refs: [{ type: "feature", id: "s-2", label: "Birch to Cedar" }],
      },
    ]
    await act(async () => {
      render(<StudioScreen />)
    })
    await openAgent()
    // The conversation's code comes in its own chunk.
    await waitFor(
      () => expect(screen.queryByText("Reading the conversation")).toBeNull(),
      { timeout: 10_000 }
    )
    const answer = screen.getByRole("article", { name: "The Agent's answer" })
    expect(answer).toHaveTextContent(
      /Asked again, and read now: “Who traced this section\?”.*Birch to Cedar was traced by Jordan Sample\./
    )
    expect(within(answer).queryByRole("region")).not.toBeInTheDocument()
    expect(answer).not.toHaveTextContent("not in this answer")
  })
})

describe("a source under a statement", () => {
  it("opens its fact in Details at once, selecting nothing", async () => {
    turn.answer.statements = [
      {
        kind: "fact",
        text: "Its traced line comes from the 1931 edition.",
        refs: [
          {
            type: "claim",
            id: "c-2",
            feature_id: "s-6",
            attribute: "route",
            status: "accepted",
            source: "Example Gazette, p. 41",
          },
        ],
      },
    ]
    await act(async () => {
      render(<StudioScreen />)
    })
    await openAgent()
    // The conversation's code comes in its own chunk.
    await waitFor(
      () => expect(screen.queryByText("Reading the conversation")).toBeNull(),
      { timeout: 10_000 }
    )
    await userEvent.click(
      screen.getByRole("button", {
        name: "Source 1, Example Gazette, p. 41",
      })
    )
    const s = useStudio.getState()
    expect(s.clicked).toEqual({ kind: "section", id: "s-6" })
    expect(s.rightTab).toBe("details")
    // No window, and reading is not selecting.
    expect(screen.queryByRole("dialog")).toBeNull()
    expect(s.selection.size).toBe(0)
    const panel = within(screen.getByRole("tabpanel", { name: "Details" }))
    expect(panel.getByRole("heading", { level: 2 })).toHaveTextContent(
      "Fir to Gale"
    )
    expect(
      panel.getByRole("group", { name: "Claims of Geometry" })
    ).toBeVisible()
  })
})

describe("an answer to a follow-up", () => {
  it("says which section of the last question it is about, and opens it", async () => {
    turn.question.about = []
    Object.assign(turn.answer, {
      carried: [{ type: "feature", id: "s-1", label: "Alder to Birch" }],
      statements: [
        {
          kind: "worked_out",
          text: "It is about 76 km long as drawn.",
          refs: [{ type: "feature", id: "s-1", label: "Alder to Birch" }],
        },
      ],
    })
    await act(async () => {
      render(<StudioScreen />)
    })
    await openAgent()
    // The conversation's code comes in its own chunk.
    await waitFor(
      () => expect(screen.queryByText("Reading the conversation")).toBeNull(),
      { timeout: 10_000 }
    )
    const answer = screen.getByRole("article", { name: "The Agent's answer" })
    expect(answer).toHaveTextContent(
      "About Alder to Birch, from your last question."
    )
    // The one thing it is about is "it": named once, in that line.
    expect(
      within(answer).getAllByRole("button", { name: "Alder to Birch" })
    ).toHaveLength(1)
    await userEvent.click(
      within(answer).getByRole("button", { name: "Alder to Birch" })
    )
    expect(useStudio.getState().selection).toContain("s-1")
  })
})
