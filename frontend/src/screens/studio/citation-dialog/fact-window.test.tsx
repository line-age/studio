import { act, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { factNetwork } from "@/test/fact-payloads"

import { StudioScreen } from "../studio-screen"
import { useCamera, useStudio } from "../studio-store"

/*
 * The fact window (Figma section 30): every claim of one fact, one card each,
 * on invented store answers read through to-network.ts as Studio reads them.
 */

vi.mock("@/data/load-network", async (original) => ({
  ...(await original<typeof import("@/data/load-network")>()),
  loadNetwork: () => Promise.resolve(factNetwork()),
}))
vi.mock("../map/map-area", () => ({ MapArea: () => null }))

async function openFact(attribute: string) {
  await act(async () => {
    render(<StudioScreen />)
  })
  const user = userEvent.setup()
  await user.type(
    screen.getByRole("combobox", { name: "Search name or code" }),
    "ash to{Enter}"
  )
  const claims = screen.getByRole("group", { name: "Claims of Ash to Oak" })
  const row = within(claims)
    .getAllByRole("treeitem")
    .find((item) => item.textContent?.startsWith(attribute))!
  await user.click(row)
  return { user, window: screen.getByRole("dialog") }
}

beforeEach(() => {
  localStorage.clear()
  window.history.replaceState(null, "", "/")
  useStudio.setState(useStudio.getInitialState(), true)
  useCamera.setState(useCamera.getInitialState(), true)
})

const group = (window: HTMLElement, name: string | RegExp) =>
  within(window).getByRole("list", { name })

describe("the fact window", () => {
  it("shows two accepted claims of one fact as two cards, each with its own source", async () => {
    const { window } = await openFact("Diameter")
    const cards = within(group(window, "Accepted · 2")).getAllByRole(
      "listitem",
      { name: /in$/ }
    )
    expect(cards.map((card) => card.getAttribute("aria-label"))).toEqual([
      "8 in",
      "10 in",
    ])
    expect(cards[0]).toHaveTextContent("Invented trunk map, 1937")
    expect(cards[0]).not.toHaveTextContent("Invented Gas Journal d-cite")
    expect(cards[1]).toHaveTextContent("Invented Gas Journal d-cite")
  })

  it("lists every source of a proposal", async () => {
    const { window } = await openFact("Diameter")
    const proposal = within(group(window, "Proposed · 1")).getByRole(
      "listitem",
      { name: "16 in" }
    )
    expect(proposal).toHaveTextContent("2 sources")
    expect(proposal).toHaveTextContent("First journal")
    expect(proposal).toHaveTextContent("Second journal")
    expect(proposal).toHaveTextContent("Accepted byNobody yet")
  })

  it("says who found a claim and who accepted it, or who set it", async () => {
    const { window } = await openFact("Diameter")
    const accepted = group(window, "Accepted · 2")
    const found = within(accepted).getByRole("listitem", { name: "10 in" })
    expect(found).toHaveTextContent("Found bycite · 24 Nov 2026")
    expect(found).toHaveTextContent("Accepted bySample Person · 25 Nov 2026")
    expect(found).toHaveTextContent("Period1929 to 1935")
    const set = within(accepted).getByRole("listitem", { name: "8 in" })
    expect(set).toHaveTextContent("Set bySample Person · 26 Nov 2026")
    expect(set).not.toHaveTextContent("Found by")
  })

  it("marks a proposed claim with the purple word and an accepted one with none", async () => {
    const { window } = await openFact("Diameter")
    expect(
      within(group(window, "Accepted · 2")).queryByText("Proposed")
    ).toBeNull()
    expect(
      within(group(window, "Proposed · 1")).getByText("Proposed")
    ).toBeVisible()
  })

  it("says how many accepted claims have no source, so are not values", async () => {
    const { window } = await openFact("Diameter")
    expect(window).toHaveTextContent(
      "1 claim has no source, so it is not a value."
    )
    expect(window).not.toHaveTextContent("30 in")
  })

  it("opens the section's Edit window from Edit, for a fact it can change", async () => {
    const { user, window } = await openFact("Diameter")
    await user.click(within(window).getByRole("button", { name: "Edit" }))
    expect(useStudio.getState().editing).toMatchObject({
      kind: "edit-sections",
      sectionIds: [expect.any(String)],
    })
  })

  it("marks the row of two disagreeing diameters with the latest value and the icon", async () => {
    await act(async () => {
      render(<StudioScreen />)
    })
    const user = userEvent.setup()
    await user.type(
      screen.getByRole("combobox", { name: "Search name or code" }),
      "ash to{Enter}"
    )
    const row = within(
      screen.getByRole("group", { name: "Claims of Ash to Oak" })
    )
      .getAllByRole("treeitem")
      .find((item) => item.textContent?.startsWith("Diameter"))!
    expect(row).toHaveTextContent("8 in")
    expect(row).not.toHaveTextContent("10 in")
    expect(
      within(row).getByRole("img", {
        name: "Sources disagree: 8 in and 10 in hold for the same years.",
      })
    ).toBeInTheDocument()
  })

  it("says the same sentence in the window, and marks the two cards that disagree", async () => {
    const { window } = await openFact("Diameter")
    expect(window).toHaveTextContent(
      "Sources disagree: 8 in and 10 in hold for the same years."
    )
    const accepted = group(window, "Accepted · 2")
    for (const value of ["8 in", "10 in"]) {
      expect(
        within(
          within(accepted).getByRole("listitem", { name: value })
        ).getByRole("img")
      ).toBeInTheDocument()
    }
  })

  it("opens the window from the row with Enter", async () => {
    await act(async () => {
      render(<StudioScreen />)
    })
    const user = userEvent.setup()
    await user.type(
      screen.getByRole("combobox", { name: "Search name or code" }),
      "ash to{Enter}"
    )
    const row = within(
      screen.getByRole("group", { name: "Claims of Ash to Oak" })
    )
      .getAllByRole("treeitem")
      .find((item) => item.textContent?.startsWith("Diameter"))!
    row.focus()
    await user.keyboard("{Enter}")
    expect(screen.getByRole("dialog", { name: "Diameter" })).toBeVisible()
  })
})
