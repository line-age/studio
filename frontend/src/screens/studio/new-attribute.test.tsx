import { act, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, expect, it, vi } from "vitest"

import { testNetwork } from "@/test/network"

import { StudioScreen } from "./studio-screen"
import { useCamera, useStudio } from "./studio-store"

// The test setup read the rules already: Studio is loaded again with these.
vi.hoisted(() => vi.resetModules())

/** An attribute Studio has never heard of, added to the rules file only. */
vi.mock("@/data/attribute-rules.json", async (original) => {
  const { default: rules } = await original<{
    default: { attributes: { key: string }[] }
  }>()
  const like = rules.attributes.find((a) => a.key === "diameter")
  return {
    default: {
      ...rules,
      attributes: [
        ...rules.attributes,
        {
          ...like,
          key: "wall_thickness",
          units: ["mm"],
          base_unit: "mm",
          unit_factors: { mm: 1 },
        },
      ],
    },
  }
})
const load = vi.hoisted(() => ({ holds: true }))
vi.mock("@/data/load-network", async (original) => ({
  ...(await original<typeof import("@/data/load-network")>()),
  loadNetwork: () => {
    const network = testNetwork()
    return Promise.resolve({
      ...network,
      sections: network.sections.map((s, i) => ({
        ...s,
        values: [
          ...s.values,
          {
            ...s.values[0],
            attribute: "Wall thickness",
            value: load.holds && i === 0 ? "9 mm" : null,
            num: load.holds && i === 0 ? 9 : undefined,
            proposals: 0,
          },
        ],
      })),
    })
  },
}))
vi.mock("./map/map-area", () => ({ MapArea: () => null }))

beforeEach(() => {
  localStorage.clear()
  window.history.replaceState(null, "", "/")
  useStudio.setState(useStudio.getInitialState(), true)
  useCamera.setState(useCamera.getInitialState(), true)
})

async function openTable() {
  const user = userEvent.setup()
  await act(async () => {
    render(<StudioScreen />)
  })
  await user.click(screen.getByRole("button", { name: "Table" }))
  return { user, table: within(screen.getByRole("region", { name: "Table" })) }
}

it("brings a new attribute into the table, the filter and Group by itself", async () => {
  load.holds = true
  const { user, table } = await openTable()
  expect(
    table.getByRole("columnheader", { name: /Wall thickness/ })
  ).toBeVisible()

  await user.click(table.getByRole("button", { name: /^Filter/ }))
  await user.click(await screen.findByRole("button", { name: "Add filter" }))
  const facts = within(await screen.findByRole("list", { name: "Facts" }))
  await user.click(facts.getByRole("button", { name: /Wall thickness/ }))
  const row = within(
    screen.getByRole("group", { name: "Wall thickness filter" })
  )
  await user.type(
    row.getByRole("spinbutton", { name: "Wall thickness from" }),
    "8"
  )
  await user.type(
    row.getByRole("spinbutton", { name: "Wall thickness to" }),
    "10"
  )
  expect(screen.getByText("1 of 5 sections")).toBeVisible()
  act(() => useStudio.getState().setGroup("wall_thickness"))
  expect(
    table.getByRole("button", { name: "Group: Wall thickness" })
  ).toBeVisible()
})

it("leaves it out of the table and the filter while no section has a value", async () => {
  load.holds = false
  const { user, table } = await openTable()
  expect(
    table.queryByRole("columnheader", { name: /Wall thickness/ })
  ).toBeNull()
  await user.click(table.getByRole("button", { name: /^Filter/ }))
  await user.click(await screen.findByRole("button", { name: "Add filter" }))
  const facts = within(await screen.findByRole("list", { name: "Facts" }))
  expect(facts.queryByRole("button", { name: /Wall thickness/ })).toBeNull()
})
