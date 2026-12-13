import { readFileSync } from "node:fs"
import { join } from "node:path"

import { act, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { testNetwork } from "@/test/network"

import { StudioScreen } from "../studio-screen"
import { useCamera, useStudio } from "../studio-store"
import { PALETTE, useMapStyle } from "./pipeline-style"

/*
 * A pipeline's colour, label and whether it is drawn, set from its "On the
 * map" rows in Details (plan U18). The map itself draws on WebGL, which jsdom
 * has not: what the map key and the left list show stands for it.
 */

vi.mock("@/data/load-network", async (original) => ({
  ...(await original<typeof import("@/data/load-network")>()),
  loadNetwork: () => Promise.resolve(testNetwork()),
}))
vi.mock("./map-area", () => ({ MapArea: () => null }))

async function openNorthLine() {
  const user = userEvent.setup()
  await act(async () => {
    render(<StudioScreen />)
  })
  const list = within(screen.getByRole("navigation", { name: "Network" }))
  await user.click(list.getByRole("button", { name: "North line, 2 sections" }))
  // Details shows a pipeline's own rows while its sections are selected.
  act(() => useStudio.getState().select(["s-1", "s-2"]))
  const rows = await screen.findByRole("region", { name: "On the map" })
  return { user, list, rows: within(rows) }
}

const rowLine = (row: HTMLElement) =>
  row.querySelector<HTMLElement>("[aria-hidden] > span")

beforeEach(() => {
  localStorage.clear()
  window.history.replaceState(null, "", "/")
  useStudio.setState(useStudio.getInitialState(), true)
  useCamera.setState(useCamera.getInitialState(), true)
  useMapStyle.getState().reread()
})

describe("a pipeline on the map, from Details", () => {
  it("colours its row's line in the left list", async () => {
    const { user, list, rows } = await openNorthLine()
    const row = list.getByRole("button", { name: "North line, 2 sections" })
    expect(rowLine(row)?.style.backgroundColor).toBe("")
    await user.click(rows.getByRole("radio", { name: "Rose" }))
    expect(rows.getByRole("radio", { name: "Rose" })).toHaveAttribute(
      "aria-checked",
      "true"
    )
    expect(rowLine(row)?.style.backgroundColor).toBe("rgb(190, 24, 93)")
    await user.click(rows.getByRole("radio", { name: "None" }))
    expect(rowLine(row)?.style.backgroundColor).toBe("")
  })

  it("keeps the colour after a reload, for this network only", async () => {
    const { user, rows } = await openNorthLine()
    await user.click(rows.getByRole("radio", { name: "Moss" }))
    await user.click(rows.getByRole("switch", { name: /Label/ }))
    // A reload reads the browser again.
    act(() => useMapStyle.getState().reread())
    const held = useMapStyle.getState().held
    expect(held[useStudio.getState().networkKey]?.["p-1"]).toEqual({
      color: "#4d7c0f",
      label: true,
    })
    expect(
      Object.entries(held).filter(
        ([network]) => network !== useStudio.getState().networkKey
      )
    ).toEqual([])
  })

  it("hides its lines as the left list's Hide on map does: one state", async () => {
    const { user, list, rows } = await openNorthLine()
    await user.click(rows.getByRole("switch", { name: /Lines/ }))
    expect(useStudio.getState().hiddenPipelines.has("p-1")).toBe(true)
    expect(
      list.getByRole("button", { name: "Show on map", hidden: true })
    ).toBeInTheDocument()
    act(() => useStudio.getState().toggleHidden("p-1"))
    expect(rows.getByRole("switch", { name: /Lines/ })).toBeChecked()
  })
})

describe("the palette", () => {
  it("holds no state colour and not the selection blue", () => {
    const tokens = readFileSync(
      join(__dirname, "../../../styles/tokens.css"),
      "utf8"
    )
    const taken = [
      ...tokens.matchAll(
        /--(state-[a-z-]+|map-selected|primary):\s*(#[0-9a-f]{6})/g
      ),
    ].map((m) => m[2].toLowerCase())
    expect(taken.length).toBeGreaterThan(5)
    for (const { color } of PALETTE) expect(taken).not.toContain(color)
  })

  it("keeps two networks apart and forgets a pipeline set back to plain", () => {
    const { set } = useMapStyle.getState()
    act(() => {
      set("gas", "p-1", { color: "#0d9488" })
      set("power", "p-1", { color: "#92400e" })
    })
    expect(useMapStyle.getState().held.gas["p-1"].color).toBe("#0d9488")
    expect(useMapStyle.getState().held.power["p-1"].color).toBe("#92400e")
    act(() => set("gas", "p-1", { color: undefined }))
    expect(useMapStyle.getState().held.gas["p-1"]).toBeUndefined()
  })
})
