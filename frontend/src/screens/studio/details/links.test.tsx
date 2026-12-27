import { act, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { Toaster } from "@/components/ui/sonner"
import { useVisitHistory } from "@/data/history"
import { parseNetwork, type Network } from "@/data/schema"

import sample from "../../../../public/fixtures/sample.json"
import { StudioScreen } from "../studio-screen"
import { useCamera, useStudio } from "../studio-store"

const write = vi.hoisted(() => ({ fails: false }))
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

async function open(sectionId: string) {
  await act(async () => {
    render(
      <>
        <StudioScreen />
        <Toaster />
      </>
    )
  })
  act(() => useStudio.getState().selectSection(sectionId))
  return userEvent.setup()
}

const details = () => within(screen.getByRole("tabpanel", { name: "Details" }))
const links = () => within(details().getByRole("region", { name: "Links" }))
const card = (label: string) =>
  within(links().getByRole("group", { name: `Proposed link, ${label}` }))

beforeEach(() => {
  write.fails = false
  sampleAs.change = (network) => network
  localStorage.clear()
  window.history.replaceState(null, "", "/")
  useStudio.setState(useStudio.getInitialState(), true)
  useCamera.setState(useCamera.getInitialState(), true)
  useVisitHistory.setState({ entries: [] })
})

describe("a section's links in Details", () => {
  it("has no Links group on a section with no link, and keeps Pipeline under Attributes", async () => {
    await open("s-0143")
    expect(details().queryByRole("region", { name: "Links" })).toBeNull()
    const attributes = within(
      details().getByRole("region", { name: "Attributes" })
    )
    expect(attributes.getByText("Pipeline")).toBeVisible()
  })

  it("lists a proposed end by the map that first leaves the line out", async () => {
    await open("s-0146")
    expect(
      links().getByRole("button", {
        name: /^Same as: Line gone by 1937 proposed/,
      })
    ).toBeVisible()
  })

  it("opens a proposed end: what it does, both maps, who proposed it, Confirm and Reject", async () => {
    const user = await open("s-0146")
    await user.click(links().getByRole("button", { name: /^Same as: / }))
    const end = card("Same as")
    expect(end.getByText("Ends this section")).toBeVisible()
    expect(end.getByText("Proposed")).toBeVisible()
    expect(end.getByText("score 0.99")).toBeVisible()
    const maps = end.getAllByRole("listitem")
    expect(maps[0]).toHaveTextContent("Shown on Trunk gas lines map, 1931")
    expect(maps[1]).toHaveTextContent("Not on Trunk gas lines map, 1937")
    expect(end.getByText("Proposed by stitch")).toBeVisible()
    expect(
      end.getByText(/Confirming ends this section at the 1937 map/)
    ).toBeVisible()
    expect(
      end.getByRole("button", {
        name: "Confirm that Line gone by 1937 ends Tolland to Pell",
      })
    ).toBeEnabled()
    expect(
      end.getByRole("button", {
        name: "Reject that Line gone by 1937 ends Tolland to Pell",
      })
    ).toBeEnabled()
  })

  it("confirms it: the link reads confirmed and has no buttons", async () => {
    const user = await open("s-0146")
    await user.click(links().getByRole("button", { name: /^Same as: / }))
    await user.click(card("Same as").getByRole("button", { name: /^Confirm/ }))
    expect(
      await screen.findByText("Confirmed the end of Tolland to Pell.")
    ).toBeVisible()
    expect(links().getByText("Line gone by 1937")).toBeVisible()
    expect(links().getByText("confirmed")).toBeVisible()
    expect(links().queryByRole("button", { name: /^Confirm/ })).toBeNull()
    expect(links().queryByRole("button", { name: /^Same as: / })).toBeNull()
  })

  it("rejects it: the link leaves Details", async () => {
    const user = await open("s-0146")
    await user.click(links().getByRole("button", { name: /^Same as: / }))
    await user.click(card("Same as").getByRole("button", { name: /^Reject/ }))
    expect(
      await screen.findByText("Rejected the proposed end of Tolland to Pell.")
    ).toBeVisible()
    expect(details().queryByRole("region", { name: "Links" })).toBeNull()
  })

  it("says why when a decision is not saved, and the buttons work again", async () => {
    write.fails = true
    const user = await open("s-0146")
    await user.click(links().getByRole("button", { name: /^Same as: / }))
    await user.click(card("Same as").getByRole("button", { name: /^Confirm/ }))
    expect(await card("Same as").findByRole("alert")).toHaveTextContent(
      /Couldn.t save/
    )
    expect(
      card("Same as").getByRole("button", { name: /^Confirm/ })
    ).toBeEnabled()
  })

  it("opens a proposed cut with its reason and no buttons", async () => {
    const user = await open("s-0147")
    await user.click(
      links().getByRole("button", {
        name: /^Overlaps: Line gone by 1937 proposed/,
      })
    )
    const cut = card("Overlaps")
    expect(cut.getByText("Covers part of this section")).toBeVisible()
    expect(cut.getByText(/It cannot be decided here yet/)).toBeVisible()
    expect(cut.queryByRole("button")).toBeNull()
  })

  it("has no buttons on a proposed end whose maps could not be read", async () => {
    sampleAs.change = (network) => {
      const held = network as Network
      return {
        ...held,
        sections: held.sections.map((s) =>
          s.id === "s-0146"
            ? {
                ...s,
                proposedEnds: s.proposedEnds.map((e) => ({
                  ...e,
                  citations: [],
                })),
              }
            : s
        ),
      }
    }
    const user = await open("s-0146")
    await user.click(
      links().getByRole("button", {
        name: /^Same as: Line traced as gone proposed/,
      })
    )
    const end = card("Same as")
    expect(end.getByText(/could not be read/)).toBeVisible()
    expect(end.queryByRole("button")).toBeNull()
  })

  it("closes an opened link on a second press", async () => {
    const user = await open("s-0147")
    await user.click(links().getByRole("button", { name: /^Overlaps: / }))
    await user.click(links().getByRole("button", { name: /^Overlaps: / }))
    expect(
      links().getByRole("button", { name: /^Overlaps: .*proposed/ })
    ).toHaveAttribute("aria-expanded", "false")
  })

  it("lists a link to another section and goes there on a press", async () => {
    const user = await open("s-0142")
    expect(links().getByText("Same as")).toBeVisible()
    expect(links().getByText("proposed")).toBeVisible()
    await user.click(
      links().getByRole("button", { name: "Harlow to Brecken, earlier route" })
    )
    expect(
      details().getByRole("heading", {
        name: "Harlow to Brecken, earlier route",
      })
    ).toBeVisible()
  })
})
