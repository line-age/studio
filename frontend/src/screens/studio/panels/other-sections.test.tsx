import { act, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { StoreFeature } from "@/data/store/client"
import { routeClaim } from "@/test/fact-payloads"
import { toNetwork } from "@/test/full-network"
import { rowsFor } from "@/test/store-payloads"

import { StudioScreen } from "../studio-screen"
import { useCamera, useStudio } from "../studio-store"

/*
 * A section's links to other sections, under its facts (Figma section 30,
 * board D): read only, a row opens the other section. Invented sections.
 */

const ASH = "70000000-0000-4000-8000-000000000001"
const OAK = "70000000-0000-4000-8000-000000000002"

const section = (id: string, label: string, links: StoreFeature["links"]) => ({
  id,
  label,
  created_at: null,
  dates: null,
  inherited_claims: [],
  claims: [routeClaim(`route-${label}`)],
  links,
})

function network() {
  const links = [
    {
      id: "link-same",
      from_feature_id: ASH,
      to_feature_id: OAK,
      relation: "same_as",
      status: "proposed",
    },
  ]
  const features = [
    section(ASH, "Ash to Oak", links),
    section(OAK, "Oak to Elm", links),
  ]
  return toNetwork("Links test network", rowsFor(features), features)
}

vi.mock("@/data/load-network", async (original) => ({
  ...(await original<typeof import("@/data/load-network")>()),
  loadNetwork: () => Promise.resolve(network()),
}))
vi.mock("../map/map-area", () => ({ MapArea: () => null }))

beforeEach(() => {
  localStorage.clear()
  window.history.replaceState(null, "", "/")
  useStudio.setState(useStudio.getInitialState(), true)
  useCamera.setState(useCamera.getInitialState(), true)
})

describe("other sections", () => {
  it("lists a section's link to another, says it is only proposed, and opens the other on a click", async () => {
    await act(async () => {
      render(<StudioScreen />)
    })
    const user = userEvent.setup()
    await user.type(
      screen.getByRole("combobox", { name: "Search name or code" }),
      "ash to{Enter}"
    )
    const group = screen.getByRole("group", { name: "Other sections" })
    const row = within(group).getByRole("treeitem")
    expect(row).toHaveTextContent("Same asOak to Elm")
    expect(row).toHaveTextContent("Proposed")
    await user.click(row)
    expect(useStudio.getState().selectedSectionId).toBe(OAK)
  })
})
