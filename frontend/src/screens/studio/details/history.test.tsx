import { act, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { Toaster } from "@/components/ui/sonner"
import { useVisitHistory } from "@/data/history"
import { parseNetwork, type Network } from "@/data/schema"

import sample from "../../../../public/fixtures/sample.json"
import { StudioScreen } from "../studio-screen"
import { useCamera, useStudio } from "../studio-store"

/*
 * The right panel's History on the invented sample: who changed what about
 * the thing Details reads, newest first, by day; the sample's own changes
 * and what a person changes in this visit. The map is not drawn here.
 */

const source = vi.hoisted(() => ({ value: "fixture" }))
/** A test's change to the sample before Studio reads it; none by default. */
const sampleAs = vi.hoisted(() => ({
  change: (network: unknown) => network,
}))

vi.mock("@/data/load-network", async (original) => ({
  ...(await original<typeof import("@/data/load-network")>()),
  loadNetwork: () =>
    Promise.resolve(sampleAs.change(parseNetwork(sample)) as Network),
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

/** Every day of the open History, older ones included. */
async function showAll(user: ReturnType<typeof userEvent.setup>) {
  let more: HTMLElement | null
  while (
    (more = panel("History").queryByRole("button", {
      name: "Show older changes",
    }))
  )
    await user.click(more)
}

beforeEach(() => {
  // A fixed today, a week after the sample's latest change; only the clock.
  vi.useFakeTimers({ toFake: ["Date"] })
  vi.setSystemTime(new Date("2026-12-20T12:00:00Z"))
  source.value = "fixture"
  sampleAs.change = (network) => network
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
    // A section's change is the pipeline's too.
    expect(
      panel("History").getByText("Harlow to Brecken, earlier route")
    ).toBeVisible()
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
      panel("Details").getByRole("spinbutton", { name: "Diameter" }),
      "14{Enter}"
    )
    await screen.findByText("Set Diameter on Harlow to Brecken.")
    await user.click(screen.getByRole("tab", { name: "History" }))
    const today = panel("History").getByRole("region", { name: "Today" })
    expect(within(today).getByText("You")).toBeVisible()
    // Once: the claim it wrote is the same change, told by the edit.
    expect(within(today).getByText("14 in")).toBeVisible()
    expect(within(today).getByText(/^\d\d:\d\d$/)).toBeVisible()
  })

  it("shows each of a section's claims with who, when and its citations", async () => {
    const user = await renderScreen()
    act(() => useStudio.getState().selectSection("s-0140"))
    await user.click(screen.getByRole("tab", { name: "History" }))
    const status = panel("History").getByRole("region", { name: "18 Nov 2026" })
    expect(status).toHaveTextContent(
      "Status recorded on Marsh Fork to Calder Jct"
    )
    expect(within(status).getByText("In operation")).toBeVisible()
    expect(within(status).getByText(/1934/)).toBeVisible()
    expect(
      within(status).getByRole("link", { name: "Plains Gas Review, 1936" })
    ).toHaveAttribute("href", "https://example.org/plains-gas-review/1936")
    await user.click(
      panel("History").getByRole("button", { name: "Show older changes" })
    )
    const diameter = panel("History").getByRole("region", {
      name: "14 Nov 2026",
    })
    expect(diameter).toHaveTextContent(
      "Diameter recorded on Marsh Fork to Calder Jct"
    )
    expect(within(diameter).getByText("12 in")).toBeVisible()
    // A map: its edition's date, where on it, and its words.
    expect(
      within(diameter).getByText(
        "Trunk gas lines map, 1937, as of 31 December 1937"
      )
    ).toBeVisible()
    expect(within(diameter).getByText("grid ref. D-5")).toBeVisible()
    expect(within(diameter).getByText("“12 IN.”")).toBeVisible()
    const traced = panel("History").getByRole("region", { name: "1 Sep 2026" })
    expect(traced).toHaveTextContent(
      "Tracer One (invented) traced Marsh Fork to Calder Jct from the 1931 edition"
    )
  })

  it("lists a pipeline's own claims and its sections' claims", async () => {
    const user = await renderScreen()
    await user.click(list().getByRole("button", { name: /^Calder Valley,/ }))
    await user.click(screen.getByRole("tab", { name: "History" }))
    const older = () =>
      user.click(
        panel("History").getByRole("button", { name: "Show older changes" })
      )
    await older()
    await older()
    const set = panel("History").getByRole("region", { name: "25 Nov 2026" })
    expect(set).toHaveTextContent("Reviewer Two set Operator on Calder Valley")
    expect(within(set).getByText("Replaced Calder Pipe Line Co.")).toBeVisible()
    // Found by a tool and accepted: on the day it was accepted, by who did.
    const accepted = panel("History").getByRole("region", {
      name: "22 Nov 2026",
    })
    expect(accepted).toHaveTextContent(
      "Reviewer One accepted Name on Calder Valley"
    )
    expect(
      within(accepted).getByText("Found by the Agent, 20 Nov 2026")
    ).toBeVisible()
    await older()
    expect(
      panel("History").getByRole("region", { name: "14 Nov 2026" })
    ).toHaveTextContent("Diameter recorded on Marsh Fork to Calder Jct")
  })

  it("never shows a proposed claim or a proposed link, and lists claims with no date last", async () => {
    const user = await renderScreen()
    act(() => useStudio.getState().selectSection("s-0142"))
    await user.click(screen.getByRole("tab", { name: "History" }))
    await showAll(user)
    const days = panel("History").getAllByRole("region")
    expect(days.at(-1)).toHaveAccessibleName("Undated")
    // s-0142 has a proposed diameter of 12 in and a proposed same-section link.
    expect(panel("History").queryByText(/proposed/i)).toBeNull()
    expect(panel("History").queryByText("12 in")).toBeNull()
    expect(panel("History").queryByText(/is the same section as/)).toBeNull()
  })

  it("opens a linked section in Details from its confirmed link", async () => {
    sampleAs.change = (network) => {
      const n = network as Network
      return {
        ...n,
        sections: n.sections.map((s) => ({
          ...s,
          links: s.links?.map((l) => ({ ...l, status: "confirmed" as const })),
        })),
      }
    }
    const user = await renderScreen()
    act(() => useStudio.getState().selectSection("s-0142"))
    await user.click(screen.getByRole("tab", { name: "History" }))
    await showAll(user)
    const undated = panel("History").getByRole("region", { name: "Undated" })
    expect(undated).toHaveTextContent(
      "Harlow to Brecken is the same section as Harlow to Brecken, earlier route"
    )
    await user.click(
      within(undated).getByRole("button", {
        name: "Harlow to Brecken, earlier route",
      })
    )
    expect(screen.getByRole("tab", { name: "Details" })).toHaveAttribute(
      "aria-selected",
      "true"
    )
    expect(
      panel("Details").getByText("Harlow to Brecken, earlier route")
    ).toBeVisible()
  })

  it("on store's data, shows a section's claims from its detail", async () => {
    source.value = "store"
    const user = await renderScreen()
    act(() => useStudio.getState().selectSection("s-0140"))
    await user.click(screen.getByRole("tab", { name: "History" }))
    expect(panel("History").queryByText(/not kept here yet/)).toBeNull()
    expect(
      panel("History").getByRole("region", { name: "18 Nov 2026" })
    ).toHaveTextContent("Status recorded on Marsh Fork to Calder Jct")
  })

  it("says, for a set on store's data, that history is not kept here yet", async () => {
    source.value = "store"
    const user = await renderScreen()
    await user.click(list().getByRole("button", { name: /^All sections/ }))
    await user.click(screen.getByRole("tab", { name: "History" }))
    const words = panel("History").getByText(/not kept here yet/)
    expect(words).toBeVisible()
    expect(words.textContent).not.toMatch(/store/i)
  })
})
