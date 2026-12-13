import { act, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { Toaster } from "@/components/ui/sonner"
import { useVisitHistory } from "@/data/history"
import { parseNetwork } from "@/data/schema"

import sample from "../../../../public/fixtures/sample.json"
import { StudioScreen } from "../studio-screen"
import { useCamera, useStudio } from "../studio-store"

/*
 * The right panel's History on the invented sample: who changed what about
 * the thing Details reads, newest first, by day; the sample's own changes
 * and what a person changes in this visit. The map is not drawn here.
 */

const source = vi.hoisted(() => ({ value: "fixture" }))

vi.mock("@/data/load-network", async (original) => ({
  ...(await original<typeof import("@/data/load-network")>()),
  loadNetwork: () => Promise.resolve(parseNetwork(sample)),
  dataSource: () => source.value,
}))
vi.mock("../map/map-area", () => ({ MapArea: () => null }))

async function renderScreen() {
  await act(async () => {
    render(
      <>
        <StudioScreen />
        <Toaster />
      </>
    )
  })
  return userEvent.setup()
}

const panel = (name: "Details" | "History") =>
  within(screen.getByRole("tabpanel", { name }))
const list = () => within(screen.getByRole("navigation", { name: "Network" }))

beforeEach(() => {
  // A fixed today, a week after the sample's latest change; only the clock.
  vi.useFakeTimers({ toFake: ["Date"] })
  vi.setSystemTime(new Date("2026-12-20T12:00:00Z"))
  source.value = "fixture"
  localStorage.clear()
  window.history.replaceState(null, "", "/")
  useStudio.setState(useStudio.getInitialState(), true)
  useCamera.setState(useCamera.getInitialState(), true)
  useVisitHistory.setState({ entries: [] })
})

afterEach(() => {
  vi.useRealTimers()
})

describe("History", () => {
  it("lists a pipeline's changes, its sections' among them, newest day first", async () => {
    const user = await renderScreen()
    await user.click(list().getByRole("button", { name: /^Calder Valley,/ }))
    await user.click(screen.getByRole("tab", { name: "History" }))
    const days = panel("History").getAllByRole("region")
    expect(days[0]).toHaveAccessibleName("12 Dec 2026")
    expect(within(days[0]).getByText("Reviewer One")).toBeVisible()
    expect(panel("History").getByText("Harlow to Brecken")).toBeVisible()
  })

  it("loads an earlier day on Show older changes", async () => {
    const user = await renderScreen()
    await user.click(list().getByRole("button", { name: /^Calder Valley,/ }))
    await user.click(screen.getByRole("tab", { name: "History" }))
    expect(
      panel("History").queryByRole("region", { name: "28 Nov 2026" })
    ).toBeNull()
    await user.click(
      panel("History").getByRole("button", { name: "Show older changes" })
    )
    expect(
      panel("History").getByRole("region", { name: "28 Nov 2026" })
    ).toBeVisible()
  })

  it("adds an edit made in Details to the section's History, under Today", async () => {
    const user = await renderScreen()
    act(() => useStudio.getState().selectSection("s-0142"))
    await user.click(
      panel("Details").getByRole("button", { name: /^Diameter: Unknown/ })
    )
    await user.click(panel("Details").getByRole("button", { name: "Edit" }))
    await user.type(
      panel("Details").getByRole("textbox", { name: "Diameter" }),
      "14 in{Enter}"
    )
    await screen.findByText("Set Diameter on Harlow to Brecken.")
    await user.click(screen.getByRole("tab", { name: "History" }))
    const today = panel("History").getByRole("region", { name: "Today" })
    expect(within(today).getByText("You")).toBeVisible()
    expect(within(today).getByText("14 in")).toBeVisible()
    expect(within(today).getByText(/^\d\d:\d\d$/)).toBeVisible()
  })

  it("says a section with no changes has none yet", async () => {
    const user = await renderScreen()
    act(() => useStudio.getState().selectSection("s-0905"))
    await user.click(screen.getByRole("tab", { name: "History" }))
    expect(panel("History").getByText("No changes yet.")).toBeVisible()
  })

  it("says, away from the sample, that history is not kept here yet", async () => {
    source.value = "store"
    const user = await renderScreen()
    act(() => useStudio.getState().selectSection("s-0140"))
    await user.click(screen.getByRole("tab", { name: "History" }))
    const words = panel("History").getByText(/not kept here yet/)
    expect(words).toBeVisible()
    expect(words.textContent).not.toMatch(/store/i)
  })
})
