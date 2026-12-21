import { act, render, screen, waitFor, within } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { parseNetwork } from "@/data/schema"
import { evidenceNetwork } from "@/test/network"
import { exchange, recorded, resetRecorded } from "@/test/recorded-thread"
import { openAgent } from "@/test/open-agent"

import { StudioScreen } from "./studio-screen"
import { useCamera, useStudio } from "./studio-store"

/*
 * A temporary freeze (workspace AGENTS.md, "A pure refactor before the
 * change"; plan 2026-12-14-002, C1). Every answer the Agent's contract has an
 * example of, and every statement kind it has none of, is served as a saved
 * thread to the real useAgent and drawn by the real chat; what a person reads
 * and can press is kept as a snapshot. The refactor after it (C2) must leave
 * every snapshot as it is. The commits that change what the chat draws (C3
 * on) update them on purpose and say so; once the chat has its own tests for
 * the new parts, this file goes.
 */

vi.mock(
  "@langchain/react",
  async () => (await import("@/test/recorded-thread")).fakeReact
)
vi.mock(
  "@langchain/langgraph-sdk",
  async () => (await import("@/test/recorded-thread")).fakeSdk
)
vi.mock("@/data/load-network", async (original) => ({
  ...(await original<typeof import("@/data/load-network")>()),
  dataSource: () => "store",
  loadNetwork: () => Promise.resolve(parseNetwork(evidenceNetwork())),
}))
vi.mock("./map/map-area", () => ({ MapArea: () => null }))

const EXAMPLES = import.meta.glob(
  "../../../../agent/contract/examples/answer-*.json",
  {
    eager: true,
    import: "default",
  }
)
const examples = Object.entries(EXAMPLES)
  .map(
    ([path, answer]) =>
      [path.replace(/.*\/(answer-.*)\.json$/, "$1"), answer] as const
  )
  .sort(([a], [b]) => a.localeCompare(b))

const section = { kind: "section", id: "s-1" }
const statement = (s: Record<string, unknown>) => ({ refs: [], ...s })
const answerOf = (...statements: Record<string, unknown>[]) => ({
  version: 4,
  checked: true,
  statements: statements.map(statement),
})

/** The kinds the contract has no example of, each as the Agent would send it. */
const MADE: [string, unknown][] = [
  [
    "answer",
    answerOf({ kind: "answer", text: "Alder to Birch is 12 km long." }),
  ],
  [
    "clarify",
    answerOf({ kind: "clarify", text: "Which section do you mean?" }),
  ],
  [
    "greeting",
    answerOf({ kind: "greeting", text: "Hello. Ask about a section." }),
  ],
  ["set", answerOf({ kind: "set", text: "Three sections have no owner." })],
  ["reading", answerOf({ kind: "reading", text: "Reading the section." })],
  [
    "changed",
    answerOf({ kind: "changed", text: "Added Alder to Birch to North line." }),
  ],
  [
    "ask-places",
    answerOf({ kind: "ask_places", text: "Which towns does it pass?" }),
  ],
  [
    "searched",
    answerOf({
      kind: "searched",
      text: "Searched two journals; nothing found.",
    }),
  ],
  [
    "lead-with-way",
    answerOf(
      {
        kind: "unknown",
        text: "No source names the owner.",
        attribute: "owner",
      },
      {
        kind: "lead",
        text: "May be part of North line.",
        rule: "pipeline_candidate",
        note: "It is drawn touching a section of North line.",
        way: [
          {
            id: "w-1",
            kind: "add",
            label: "Add to North line",
            section_id: "s-1",
            pipeline_id: "p-1",
          },
          { id: "w-2", kind: "show", label: "Show S-0001", section_id: "s-1" },
        ],
      }
    ),
  ],
  [
    "unknown-with-way",
    answerOf({
      kind: "unknown",
      text: "No source names the owner.",
      attribute: "owner",
      way: [
        {
          id: "w-3",
          kind: "search",
          label: "Search our sources for the owner",
          section_id: "s-1",
          attribute: "owner",
        },
        {
          id: "w-4",
          kind: "set",
          label: "Set it by hand",
          section_id: "s-1",
          attribute: "owner",
        },
      ],
    }),
  ],
  [
    "edit-offer",
    answerOf({
      kind: "edit_offer",
      text: "Set the diameter of Alder to Birch to 12 in.",
      note: "Nothing is saved until you save the form.",
      edit: {
        target: "sections",
        feature_ids: ["s-1"],
        attribute: "diameter",
        value: "12 in",
      },
    }),
  ],
]

/** What a person reads and can press in the chat, one line each. */
function outline(root: HTMLElement): string[] {
  const lines: string[] = []
  const walk = (node: Node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      const text = node.textContent?.replace(/\s+/g, " ").trim()
      if (text) lines.push(text)
      return
    }
    if (!(node instanceof HTMLElement) || node.hidden) return
    if (node.getAttribute("aria-hidden") === "true") return
    const role = node.getAttribute("role") ?? node.tagName.toLowerCase()
    if (
      ["button", "a", "link", "checkbox", "article", "status"].includes(role)
    ) {
      const name =
        node.getAttribute("aria-label") ??
        node.textContent?.replace(/\s+/g, " ").trim()
      lines.push(`[${role === "a" ? "link" : role}: ${name ?? ""}]`)
      if (role !== "article" && role !== "status") return
    }
    node.childNodes.forEach(walk)
  }
  walk(root)
  return lines
}

async function chat() {
  await act(async () => {
    render(<StudioScreen />)
  })
  await openAgent()
  // The conversation's code comes in its own chunk: wait for the log itself.
  const panel = await screen.findByRole(
    "complementary",
    { name: "Agent" },
    { timeout: 10_000 }
  )
  return within(panel).findByRole("log", {}, { timeout: 10_000 })
}

beforeEach(() => {
  Element.prototype.scrollTo = () => undefined
  localStorage.clear()
  window.history.replaceState(null, "", "/")
  useStudio.setState(useStudio.getInitialState(), true)
  useCamera.setState(useCamera.getInitialState(), true)
  resetRecorded()
})

describe("the chat as it draws a saved thread (frozen)", () => {
  it.each([...examples, ...MADE])("%s", async (_name, answer) => {
    recorded.messages = exchange(
      1,
      { words: "Who owns Alder to Birch?", about: [section] },
      answer,
      {
        tools: ["read_feature"],
        steps: [
          { text: "Read 1 section", done: true },
          { text: "Checking the answer", done: true },
        ],
      }
    )
    const log = await chat()
    await waitFor(() =>
      expect(within(log).getByText("Who owns Alder to Birch?")).toBeVisible()
    )
    expect(outline(log)).toMatchSnapshot()
  })

  it("draws the working line from the live steps", async () => {
    recorded.messages = exchange(
      1,
      { words: "Who owns Alder to Birch?", about: [section] },
      null
    )
    recorded.working = true
    recorded.values = {
      answers: null,
      steps: [{ text: "Reading the section", done: false }],
    }
    const log = await chat()
    const panel = screen.getByRole("complementary", { name: "Agent" })
    await waitFor(() =>
      expect(within(panel).getByRole("status")).toHaveTextContent(
        "Reading the section"
      )
    )
    expect(outline(log)).toMatchSnapshot()
  })
})
