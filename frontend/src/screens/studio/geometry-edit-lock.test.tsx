import { act, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { parseNetwork } from "@/data/schema"
import { testNetwork } from "@/test/network"

import { StudioScreen } from "./studio-screen"
import { useCamera, useStudio, type StudioState } from "./studio-store"

/*
 * While a section's geometry is edited on the map, nothing takes the person
 * off that section: first each action of the store, then the places on the
 * screen where one press does several things, on the invented test network.
 */
vi.mock("@/data/load-network", async (original) => ({
  ...(await original<typeof import("@/data/load-network")>()),
  loadNetwork: () => Promise.resolve(parseNetwork(testNetwork())),
}))
vi.mock("./map/map-area", () => ({ MapArea: () => null }))

const store = () => useStudio.getState()

/** Everything the store holds but the count of refusals and what is lit. */
const view = (): Partial<StudioState> => ({
  ...store(),
  geometryEditRefused: 0,
  pointedIds: null,
})

beforeEach(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  )
  localStorage.clear()
  window.history.replaceState(null, "", "/")
  useStudio.setState(useStudio.getInitialState(), true)
  useCamera.setState(useCamera.getInitialState(), true)
})

describe("the store, with a geometry edit open", () => {
  const LOCKED: [string, () => boolean][] = [
    ["selecting other sections", () => store().select(["s-2", "s-3"])],
    ["clearing the selection", () => store().select([])],
    ["selecting another section", () => store().selectSection("s-2")],
    [
      "selecting a pipeline",
      () => store().selectPipeline("p-1", ["s-1", "s-2"]),
    ],
    ["adding to the selection", () => store().addToSelection(["s-2"])],
    ["taking the section off", () => store().toggleSelected(["s-1"])],
    ["reading another section", () => store().focusSection("s-2")],
    ["another section's fact", () => store().selectAttribute("s-2", "Owner")],
    [
      "another section's fact, selection kept",
      () => store().selectAttribute("s-2", "Owner", true),
    ],
    ["another section's claims", () => store().openCitation("s-2", "Owner")],
    [
      "opening a pipeline",
      () => store().setClicked({ kind: "pipeline", id: "p-1" }),
    ],
    ["opening nothing", () => store().setClicked(null)],
    [
      "choosing a pipeline in the list",
      () => store().choose({ kind: "pipeline", id: "p-1" }),
    ],
    [
      "a set the chat selects, with the filters it sets",
      () =>
        store().applyChatView({
          id: "v-2",
          select: ["s-2"],
          show: { status: "done" },
          fit: [0, 0, 1, 1],
        }),
    ],
    [
      "a choice the chat makes in the list",
      () =>
        store().applyChatView({
          id: "v-2",
          look: { chosen: { kind: "unplaced" } },
        }),
    ],
    ["undoing a selection the chat made", () => store().undoChatView()],
    ["another network", () => store().resetForNetwork("electric")],
  ]

  it.each(LOCKED)("refuses %s, whole, and counts it", (_, action) => {
    // The chat selected the section, so its Undo would let it go.
    store().applyChatView({ id: "v-1", select: ["s-1"] })
    store().openGeometryEdit("s-1")
    const before = view()

    expect(action()).toBe(false)

    expect(view()).toEqual(before)
    expect(store().geometryEditRefused).toBe(1)

    // Closed, the same action is done.
    store().closeGeometryEdit()
    expect(action()).toBe(true)
    expect(view()).not.toEqual(before)
  })

  it("takes what comes to the same section", () => {
    store().openGeometryEdit("s-1")
    expect(store().selectSection("s-1")).toBe(true)
    expect(store().setClicked({ kind: "section", id: "s-1" })).toBe(true)
    expect(store().choose({ kind: "all" })).toBe(true)
    expect(store().openCitation("s-1", "Owner")).toBe(true)
    expect(store().openFact).toEqual({ sectionId: "s-1", attribute: "Owner" })
    expect(store().geometryEditRefused).toBe(0)
  })

  it("leaves the filters, panels, fits and the chat to work", () => {
    store().openGeometryEdit("s-1")
    store().setStatus("done")
    store().setScope("unplaced")
    store().clearFilters()
    store().setQuery("north")
    store().setTableOpen(true)
    store().setRightTab("history")
    store().requestFit([0, 0, 1, 1])
    store().toggleHidden("p-1")
    store().askAgent([{ pipelineId: "p-1", sectionIds: "all" }])
    expect(store().applyChatView({ id: "v-1", show: { status: "done" } })).toBe(
      true
    )
    expect(store().status).toBe("done")
    // The chat's filter leaves the selection alone, and so does its Undo.
    expect(store().undoChatView()).toBe(true)
    expect(store()).toMatchObject({
      status: "all",
      scope: "unplaced",
      query: "north",
      tableOpen: true,
      rightTab: "history",
      geometryEditRefused: 0,
      geometryEditOf: "s-1",
      selection: new Set(["s-1"]),
    })
    expect(store().fit?.bounds).toEqual([0, 0, 1, 1])
    expect(store().agentAttachments).toHaveLength(1)
  })

  it("opens on its section, selected and read, and keeps both where they are so already", () => {
    store().selectPipeline("p-1", ["s-1", "s-2"])
    store().setClicked({ kind: "pipeline", id: "p-1" })
    store().openGeometryEdit("s-1")
    expect(store()).toMatchObject({
      selection: new Set(["s-1"]),
      selectedSectionId: "s-1",
      clicked: { kind: "section", id: "s-1" },
    })

    const { selection, clicked } = store()
    store().closeGeometryEdit()
    store().openGeometryEdit("s-1")
    expect(store().selection).toBe(selection)
    expect(store().clicked).toBe(clicked)
  })
})

describe("the screen, with a geometry edit open", () => {
  async function open() {
    await act(async () => {
      render(<StudioScreen />)
    })
    act(() => store().setTableOpen(true))
    await screen.findByRole("checkbox", { name: "Select Dale to Elm" })
    const user = userEvent.setup()
    return {
      user,
      list: within(screen.getByRole("navigation", { name: "Network" })),
      table: within(screen.getByRole("region", { name: "Table" })),
    }
  }
  type Opened = Awaited<ReturnType<typeof open>>

  const PRESSES: [string, (at: Opened) => Promise<void>][] = [
    [
      "a pipeline in the left list",
      ({ user, list }) =>
        user.click(
          list.getByRole("button", { name: "South line, 2 sections" })
        ),
    ],
    [
      "History in a pipeline's menu",
      async ({ user, list }) => {
        await user.pointer({
          keys: "[MouseRight]",
          target: list.getByRole("button", { name: "South line, 2 sections" }),
        })
        await user.click(
          await screen.findByRole("menuitem", { name: "History" })
        )
      },
    ],
    [
      "another section's name in the table",
      ({ user, table }) =>
        user.click(
          table.getByRole("button", { name: "Go to Dale to Elm on the map" })
        ),
    ],
    [
      "the pipeline in the trail",
      ({ user }) =>
        user.click(
          within(screen.getByRole("navigation", { name: "Trail" })).getByRole(
            "button",
            { name: "North line" }
          )
        ),
    ],
    [
      "the network in the trail",
      ({ user }) =>
        user.click(
          within(screen.getByRole("navigation", { name: "Trail" })).getByRole(
            "button",
            { name: "Natural gas" }
          )
        ),
    ],
  ]

  it.each(PRESSES)("does no part of a press on %s", async (_, press) => {
    const at = await open()
    act(() => {
      store().openGeometryEdit("s-1")
    })
    const before = view()

    await press(at)

    expect(view()).toEqual(before)
    expect(store().geometryEditRefused).toBeGreaterThan(0)
  })

  it("keeps the filters when Reset would also change the choice in the list", async () => {
    const { user } = await open()
    act(() => {
      store().choose({ kind: "pipeline", id: "p-1" })
      store().setLength(1, null)
      store().openGeometryEdit("s-1")
      store().setFiltersOpen(true)
    })
    const before = view()
    await user.click(await screen.findByRole("button", { name: /^Reset/ }))
    expect(view()).toEqual(before)
    expect(store().geometryEditRefused).toBe(1)
  })
})
