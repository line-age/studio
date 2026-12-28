import { act, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { Network } from "@/data/schema"
import { testNetwork } from "@/test/network"

import { StudioScreen } from "../studio-screen"
import { useCamera, useStudio } from "../studio-store"

const drawn = vi.hoisted(() => ({ cells: 0 }))

function longNetwork(): Network {
  const network = testNetwork()
  const sections = Array.from({ length: 200 }, (_, i) => {
    const s = network.sections[i % network.sections.length]
    return i < network.sections.length
      ? s
      : { ...s, id: `${s.id}-${i}`, code: `${s.code}-${i}` }
  })
  return { ...network, sections }
}

vi.mock("@/data/load-network", async (original) => ({
  ...(await original<typeof import("@/data/load-network")>()),
  loadNetwork: () => Promise.resolve(longNetwork()),
}))
vi.mock("../map/map-area", () => ({ MapArea: () => null }))
vi.mock("./cell", async (original) => {
  const cell = await original<typeof import("./cell")>()
  return {
    ...cell,
    Cell: (props: Parameters<typeof cell.Cell>[0]) => {
      drawn.cells++
      return <cell.Cell {...props} />
    },
  }
})

async function openTable() {
  const user = userEvent.setup()
  await act(async () => {
    render(<StudioScreen />)
  })
  await user.click(screen.getByRole("button", { name: "Table" }))
  const table = within(screen.getByRole("region", { name: "Table" }))
  const names = table.getAllByRole("button", { name: /^Go to / })
  const cellsInRow = within(table.getAllByRole("row")[1]).getAllByRole(
    "cell"
  ).length
  return { user, names, cellsInRow }
}

const cellsDrawnBy = async (act: () => Promise<void>) => {
  drawn.cells = 0
  await act()
  return drawn.cells
}

beforeEach(() => {
  localStorage.clear()
  window.history.replaceState(null, "", "/")
  useStudio.setState(useStudio.getInitialState(), true)
  useCamera.setState(useCamera.getInitialState(), true)
})

describe("what the table draws again", { timeout: 30_000 }, () => {
  it("draws no row again when a side panel opens or closes", async () => {
    const { user } = await openTable()
    for (const name of ["List", "List", "Details", "Details"]) {
      const cells = await cellsDrawnBy(() =>
        user.click(screen.getByRole("button", { name }))
      )
      expect(cells, name).toBe(0)
    }
  })

  it("draws only the row left and the row opened when a section is opened", async () => {
    const { user, names, cellsInRow } = await openTable()
    expect(await cellsDrawnBy(() => user.click(names[2]))).toBeLessThanOrEqual(
      2 * cellsInRow
    )
    expect(await cellsDrawnBy(() => user.click(names[4]))).toBeLessThanOrEqual(
      4 * cellsInRow
    )
  })
})
