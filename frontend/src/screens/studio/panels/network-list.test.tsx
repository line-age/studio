import { act, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { testNetwork } from "@/test/network"

import { StudioScreen } from "../studio-screen"
import { useCamera, useStudio } from "../studio-store"

vi.mock("@/data/load-network", async (original) => ({
  ...(await original<typeof import("@/data/load-network")>()),
  loadNetwork: () => Promise.resolve(testNetwork()),
}))
vi.mock("../map/map-area", () => ({ MapArea: () => null }))

async function renderScreen() {
  await act(async () => {
    render(<StudioScreen />)
  })
  return within(screen.getByRole("navigation", { name: "Network" }))
}

beforeEach(() => {
  localStorage.clear()
  window.history.replaceState(null, "", "/")
  useStudio.setState(useStudio.getInitialState(), true)
  useCamera.setState(useCamera.getInitialState(), true)
})

describe("the left list", () => {
  it("lists All sections and Unplaced with their counts, then each pipeline", async () => {
    const list = await renderScreen()
    expect(
      list.getByRole("button", { name: /All sections/ })
    ).toHaveTextContent("All sections5")
    expect(list.getByRole("button", { name: /Unplaced/ })).toHaveTextContent(
      "Unplaced1"
    )
    expect(
      list.getByRole("button", { name: "North line, 2 sections" })
    ).toBeVisible()
    expect(
      list.getByRole("button", { name: "South line, 2 sections" })
    ).toBeVisible()
  })

  it("opens on All sections, marked as the set in force", async () => {
    const list = await renderScreen()
    expect(list.getByRole("button", { name: /All sections/ })).toHaveAttribute(
      "aria-current",
      "true"
    )
  })

  it("chooses Unplaced without touching the selection, and keeps it in the address", async () => {
    const user = userEvent.setup()
    const list = await renderScreen()
    act(() => useStudio.getState().select(["s-1"]))
    await user.click(list.getByRole("button", { name: /Unplaced/ }))
    expect(list.getByRole("button", { name: /Unplaced/ })).toHaveAttribute(
      "aria-current",
      "true"
    )
    expect([...useStudio.getState().selection]).toEqual(["s-1"])
    expect(window.location.search).toContain("c=u")
  })

  it("chooses a pipeline and shows it in Details", async () => {
    const user = userEvent.setup()
    const list = await renderScreen()
    await user.click(
      list.getByRole("button", { name: "South line, 2 sections" })
    )
    expect(
      list.getByRole("button", { name: "South line, 2 sections" })
    ).toHaveAttribute("aria-current", "true")
    expect(window.location.search).toContain("c=p-2")
    expect(useStudio.getState().clicked).toEqual({
      kind: "pipeline",
      id: "p-2",
    })
    expect(useStudio.getState().selection.size).toBe(0)
  })

  it("folds the pipelines under their heading and opens them again", async () => {
    const user = userEvent.setup()
    const list = await renderScreen()
    const heading = list.getByRole("button", { name: /^Pipelines/ })
    await user.click(heading)
    expect(heading).toHaveAttribute("aria-expanded", "false")
    expect(
      list.queryByRole("button", { name: "North line, 2 sections" })
    ).toBeNull()
    await user.click(heading)
    expect(
      list.getByRole("button", { name: "North line, 2 sections" })
    ).toBeVisible()
  })

  it("hides a pipeline on the map: a crossed eye, and the row stays", async () => {
    const user = userEvent.setup()
    const list = await renderScreen()
    await user.click(list.getAllByRole("button", { name: "Hide on map" })[0])
    expect(useStudio.getState().hiddenPipelines.has("p-1")).toBe(true)
    expect(
      list.getByRole("img", { name: "Hidden on the map" })
    ).toBeInTheDocument()
    expect(
      list.getByRole("button", { name: "North line, 2 sections" })
    ).toBeVisible()
    await user.click(list.getByRole("button", { name: "Show on map" }))
    expect(useStudio.getState().hiddenPipelines.size).toBe(0)
  })

  it("offers exactly Zoom to, History and Ask in a row's menu, each with its icon and a rule before asking", async () => {
    const user = userEvent.setup()
    const list = await renderScreen()
    await user.click(list.getByRole("button", { name: "More for North line" }))
    const items = await screen.findAllByRole("menuitem")
    expect(items.map((item) => item.textContent)).toEqual([
      "Zoom to",
      "History",
      "Ask",
    ])
    for (const item of items) expect(item.querySelector("svg")).not.toBeNull()
    const rule = within(screen.getByRole("menu")).getByRole("separator")
    expect(rule.nextElementSibling).toBe(items[2])
  })

  it("opens the pipeline's History from its menu", async () => {
    const user = userEvent.setup()
    const list = await renderScreen()
    await user.click(list.getByRole("button", { name: "More for South line" }))
    await user.click(await screen.findByRole("menuitem", { name: "History" }))
    const s = useStudio.getState()
    expect(s.rightTab).toBe("history")
    expect(s.clicked).toEqual({ kind: "pipeline", id: "p-2" })
  })

  it("opens a row's menu from the keyboard as well", async () => {
    const user = userEvent.setup()
    const list = await renderScreen()
    list.getByRole("button", { name: "North line, 2 sections" }).focus()
    await user.keyboard("{Shift>}{F10}{/Shift}")
    expect(
      await screen.findByRole("menuitem", { name: "Ask" })
    ).toBeInTheDocument()
  })

  it("hands a pipeline to the Agent from its right-click menu", async () => {
    const user = userEvent.setup()
    const list = await renderScreen()
    await user.pointer({
      keys: "[MouseRight]",
      target: list.getByRole("button", { name: "North line, 2 sections" }),
    })
    await user.click(await screen.findByRole("menuitem", { name: "Ask" }))
    expect(useStudio.getState().agentAttachments).toEqual([
      { pipelineId: "p-1", sectionIds: "all" },
    ])
  })

  it("moves between rows with the arrow keys and chooses with Enter", async () => {
    const user = userEvent.setup()
    const list = await renderScreen()
    const all = list.getByRole("button", { name: /All sections/ })
    act(() => all.focus())
    await user.keyboard("{ArrowDown}")
    expect(list.getByRole("button", { name: /Unplaced/ })).toHaveFocus()
    await user.keyboard("{End}")
    expect(
      list.getByRole("button", { name: "South line, 2 sections" })
    ).toHaveFocus()
    await user.keyboard("{Enter}")
    expect(window.location.search).toContain("c=p-2")
    await user.keyboard("{Home}")
    expect(all).toHaveFocus()
  })

  it("finds a pipeline by its name and says so when none matches", async () => {
    const user = userEvent.setup()
    const list = await renderScreen()
    await user.click(screen.getByRole("button", { name: "Search pipelines" }))
    const box = screen.getByRole("searchbox", { name: "Search pipelines" })
    await waitFor(() => expect(box).toHaveFocus())
    await user.type(box, "south")
    expect(
      list.queryByRole("button", { name: "North line, 2 sections" })
    ).toBeNull()
    expect(
      list.getByRole("button", { name: "South line, 2 sections" })
    ).toBeVisible()
    await user.clear(box)
    await user.type(box, "zzz")
    expect(list.getByText("Nothing matches “zzz”.")).toBeVisible()
    await user.keyboard("{Escape}")
    expect(screen.queryByRole("searchbox")).toBeNull()
    expect(
      list.getByRole("button", { name: "North line, 2 sections" })
    ).toBeVisible()
  })

  it("points at a pipeline's lines while the pointer is on its row", async () => {
    const user = userEvent.setup()
    const list = await renderScreen()
    await user.hover(
      list.getByRole("button", { name: "North line, 2 sections" })
    )
    expect(useStudio.getState().pointedIds).toEqual(["s-1", "s-2"])
    await user.unhover(
      list.getByRole("button", { name: "North line, 2 sections" })
    )
    expect(useStudio.getState().pointedIds).toBeNull()
  })
})

describe("a pipeline's circle while the chat colours the map", () => {
  // The circle is drawn, not named: its colour is all a person sees of it.
  const circle = (
    list: Awaited<ReturnType<typeof renderScreen>>,
    name: string
  ) =>
    list
      .getByRole("button", { name })
      .querySelector(
        "span[aria-hidden='true'].rounded-full"
      ) as HTMLElement | null

  const red = (ids: string[]) =>
    act(() =>
      useStudio.setState({
        chatColour: {
          kind: "set",
          sectionIds: new Set(ids),
          label: "North line",
          colour: "red",
          fade: false,
        },
      })
    )

  it("takes the chat's colour for a pipeline coloured whole, and gives it back on Undo", async () => {
    const list = await renderScreen()
    const north = "North line, 2 sections"
    expect(circle(list, north)?.style.backgroundColor).toBe("")
    red(["s-1", "s-2"])
    expect(circle(list, north)?.style.backgroundColor).toBe(
      "var(--state-rejected)"
    )
    expect(circle(list, "South line, 2 sections")?.style.backgroundColor).toBe(
      ""
    )
    act(() => useStudio.setState({ chatColour: null }))
    expect(circle(list, north)?.style.backgroundColor).toBe("")
  })

  it("keeps its own colour when the chat coloured only part of it", async () => {
    const list = await renderScreen()
    red(["s-1"])
    expect(circle(list, "North line, 2 sections")?.style.backgroundColor).toBe(
      ""
    )
  })
})
