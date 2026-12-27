import { act, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import type { ReactNode } from "react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { ViewChange } from "@/data/agent/answer"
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
/** What each of the map's sources was last given to draw, by its id. */
const map = vi.hoisted(() => ({ sources: {} as Record<string, unknown> }))

// The map is Studio's own; Mapbox draws no WebGL in jsdom, so it is a plain
// box that keeps what each source was given.
vi.mock("mapbox-gl/dist/mapbox-gl.css", () => ({}))
vi.mock("react-map-gl/mapbox", () => ({
  default: ({ children }: { children?: ReactNode }) => <div>{children}</div>,
  Layer: () => null,
  Source: ({
    children,
    id,
    data,
  }: {
    children?: ReactNode
    id: string
    data: unknown
  }) => {
    map.sources[id] = data
    return <>{children}</>
  },
}))
vi.mock("./map/map-area", async () => {
  const { StudioMap } = await import("./map/studio-map")
  return { MapArea: () => <StudioMap token="pk.test" /> }
})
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
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  )
  map.sources = {}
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

  it("selects nothing while a geometry edit is open, says nothing was done, and waits for a press", async () => {
    const { user, agent } = await open()
    act(() => useStudio.getState().openGeometryEdit("s-3"))
    act(() => service.set(true))
    act(() => service.set(false, answered(true)))

    const offer = await within(agent).findByRole("button", {
      name: "Select these 2",
    })
    expect(selected()).toEqual(["s-3"])
    expect(useStudio.getState().geometryEditRefused).toBe(1)
    expect(useStudio.getState().viewsSaid.get("v-1")).toEqual({ held: true })
    expect(service.ask).not.toHaveBeenCalled()

    act(() => useStudio.getState().closeGeometryEdit())
    expect(selected()).toEqual(["s-3"])
    await user.click(offer)
    expect(selected()).toEqual(["s-1", "s-2"])
  })

  it("keeps its Undo when a geometry edit opened since refuses it", async () => {
    const { user, agent } = await open()
    act(() => service.set(true))
    act(() => service.set(false, answered(true)))
    await waitFor(() => expect(selected()).toHaveLength(2))
    service.ask.mockClear()
    // Open on what the chat selected, so its change still stands.
    act(() => useStudio.setState({ geometryEditOf: "s-1" }))
    await user.click(within(agent).getByRole("button", { name: "Undo" }))
    expect(selected()).toEqual(["s-1", "s-2"])
    expect(service.ask).not.toHaveBeenCalled()

    act(() => useStudio.getState().closeGeometryEdit())
    await user.click(within(agent).getByRole("button", { name: "Undo" }))
    expect(selected()).toEqual([])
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

/*
 * What a person sees once a change arrives, across the screen (from the
 * plan 2026-12-14-002 freeze): the table's rows, the table's filter, the
 * lines the map draws and Details. On the invented test network s-1 (Alder
 * to Birch) and s-5 (Old route) are first shown by the 1931 edition.
 */
describe("a change the Agent was told to make, across the screen", () => {
  const arrives = (view: Partial<ViewChange>) => {
    act(() => service.set(true))
    act(() =>
      service.set(false, [
        {
          ...answered(true)[0],
          answer: {
            ...answered(true)[0].answer!,
            statements: [
              {
                kind: "view_change",
                text: "For Studio.",
                refs: [],
                view: {
                  id: "v-1",
                  told: true,
                  section_ids: [],
                  rule: "",
                  cut_short: false,
                  parts: [],
                  settings: [],
                  ...view,
                },
              },
            ],
          },
        },
      ])
    )
  }
  /** The sections the table lists, by the names on their boxes. */
  const tableRows = () =>
    within(screen.getByRole("region", { name: "Table" }))
      .queryAllByRole("checkbox", { name: /^Select / })
      .map((box) => box.getAttribute("aria-label")!.replace(/^Select /, ""))
      .sort()
  type Drawn = { features: { properties: { id: string; faint: boolean } }[] }
  /** The sections the map draws in full. */
  const drawn = () =>
    (map.sources.sections as Drawn).features
      .filter((f) => !f.properties.faint)
      .map((f) => f.properties.id)
      .sort()
  const ALL = [
    "Alder to Birch",
    "Birch to Cedar",
    "Dale to Elm",
    "Old route",
    "Unnamed section",
  ]

  async function openWithTable() {
    const opened = await open()
    act(() => useStudio.getState().setTableOpen(true))
    await waitFor(() => expect(map.sources.sections).toBeDefined())
    return opened
  }

  it("filters the table and the map, says Studio's count, and Undo puts them back", async () => {
    const { user, agent } = await openWithTable()
    const everyLine = drawn()
    expect(tableRows()).toEqual(ALL)

    arrives({
      filter: "set",
      section_ids: ["s-1", "s-5"],
      rule: "first shown on the 1931 map",
      settings: [
        {
          words: "first shown on the 1931 map",
          filter: "first_shown",
          low: 1931,
          high: 1931,
        },
      ],
    })

    await waitFor(() =>
      expect(tableRows()).toEqual(["Alder to Birch", "Old route"])
    )
    expect(drawn()).toEqual(["s-1", "s-5"])
    expect(selected()).toEqual([])
    await waitFor(() =>
      expect(service.ask).toHaveBeenCalledWith(
        expect.objectContaining({
          action: {
            kind: "outcome",
            offer: "v-1",
            state: "done",
            detail:
              "Filters set: First shown by the 1931 edition. 2 sections show.",
          },
        }),
        expect.anything()
      )
    )
    await user.click(
      within(agent).getByRole("button", { name: "Open in Filters" })
    )
    const filter = await screen.findByRole("dialog", { name: "Filter" })
    expect(within(filter).getByText(/^2 of 5 sections$/)).toBeVisible()
    await user.keyboard("{Escape}")

    await user.click(within(agent).getByRole("button", { name: "Undo" }))

    expect(tableRows()).toEqual(ALL)
    expect(drawn()).toEqual(everyLine)
  })

  it("opens a section named by its code in Details", async () => {
    const { agent } = await openWithTable()

    arrives({ look: { what: "section", named: "S-0001" } })

    expect(
      await within(agent).findByText("Opened Alder to Birch.")
    ).toBeVisible()
    const details = screen.getByRole("complementary", { name: "Details" })
    expect(within(details).getAllByText("Alder to Birch")[0]).toBeVisible()
  })
})

describe("a change that opens or chooses something, with a geometry edit open", () => {
  it.each([
    ["a section", { look: { what: "section", named: "S-0001" } }, "Open it"],
    ["a pipeline", { look: { what: "pipeline", named: "P-001" } }, "Open it"],
    [
      "a fact's sources",
      { look: { what: "sources", named: "S-0001", attribute: "Diameter" } },
      "Open it",
    ],
    ["a choice in the left list", { choose: { kind: "unplaced" } }, "Show it"],
  ])("does no part of %s, and offers it", async (_, view, offer) => {
    const { agent } = await open()
    act(() => useStudio.getState().openGeometryEdit("s-3"))
    const { fit, chosen, clicked } = useStudio.getState()
    act(() => service.set(true))
    act(() => {
      const [turn] = answered(true)
      const [statement] = turn.answer!.statements
      service.set(false, [
        {
          ...turn,
          answer: {
            ...turn.answer!,
            statements: [
              {
                ...statement,
                view: {
                  ...statement.view!,
                  select: undefined,
                  section_ids: [],
                  ...view,
                },
              },
            ],
          },
        },
      ])
    })
    expect(
      await within(agent).findByRole("button", { name: offer })
    ).toBeVisible()
    expect(useStudio.getState()).toMatchObject({ fit, chosen, clicked })
    expect(selected()).toEqual(["s-3"])
    expect(useStudio.getState().geometryEditRefused).toBe(1)
    expect(service.ask).not.toHaveBeenCalled()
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
