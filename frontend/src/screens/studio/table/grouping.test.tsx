import { act, render, screen, within } from "@testing-library/react"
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

async function openTable() {
  const user = userEvent.setup()
  await act(async () => {
    render(<StudioScreen />)
  })
  await user.click(screen.getByRole("button", { name: "Table" }))
  return { user, table: within(screen.getByRole("region", { name: "Table" })) }
}

async function groupBy(
  user: ReturnType<typeof userEvent.setup>,
  table: ReturnType<typeof within>,
  fact: RegExp
) {
  await user.click(table.getByRole("button", { name: /^Group/ }))
  await user.click(await screen.findByRole("menuitem", { name: fact }))
}

const names = (table: ReturnType<typeof within>) =>
  table
    .queryAllByRole("button", { name: /^Go to .* on the map$/ })
    .map((button: HTMLElement) => button.textContent)

beforeEach(() => {
  localStorage.clear()
  window.history.replaceState(null, "", "/")
  useStudio.setState(useStudio.getInitialState(), true)
  useCamera.setState(useCamera.getInitialState(), true)
})

// The whole screen renders for each: slow on a busy machine.
describe("grouping the table", { timeout: 30_000 }, () => {
  it("offers only facts that split the sections, with how many groups each makes", async () => {
    const { user, table } = await openTable()
    await user.click(table.getByRole("button", { name: "Group" }))
    expect(
      await screen.findByRole("menuitem", { name: /First seen\s*2 groups/ })
    ).toBeVisible()
    expect(
      screen.getByRole("menuitem", { name: /Proposed pipeline\s*2 groups/ })
    ).toBeVisible()
    // Every section of the sample is over 100 km: length makes one group.
    expect(screen.queryByRole("menuitem", { name: /Length/ })).toBeNull()
  })

  it("groups by First seen, each group with its count and length, kept in the address", async () => {
    const { user, table } = await openTable()
    await groupBy(user, table, /First seen/)
    expect(
      table.getByRole("button", { name: "Group: First seen" })
    ).toBeVisible()
    expect(window.location.search).toContain("g=first_seen")
    for (const year of ["1931", "1937"])
      expect(
        table.getByRole("checkbox", { name: `Select every section of ${year}` })
      ).toBeVisible()
    expect(table.getByText(/^2 sections · \d+ km$/)).toBeVisible()
    expect(names(table)).toEqual([
      "Alder to Birch",
      "Old route",
      "Birch to Cedar",
      "Dale to Elm",
      "Unnamed section",
    ])
  })

  it("shows three sections of a group, then Show n more, with Unknown last", async () => {
    const { user, table } = await openTable()
    await groupBy(user, table, /Proposed pipeline/)
    expect(names(table)).toEqual([
      "Unnamed section",
      "Alder to Birch",
      "Old route",
      "Birch to Cedar",
    ])
    await user.click(table.getByRole("button", { name: "Show 1 more" }))
    expect(names(table)).toHaveLength(5)
  })

  it("sorts inside each group", async () => {
    const { user, table } = await openTable()
    await groupBy(user, table, /First seen/)
    await user.click(table.getByRole("button", { name: "Diameter" }))
    await user.click(
      await screen.findByRole("menuitem", { name: "Sort Z to A" })
    )
    expect(names(table)).toEqual([
      "Alder to Birch",
      "Old route",
      "Dale to Elm",
      "Birch to Cedar",
      "Unnamed section",
    ])
  })

  it("selects a whole group from its box, which reads some while part is selected", async () => {
    const { user, table } = await openTable()
    await groupBy(user, table, /First seen/)
    act(() => useStudio.getState().select(["s-2"]))
    const box = table.getByRole("checkbox", {
      name: "Select every section of 1937",
    })
    expect(box).toHaveAttribute("aria-checked", "mixed")
    await user.click(box)
    expect([...useStudio.getState().selection].sort()).toEqual([
      "s-2",
      "s-3",
      "s-4",
    ])
    expect(box).toBeChecked()
  })

  it("folds a group away and back", async () => {
    const { user, table } = await openTable()
    await groupBy(user, table, /First seen/)
    await user.click(table.getByRole("button", { name: "Fold 1931" }))
    expect(names(table)).not.toContain("Alder to Birch")
    await user.click(table.getByRole("button", { name: "Unfold 1931" }))
    expect(names(table)).toContain("Alder to Birch")
  })
})
