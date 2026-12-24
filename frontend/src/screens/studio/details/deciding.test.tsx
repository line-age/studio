import { act, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { Toaster } from "@/components/ui/sonner"
import { useVisitHistory } from "@/data/history"
import { parseNetwork, type Network } from "@/data/schema"

import sample from "../../../../public/fixtures/sample.json"
import { StudioScreen } from "../studio-screen"
import { useCamera, useStudio } from "../studio-store"

/*
 * Deciding a proposed claim in Details (plan 2026-12-18-001, R5 to R7; Figma
 * `224:1508`, frames A to D), on the invented sample: s-0142 (Harlow to
 * Brecken) has a Diameter of 12 in that cite proposed and nothing accepted.
 */

const write = vi.hoisted(() => ({ fails: false }))
/** A test's change to the sample before Studio reads it; none by default. */
const sampleAs = vi.hoisted(() => ({
  change: (network: unknown) => network,
}))

vi.mock("@/data/load-network", async (original) => ({
  ...(await original<typeof import("@/data/load-network")>()),
  loadNetwork: () =>
    Promise.resolve(sampleAs.change(parseNetwork(sample)) as Network),
  dataSource: () => "fixture",
}))
vi.mock("@/data/changes", async (original) => {
  const real = await original<typeof import("@/data/changes")>()
  const { WriteError } = await import("@/data/store/write")
  return {
    ...real,
    applyChange: (...args: Parameters<typeof real.applyChange>) => {
      if (write.fails) throw new WriteError("unreachable")
      return real.applyChange(...args)
    },
  }
})
vi.mock("../map/map-area", () => ({ MapArea: () => null }))

async function openDiameter() {
  await act(async () => {
    render(
      <>
        <StudioScreen />
        <Toaster />
      </>
    )
  })
  const user = userEvent.setup()
  act(() => useStudio.getState().selectSection("s-0142"))
  await user.click(details().getByRole("button", { name: /^Diameter:/ }))
  return user
}

const details = () => within(screen.getByRole("tabpanel", { name: "Details" }))
const claims = () =>
  within(details().getByRole("group", { name: "Claims of Diameter" }))

beforeEach(() => {
  write.fails = false
  sampleAs.change = (network) => network
  localStorage.clear()
  window.history.replaceState(null, "", "/")
  useStudio.setState(useStudio.getInitialState(), true)
  useCamera.setState(useCamera.getInitialState(), true)
  useVisitHistory.setState({ entries: [] })
})

describe("deciding a proposed claim in Details", () => {
  it("shows a proposed claim with its source, who found it, Accept and Reject", async () => {
    await openDiameter()
    expect(claims().getByText("Proposed")).toBeVisible()
    expect(claims().getByText("Found by the Agent")).toBeVisible()
    expect(
      claims().getByRole("button", { name: "Accept 12 in for Diameter" })
    ).toBeEnabled()
    expect(
      claims().getByRole("button", { name: "Reject 12 in for Diameter" })
    ).toBeEnabled()
  })

  it("accepts it: the row holds it, cited, and History says who accepted it", async () => {
    const user = await openDiameter()
    await user.click(
      claims().getByRole("button", { name: "Accept 12 in for Diameter" })
    )
    expect(
      await screen.findByText("Accepted 12 in for Diameter.")
    ).toBeVisible()
    expect(
      details().getByRole("button", { name: /^Diameter: 12 in/ })
    ).toBeVisible()
    expect(claims().getByText("Cited")).toBeVisible()
    expect(claims().queryByText("Proposed")).toBeNull()
    expect(claims().queryByRole("button", { name: /^Accept/ })).toBeNull()
    await user.click(screen.getByRole("tab", { name: "History" }))
    const history = within(screen.getByRole("tabpanel", { name: "History" }))
    const today = history.getByRole("region", { name: "Today" })
    expect(today).toHaveTextContent(
      "You accepted Diameter on Harlow to Brecken"
    )
    expect(within(today).getByText("Found by the Agent")).toBeVisible()
  })

  it("rejects it: it leaves Details and never shows in History", async () => {
    const user = await openDiameter()
    await user.click(
      claims().getByRole("button", { name: "Reject 12 in for Diameter" })
    )
    expect(
      await screen.findByText("Rejected 12 in for Diameter.")
    ).toBeVisible()
    expect(
      details().getByRole("button", { name: /^Diameter: Unknown/ })
    ).toBeVisible()
    expect(claims().queryByText("12 in")).toBeNull()
    // No claim is left to count: the row says only Hide.
    expect(
      details().getByRole("button", { name: /^Diameter: Unknown/ })
    ).not.toHaveTextContent("0 claims")
    await user.click(screen.getByRole("tab", { name: "History" }))
    expect(
      within(screen.getByRole("tabpanel", { name: "History" })).queryByText(
        "12 in"
      )
    ).toBeNull()
  })

  it("says so when it could not be saved, and the buttons work again", async () => {
    write.fails = true
    const user = await openDiameter()
    await user.click(
      claims().getByRole("button", { name: "Accept 12 in for Diameter" })
    )
    expect(await claims().findByRole("alert")).toHaveTextContent(
      /^Couldn't save\. Nothing was changed\./
    )
    expect(claims().getByText("Proposed")).toBeVisible()
    expect(
      claims().getByRole("button", { name: "Accept 12 in for Diameter" })
    ).toBeEnabled()
  })

  it("decides a pipeline's own proposed claim the same way", async () => {
    sampleAs.change = (network) => {
      const n = network as Network
      return {
        ...n,
        pipelines: n.pipelines.map((p) =>
          p.id !== "p-012"
            ? p
            : {
                ...p,
                claims: p.claims.map((c) =>
                  c.attribute !== "Owner"
                    ? c
                    : {
                        ...c,
                        proposals: [
                          {
                            value: "Harlow Fuel Co.",
                            foundBy: "cite",
                            citation: { source: "Plains Gas Review, 1951" },
                          },
                        ],
                      }
                ),
              }
        ),
      }
    }
    await act(async () => {
      render(
        <>
          <StudioScreen />
          <Toaster />
        </>
      )
    })
    const user = userEvent.setup()
    await user.click(
      within(screen.getByRole("navigation", { name: "Network" })).getByRole(
        "button",
        { name: /^Calder Valley,/ }
      )
    )
    await user.click(details().getByRole("button", { name: /^Owner:/ }))
    const owner = within(
      details().getByRole("group", { name: "Claims of Owner" })
    )
    await user.click(
      owner.getByRole("button", { name: "Accept Harlow Fuel Co. for Owner" })
    )
    expect(
      await screen.findByText("Accepted Harlow Fuel Co. for Owner.")
    ).toBeVisible()
  })
})
