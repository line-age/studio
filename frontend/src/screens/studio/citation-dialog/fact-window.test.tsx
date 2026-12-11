import { act, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { Network } from "@/data/schema"
import {
  factClaim,
  factFeatures,
  factNetwork,
  page,
  SECTION,
} from "@/test/fact-payloads"
import { toNetwork } from "@/test/full-network"
import { rowsFor } from "@/test/store-payloads"

import { StudioScreen } from "../studio-screen"
import { useCamera, useStudio } from "../studio-store"

/*
 * The fact window (Figma section 30): every claim of one fact, one card each,
 * on invented store answers read through to-network.ts as Studio reads them.
 */

const data = vi.hoisted(() => ({ network: null as null | (() => Network) }))
vi.mock("@/data/load-network", async (original) => ({
  ...(await original<typeof import("@/data/load-network")>()),
  loadNetwork: () => Promise.resolve((data.network ?? factNetwork)()),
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
  data.network = null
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
        name: "Sources disagree: 8 in and 10 in. A section has one size for its whole life.",
      })
    ).toBeInTheDocument()
  })

  it("says the same sentence in the window, and marks the two cards that disagree", async () => {
    const { window } = await openFact("Diameter")
    expect(window).toHaveTextContent(
      "Sources disagree: 8 in and 10 in. A section has one size for its whole life."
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

  it("reads Build date from the status, says so, and shows those status claims", async () => {
    data.network = () => {
      const features = factFeatures()
      features[0].claims.push(
        factClaim(
          "uc",
          "status",
          { value_text: "under_construction" },
          { valid_edtf: "1939" }
        ),
        factClaim(
          "op",
          "status",
          { value_text: "operational" },
          { valid_edtf: "1940/.." }
        )
      )
      return factNetwork(features)
    }
    const { window } = await openFact("Build date")
    expect(window).toHaveTextContent(
      "A section has no build date of its own. This is read from its status"
    )
    const cards = within(group(window, "Status · 2 accepted")).getAllByRole(
      "listitem",
      { name: /^(Under construction|In operation)$/ }
    )
    expect(cards.map((c) => c.getAttribute("aria-label"))).toEqual([
      "Under construction",
      "In operation",
    ])
    expect(cards[1]).toHaveTextContent("PeriodFrom 1940")
  })

  it("says which value a person's correction replaced", async () => {
    data.network = () => {
      const features = factFeatures()
      const cite = features[0].claims.find((c) => c.id === "d-cite")!
      cite.status = "rejected"
      cite.reviews = [
        {
          verdict: "correct",
          reviewer_name: "Sample Person",
          created_at: "2026-11-26T10:00:00Z",
          replaced_by_claim_id: "d-hand",
        },
      ]
      return factNetwork(features)
    }
    const { window } = await openFact("Diameter")
    const card = within(group(window, "Accepted · 1")).getByRole("listitem", {
      name: "8 in",
    })
    expect(card).toHaveTextContent("Replaced10 in")
    // One value holds: no mark.
    expect(within(window).queryByRole("img")).toBeNull()
  })

  it("says a section's own owner differs from its pipeline's, and applies to it only", async () => {
    const LINE = "60000000-0000-4000-8000-000000000011"
    data.network = () => {
      const features = factFeatures()
      features[0].claims.push(
        factClaim("own-owner", "owner", { value_text: "Harlow Gas Co." })
      )
      const line = {
        id: LINE,
        label: "Calder Valley",
        created_at: null,
        dates: null,
        links: [],
        inherited_claims: [],
        claims: [
          factClaim(
            "line-owner",
            "owner",
            { value_text: "Calder Gas Co." },
            { citations: [page("line")] }
          ),
        ],
      }
      return toNetwork("Fact test network", rowsFor(features), features, {
        lines: [line],
        links: [
          {
            id: "member",
            from_feature_id: SECTION,
            to_feature_id: LINE,
            relation: "part_of",
            status: "confirmed",
          },
        ],
      })
    }
    const { window } = await openFact("Owner")
    expect(window).toHaveTextContent(
      "Differs from the pipeline, which has Calder Gas Co. One of the two may be wrong."
    )
    expect(
      within(group(window, "Accepted · 1")).getByRole("listitem", {
        name: "Harlow Gas Co.",
      })
    ).toHaveTextContent("Applies toThis section only")
  })
})
