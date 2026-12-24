import { act, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { Toaster } from "@/components/ui/sonner"
import { testNetwork } from "@/test/network"

import { StudioScreen } from "../studio-screen"
import { useCamera, useStudio } from "../studio-store"

/*
 * The table while "Waiting for review" is on (plan 2026-12-18-001, R8a;
 * Figma `224:1508`, frame E), on the invented test network: s-2 has a
 * Diameter of 8 in proposed, and another section waits only on a proposed
 * pipeline, a link, which is not a claim waiting for review.
 */

vi.mock("@/data/load-network", async (original) => ({
  ...(await original<typeof import("@/data/load-network")>()),
  loadNetwork: () => Promise.resolve(testNetwork()),
}))
vi.mock("../map/map-area", () => ({ MapArea: () => null }))

async function openWaiting() {
  const user = userEvent.setup()
  await act(async () => {
    render(
      <>
        <StudioScreen />
        <Toaster />
      </>
    )
  })
  // As a link or the Agent would turn it on.
  act(() => useStudio.setState({ needsDecisionOnly: true }))
  await user.click(screen.getByRole("button", { name: "Table" }))
  return { user, table: within(screen.getByRole("region", { name: "Table" })) }
}

beforeEach(() => {
  localStorage.clear()
  window.history.replaceState(null, "", "/")
  useStudio.setState(useStudio.getInitialState(), true)
  useCamera.setState(useCamera.getInitialState(), true)
})

describe("the table of claims waiting for review", { timeout: 30_000 }, () => {
  it("lists one row per claim waiting, with what holds now and what is proposed", async () => {
    const { table } = await openWaiting()
    expect(table.getByRole("heading", { name: "Claims waiting" })).toBeVisible()
    const rows = within(
      table.getByRole("table", { name: "Claims waiting for review" })
    ).getAllByRole("row")
    // The head, then one claim: s-2's diameter. Nothing for a proposed link.
    expect(rows).toHaveLength(2)
    expect(rows[1]).toHaveTextContent("Diameter")
    expect(rows[1]).toHaveTextContent("8 in")
    expect(within(rows[1]).getByText("Proposed")).toBeVisible()
    expect(within(rows[1]).getByText("Unknown")).toBeVisible()
    // Nothing is decided in the table.
    expect(table.queryByRole("button", { name: /^Accept/ })).toBeNull()
  })

  it("lights the section's line on the map while the pointer is on its claim", async () => {
    const { user, table } = await openWaiting()
    const row = within(
      table.getByRole("table", { name: "Claims waiting for review" })
    ).getAllByRole("row")[1]
    await user.hover(row)
    expect(useStudio.getState().pointedIds).toEqual(["s-2"])
    await user.unhover(row)
    expect(useStudio.getState().pointedIds).toBeNull()
  })

  it("opens the section's Details at the fact, and a claim decided there leaves the table", async () => {
    const { user, table } = await openWaiting()
    await user.click(table.getByRole("button", { name: /^Read Diameter of / }))
    const details = within(screen.getByRole("tabpanel", { name: "Details" }))
    const claims = within(
      details.getByRole("group", { name: "Claims of Diameter" })
    )
    await user.click(
      claims.getByRole("button", { name: "Accept 8 in for Diameter" })
    )
    expect(await table.findByText("Nothing waiting for review.")).toBeVisible()
  })

  it("lists sections again once its chip takes the filter off", async () => {
    const { user, table } = await openWaiting()
    await user.click(
      table.getByRole("button", {
        name: "Show every section, not only those waiting for review",
      })
    )
    expect(table.getByRole("heading", { name: "Sections" })).toBeVisible()
    expect(useStudio.getState().needsDecisionOnly).toBe(false)
  })
})
