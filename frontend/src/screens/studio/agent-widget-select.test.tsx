import { act, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { AgentTurn } from "@/data/agent/use-agent"
import { parseNetwork } from "@/data/schema"
import { testNetwork } from "@/test/network"
import { FACT_HISTORY, OWNED_BY, SECTION_FACTS } from "@/test/widget-examples"
import { openAgent } from "@/test/open-agent"

// The conversation's code, loaded here rather than by the screen's lazy
// import inside the first test: transformed cold under a full run's load, it
// held that test's "Reading the conversation" past its 10 s wait (433 ms
// alone, against 160 ms with it loaded first).
import "./panels/agent-conversation"
import { StudioScreen } from "./studio-screen"
import { useCamera, useStudio } from "./studio-store"

/*
 * A widget the Agent sent selects what its tool found (C9, R15, R16): a bar
 * or a part of a chart, or Select under a table of gaps. A pick is the
 * person's own press, so it is made at once, said in the chat's selection
 * line with Undo, and never reported to the thread. On the invented test
 * network.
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

const WIDGETS = {
  kind: "answer" as const,
  text: "Most sections have no known owner.",
  refs: [],
}

const answered: AgentTurn[] = [
  {
    id: "q-1",
    question: {
      words: "How many sections by owner?",
      about: [],
      network: "gas",
    },
    tools: ["count_sections", "find_sections"],
    steps: [],
    answer: {
      version: 5,
      checked: true,
      carried: [],
      statements: [
        WIDGETS,
        {
          kind: "widget",
          text: "Sections by owner",
          refs: [],
          widget: {
            id: "w-1",
            tool: "count",
            title: "Sections by owner",
            meta: {
              kind: "switch",
              options: ["Chart", "Table"],
              chosen: "Chart",
            },
            blocks: [
              {
                kind: "bars",
                direction: "across",
                unit: "sections",
                rows: [
                  { label: "Alder Gas Co.", value: 2 },
                  { label: null, value: 1 },
                ],
              },
            ],
            source: "From store · counted by code",
            undo: false,
            actions: [],
            sets: { "Alder Gas Co.": ["s-1", "s-2"], Unknown: ["s-3"] },
          },
        },
        {
          kind: "widget",
          text: "Sections with no known owner",
          refs: [],
          widget: {
            id: "w-2",
            tool: "store",
            title: "Sections with no known owner",
            meta: { kind: "count", text: "2 sections" },
            blocks: [
              {
                kind: "table",
                columns: ["Section", "First shown"],
                rows: [
                  ["Alpha", "1931"],
                  ["Beta", null],
                ],
              },
            ],
            source: "From store · every section listed",
            undo: false,
            actions: [
              { id: "select", label: "Select 2" },
              { id: "elsewhere", label: "Open in Filters" },
            ],
            sets: { select: ["s-3", "s-4"] },
          },
        },
        {
          kind: "widget",
          text: "Sections by tracer",
          refs: [],
          widget: {
            id: "w-3",
            tool: "count",
            title: "Sections by tracer",
            meta: null,
            blocks: [
              {
                kind: "bars",
                direction: "across",
                unit: "sections",
                rows: [
                  ...["A", "B", "C", "D", "E", "F", "G", "H"].map((l, i) => ({
                    label: `Tracer ${l}`,
                    value: 9 - i,
                  })),
                  { label: null, value: 1 },
                ],
              },
            ],
            source: "From store · every section",
            undo: false,
            actions: [],
            sets: {
              "Tracer F": ["s-4"],
              "Tracer G": ["s-5"],
              "Tracer H": ["s-3"],
              Unknown: ["s-1"],
            },
          },
        },
      ],
    },
  },
]

async function open(turns: AgentTurn[] = answered) {
  service.turns = turns
  await act(async () => {
    render(<StudioScreen />)
  })
  await openAgent()
  await waitFor(
    () => expect(screen.queryByText("Reading the conversation")).toBeNull(),
    { timeout: 10_000 }
  )
  const user = userEvent.setup()
  const agent = screen.getByRole("complementary", { name: "Agent" })
  return { user, agent }
}

const selected = () => [...useStudio.getState().selection].sort()

beforeEach(() => {
  Element.prototype.scrollTo = () => undefined
  localStorage.clear()
  window.history.replaceState(null, "", "/")
  useStudio.setState(useStudio.getInitialState(), true)
  useCamera.setState(useCamera.getInitialState(), true)
  service.working = false
  service.turns = []
  service.ask.mockClear()
})

describe("a widget selects what its tool found", () => {
  it("selects a bar's sections when it is clicked, with Undo", async () => {
    const { user, agent } = await open()
    const chart = within(agent).getByRole("region", {
      name: "Sections by owner",
    })

    await user.click(
      within(chart).getByRole("button", { name: /Alder Gas Co\./ })
    )

    expect(selected()).toEqual(["s-1", "s-2"])
    expect(
      within(agent).getByText(
        "Selected 2 sections: Alder Gas Co. (sections by owner)."
      )
    ).toBeVisible()
    await user.click(within(agent).getByRole("button", { name: "Undo" }))
    expect(selected()).toEqual([])
  })

  it("selects the Unknown bar as its own group", async () => {
    const { user, agent } = await open()
    const chart = within(agent).getByRole("region", {
      name: "Sections by owner",
    })

    await user.click(within(chart).getByRole("button", { name: /Unknown/ }))

    expect(selected()).toEqual(["s-3"])
  })

  it("offers Select under a table of gaps, and only actions it can do", async () => {
    const { user, agent } = await open()
    const table = within(agent).getByRole("region", {
      name: "Sections with no known owner",
    })
    expect(
      within(table).queryByRole("button", { name: "Open in Filters" })
    ).toBeNull()

    await user.click(within(table).getByRole("button", { name: "Select 2" }))

    expect(selected()).toEqual(["s-3", "s-4"])
    expect(
      within(agent).getByText(
        "Selected 2 sections: sections with no known owner."
      )
    ).toBeVisible()
  })

  it("never reports a pick to the thread, and picks again after an Undo", async () => {
    const { user, agent } = await open()
    const chart = within(agent).getByRole("region", {
      name: "Sections by owner",
    })
    const alder = within(chart).getByRole("button", { name: /Alder Gas Co\./ })

    await user.click(alder)
    await user.click(within(agent).getByRole("button", { name: "Undo" }))
    await user.click(alder)

    expect(selected()).toEqual(["s-1", "s-2"])
    expect(service.ask).not.toHaveBeenCalled()
  })

  it("selects nothing from a widget held before Studio opened until a press", async () => {
    await open()
    expect(selected()).toEqual([])
  })

  it("selects every group folded into n others, and Unknown on its own", async () => {
    const { user, agent } = await open()
    const chart = within(agent).getByRole("region", {
      name: "Sections by tracer",
    })

    await user.click(within(chart).getByRole("button", { name: /^3 others/ }))
    expect(selected()).toEqual(["s-3", "s-4", "s-5"])

    await user.click(within(chart).getByRole("button", { name: /^Unknown/ }))
    expect(selected()).toEqual(["s-1"])
  })

  it("lights a bar's sections on the map while it is pointed at", async () => {
    const { user, agent } = await open()
    const chart = within(agent).getByRole("region", {
      name: "Sections by owner",
    })
    const alder = within(chart).getByRole("button", { name: /Alder Gas Co\./ })

    await user.hover(alder)
    expect(useStudio.getState().pointedIds).toEqual(["s-1", "s-2"])
    expect(selected()).toEqual([])
    await user.unhover(alder)
    expect(useStudio.getState().pointedIds).toBeNull()
  })

  it("marks the bar picked while its sections stay selected, and not after Undo", async () => {
    const { user, agent } = await open()
    const chart = within(agent).getByRole("region", {
      name: "Sections by owner",
    })
    const alder = () =>
      within(chart).getByRole("button", { name: /Alder Gas Co\./ })
    expect(alder()).not.toHaveAttribute("aria-current")

    await user.click(alder())
    expect(alder()).toHaveAttribute("aria-current", "true")
    expect(
      within(chart).getByRole("button", { name: /Unknown/ })
    ).not.toHaveAttribute("aria-current")

    await user.click(within(agent).getByRole("button", { name: "Undo" }))
    expect(alder()).not.toHaveAttribute("aria-current")
  })
})

/*
 * Reading store (Figma `122:140`): a section's card moves the map to it and
 * asks for the search it offered; a table of sections found by a fact selects
 * them, or shows them all with the table open. Made at once, with Undo.
 */
const readStore: AgentTurn[] = [
  {
    id: "q-2",
    question: {
      words: "What do we know about this section?",
      about: [{ kind: "section", id: "s-1" }],
      network: "gas",
    },
    tools: ["read_feature", "read_context"],
    steps: [],
    answer: {
      version: 5,
      checked: true,
      carried: [],
      statements: [
        WIDGETS,
        {
          kind: "widget",
          text: SECTION_FACTS.title,
          refs: [],
          widget: SECTION_FACTS,
        },
        { kind: "widget", text: OWNED_BY.title, refs: [], widget: OWNED_BY },
        {
          kind: "widget",
          text: FACT_HISTORY.title,
          refs: [],
          widget: FACT_HISTORY,
        },
      ],
    },
  },
]

describe("a widget that read store", () => {
  it("moves the map to the card's section, with Undo", async () => {
    const { user, agent } = await open(readStore)
    const card = within(agent).getByRole("region", {
      name: SECTION_FACTS.title,
    })

    await user.click(within(card).getByRole("button", { name: "Show on map" }))

    expect(useStudio.getState().fit).not.toBeNull()
    expect(
      within(agent).getByText("Moved the map to Pell Creek to Orrin.")
    ).toBeVisible()
    expect(selected()).toEqual([])
    await user.click(within(agent).getByRole("button", { name: "Undo" }))
    expect(within(agent).queryByRole("button", { name: "Undo" })).toBeNull()
  })

  it("asks for the search card it offered, and spends nothing", async () => {
    const { user, agent } = await open(readStore)
    const card = within(agent).getByRole("region", {
      name: SECTION_FACTS.title,
    })

    await user.click(
      within(card).getByRole("button", { name: "Search for Built" })
    )

    expect(service.ask).toHaveBeenCalledTimes(1)
    expect(service.ask.mock.calls[0][0]).toMatchObject({
      words: "Search for Built",
      about: [{ kind: "section", id: "s-1" }],
      network: "gas",
      action: { kind: "way", offer: "way-built" },
    })
    expect(selected()).toEqual([])
  })

  it("selects what a fact found, and leaves the table as it was", async () => {
    const { user, agent } = await open(readStore)
    const table = within(agent).getByRole("region", { name: OWNED_BY.title })

    await user.click(within(table).getByRole("button", { name: "Select 612" }))

    expect(selected()).toEqual(["s-1", "s-2", "s-3"])
    expect(useStudio.getState().tableOpen).toBe(false)
  })

  it("opens the section's History from who changed a fact, and selects nothing", async () => {
    const { user, agent } = await open(readStore)
    const history = within(agent).getByRole("region", {
      name: FACT_HISTORY.title,
    })

    await user.click(
      within(history).getByRole("button", { name: "Show in History" })
    )

    expect(
      await screen.findByRole("tab", { name: "History", selected: true })
    ).toBeVisible()
    expect(useStudio.getState().clicked).toEqual({ kind: "section", id: "s-1" })
    expect(selected()).toEqual([])
    expect(within(agent).queryByRole("button", { name: "Undo" })).toBeNull()
  })

  it("shows all it found with the table open, and Undo puts the selection back", async () => {
    const { user, agent } = await open(readStore)
    const table = within(agent).getByRole("region", { name: OWNED_BY.title })

    await user.click(
      within(table).getByRole("button", { name: "Show all 612" })
    )

    expect(selected()).toEqual(["s-1", "s-2", "s-3"])
    expect(useStudio.getState().tableOpen).toBe(true)
    await user.click(within(agent).getByRole("button", { name: "Undo" }))
    expect(selected()).toEqual([])
  })
})
