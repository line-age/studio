import { act, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import electric from "../../../public/fixtures/sample-electric.json"
import sample from "../../../public/fixtures/sample.json"
import contract from "@/data/attribute-rules.json"
import { factLabel, sectionAttributes } from "@/data/fact-catalogue"
import { NETWORK_KEYS, wordsOf } from "@/data/network-words"
import { parseNetwork, type Network } from "@/data/schema"

import { StudioScreen } from "./studio-screen"
import { useCamera, useStudio } from "./studio-store"
import { columnsFor } from "./table/columns"

const load = vi.hoisted(() => ({ network: null as Network | null }))
vi.mock("@/data/load-network", async (original) => ({
  ...(await original<typeof import("@/data/load-network")>()),
  loadNetwork: () => Promise.resolve(load.network),
}))
vi.mock("./map/map-area", () => ({ MapArea: () => null }))

const gasNetwork = parseNetwork(sample)
const electricNetwork = parseNetwork(electric)
const roadNetwork: Network = { ...electricNetwork, network: "road" }

async function renderScreen(network: Network) {
  load.network = network
  await act(async () => {
    render(<StudioScreen />)
  })
  return userEvent.setup()
}

const details = () => within(screen.getByRole("tabpanel", { name: "Details" }))
const row = (label: string) => {
  const held = details().getByText(label, { selector: "span" }).parentElement
  if (!held) throw new Error(`No row for ${label}`)
  return held
}

beforeEach(() => {
  localStorage.clear()
  window.history.replaceState(null, "", "/")
  useStudio.setState(useStudio.getInitialState(), true)
  useCamera.setState(useCamera.getInitialState(), true)
})

describe("every attribute of a network", () => {
  it.each(NETWORK_KEYS)(
    "on %s: each one a section can hold has a column and a row in Details",
    (network) => {
      const held = contract.attributes
        .filter(
          (a) =>
            a.feature_kinds.includes("section") &&
            (a.networks === null || a.networks.includes(network)) &&
            (a.value_type !== "enum" || (a.enum_values ?? []).length > 0) &&
            a.key !== "name"
        )
        .map((a) => (a.key === "route" ? "Geometry" : factLabel(a.key)))
      const w = wordsOf({ network })
      const columns = columnsFor(w).map((c) => c.label(w))
      expect(columns).toEqual(expect.arrayContaining(held))
      expect(sectionAttributes(network)).toEqual(expect.arrayContaining(held))
      expect(columns).toEqual(
        expect.arrayContaining(
          sectionAttributes(network).filter((a) => a !== "Build date")
        )
      )
      expect(columns).not.toContain("Build date")
    }
  )

  it.each([
    ["gas", gasNetwork, ["Diameter"], ["Voltage", "Lanes"]],
    ["electric", electricNetwork, ["Voltage"], ["Diameter", "Lanes"]],
    ["road", roadNetwork, ["Gauge", "Lanes"], ["Diameter", "Voltage"]],
  ])(
    "a section's Details on %s shows that network's own",
    async (_, network, own, others) => {
      await renderScreen(network)
      act(() => useStudio.getState().selectSection(network.sections[0].id))
      for (const label of [
        ...own,
        "Status",
        "Build date",
        "Geometry",
        "Traced by",
      ])
        expect(row(label)).toBeVisible()
      for (const label of [...others, "Length", "State"])
        expect(details().queryByText(label)).toBeNull()
    }
  )
})

describe("Status and Build date in Details", () => {
  it("read in plain words and open to their claim; Build date does not edit", async () => {
    const user = await renderScreen(gasNetwork)
    act(() => useStudio.getState().selectSection("s-0140"))
    expect(row("Build date")).toHaveTextContent("In service by 1934")
    expect(row("Status")).toHaveTextContent("In operation")
    await user.click(details().getByRole("button", { name: /^Status, / }))
    expect(details().queryByText("operational")).toBeNull()
    expect(
      details().getByRole("group", { name: "Claims of Status" })
    ).toBeVisible()
    await user.click(details().getByRole("button", { name: /^Build date:/ }))
    expect(
      details().getByRole("group", { name: "Claims of Build date" })
    ).toBeVisible()
    expect(details().queryByText(/Not editable|is read from/)).toBeNull()
    expect(details().queryByRole("textbox")).toBeNull()
  })

  it("asks nobody to search for a line's shape", async () => {
    const without = gasNetwork.sections.find((s) =>
      s.values.some((v) => v.attribute === "Geometry" && v.value === null)
    )
    if (!without) throw new Error("The sample has no section without one.")
    await renderScreen(gasNetwork)
    act(() => useStudio.getState().selectSection(without.id))
    expect(row("Geometry")).toHaveTextContent("Unknown")
    expect(
      within(row("Geometry")).queryByRole("button", { name: /^Find a source/ })
    ).toBeNull()
  })
})

describe("Status in the table's filter", () => {
  it("offers the values in the words the cells use", async () => {
    const user = await renderScreen(gasNetwork)
    await user.click(screen.getByRole("button", { name: "Table" }))
    act(() =>
      useStudio.getState().setRows([
        {
          fact: "status",
          comparison: "any-of",
          values: ["operational"],
          low: null,
          high: null,
          inAnyGroup: false,
          from: "person",
        },
      ])
    )
    const table = within(screen.getByRole("region", { name: "Table" }))
    await user.click(table.getByRole("button", { name: "Filter · 1" }))
    const line = await screen.findByRole("group", { name: "Status filter" })
    expect(line).toHaveTextContent("In operation")
    expect(line).not.toHaveTextContent("operational")
  })
})

describe("a selection of several", () => {
  it("shows every attribute, and edits only what a person can type or pick", async () => {
    const user = await renderScreen(gasNetwork)
    act(() => useStudio.getState().select(["s-0140", "s-0900", "s-0901"]))
    await user.click(screen.getByRole("button", { name: "Details" }))
    const attributes = within(
      details().getByRole("region", { name: "Attributes" })
    )
    for (const label of sectionAttributes("gas"))
      expect(attributes.getByText(label)).toBeVisible()
    expect(attributes.getByRole("button", { name: /^Diameter:/ })).toBeVisible()
    expect(attributes.getByRole("button", { name: /^Status:/ })).toBeVisible()
    expect(
      attributes.queryByRole("button", { name: /^Build date:/ })
    ).toBeNull()
    expect(details().queryByText("Mixed")).toBeNull()
    expect(details().getAllByText("Diameter")).toHaveLength(1)
  })
})
