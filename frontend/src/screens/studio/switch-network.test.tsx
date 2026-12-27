import { sizeRow } from "@/test/size-row"
import { readFileSync } from "node:fs"
import { resolve } from "node:path"

import { act, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { Toaster } from "@/components/ui/sonner"
import { parseNetwork } from "@/data/schema"
import { testNetwork } from "@/test/network"

import { StudioScreen } from "./studio-screen"
import { useCamera, useStudio } from "./studio-store"

/*
 * Switching network, through the screen: the test network as natural gas and
 * the sample's electricity file as electricity, as the sample offers them.
 */
const electricity = () =>
  parseNetwork(
    JSON.parse(
      readFileSync(
        resolve(__dirname, "../../../public/fixtures/sample-electric.json"),
        "utf8"
      )
    )
  )

const loaded = vi.hoisted(() => ({
  keys: [] as string[],
  /** A fixture of the person's own: whatever is asked for, this is read. */
  own: false,
}))
vi.mock("@/data/load-network", async (original) => ({
  ...(await original<typeof import("@/data/load-network")>()),
  loadNetwork: (key: string) => {
    loaded.keys.push(key)
    return Promise.resolve(
      key === "electric" || loaded.own ? electricity() : testNetwork()
    )
  },
}))
// The map is not drawn; the bar over it, which offers the changes, is.
vi.mock("./map/map-area", async () => {
  const { AgentBar } = await import("./map/selection-bar")
  return { MapArea: () => <AgentBar /> }
})

beforeEach(() => {
  loaded.keys = []
  loaded.own = false
  vi.unstubAllEnvs()
  localStorage.clear()
  window.history.replaceState(null, "", "/")
  useStudio.setState(useStudio.getInitialState(), true)
  useCamera.setState(useCamera.getInitialState(), true)
})

async function open(address = "/") {
  window.history.replaceState(null, "", address)
  await act(async () => {
    render(<StudioScreen />)
  })
  return userEvent.setup()
}

const store = () => useStudio.getState()

const select = () => screen.getByRole("button", { name: /^Network: / })

async function pick(user: ReturnType<typeof userEvent.setup>, name: string) {
  await user.click(select())
  await user.click(await screen.findByRole("menuitemradio", { name }))
  // The other network is read and shown.
  await screen.findByRole("button", { name: `Network: ${name}` })
  await screen.findByRole("navigation", { name: "Network" })
}

const list = () => within(screen.getByRole("navigation", { name: "Network" }))

/** North line selected whole, as on the map or in the table. */
const selectNorthLine = () =>
  act(() => useStudio.getState().selectPipeline("p-1", ["s-1", "s-2"]))

const details = () => within(screen.getByRole("tabpanel", { name: "Details" }))

/** North line clicked in the left list, its Owner set in place in Details. */
async function setNorthLineOwner(
  user: ReturnType<typeof userEvent.setup>,
  owner: string
) {
  await user.click(
    list().getByRole("button", { name: "North line, 2 sections" })
  )
  await user.click(details().getByRole("button", { name: /^Owner:/ }))
  const field = details().getByRole("combobox", { name: "Owner" })
  await user.clear(field)
  await user.type(field, `${owner}{Enter}`)
  // Owner reads every owner of the pipeline together.
  await details().findByRole("button", {
    name: new RegExp(`^Owner: .*${owner.replace(".", "\\.")}`),
  })
}

describe("the network in the top bar", () => {
  it("names the network on screen and lists those that have sections, the one in force ticked", async () => {
    const user = await open()
    expect(select()).toHaveTextContent("Natural gas")
    await user.click(select())
    const menu = await screen.findByRole("menu")
    expect(
      within(menu)
        .getAllByRole("menuitemradio")
        .map((item) => [item.textContent, item.getAttribute("aria-checked")])
    ).toEqual([
      ["Natural gas", "true"],
      ["Electricity", "false"],
    ])
  })

  it("shows the other network in its own words: lines and Voltage, no pipeline, no Diameter", async () => {
    const user = await open()
    expect(
      list().getByRole("button", { name: /^Pipelines\s*\d+$/ })
    ).toBeVisible()
    await pick(user, "Electricity")

    expect(list().getByRole("button", { name: /^Lines\s*\d+$/ })).toBeVisible()
    expect(
      list().getByRole("button", { name: /^All sections\s*22$/ })
    ).toBeVisible()
    expect(
      list().getByRole("button", { name: "Northgate, 6 sections" })
    ).toBeVisible()
    expect(list().queryByRole("button", { name: /North line/ })).toBeNull()

    const section = electricity().sections.find(
      (s) => s.name === "Northgate to Ferris"
    )!
    act(() => useStudio.getState().selectSection(section.id))
    expect(await details().findByText("Voltage")).toBeVisible()
    expect(screen.getAllByText("132 kV").length).toBeGreaterThan(0)
    expect(document.body).not.toHaveTextContent(/pipeline|diameter/i)
    expect(window.location.search).toContain("net=electric")
  })

  it("takes nothing of the view along: no selection, no filter, no search, All", async () => {
    const user = await open()
    selectNorthLine()
    act(() => {
      useStudio.getState().choose({ kind: "pipeline", id: "p-1" })
      useStudio.getState().setRows([sizeRow("6 in")])
      useStudio.getState().setQuery("north")
    })
    expect(window.location.search).toContain("r=diameter")

    await pick(user, "Electricity")
    const s = useStudio.getState()
    expect([s.selection.size, s.rows, s.query, s.chosen]).toEqual([
      0,
      [],
      "",
      { kind: "all" },
    ])
    expect(
      list().getByRole("button", { name: /^All sections/ })
    ).toHaveAttribute("aria-current", "true")
    expect(window.location.search).toBe("?net=electric")
  })

  it("keeps an edit made on the sample for when the person comes back", async () => {
    const user = await open()
    await setNorthLineOwner(user, "Birch Gas Co.")

    await pick(user, "Electricity")
    expect(screen.queryByText("Birch Gas Co.")).toBeNull()
    await pick(user, "Natural gas")
    expect(window.location.search).toBe("")
    await user.click(
      list().getByRole("button", { name: "North line, 2 sections" })
    )
    expect(
      details().getByRole("button", { name: /^Owner: .*Birch Gas Co\./ })
    ).toBeVisible()
    // Natural gas was read once: coming back shows what was kept.
    expect(loaded.keys).toEqual(["gas", "electric"])
  })

  it("opens the network a link names", async () => {
    await open("/?net=electric")
    expect(select()).toHaveTextContent("Electricity")
    expect(
      list().getByRole("button", { name: "Northgate, 6 sections" })
    ).toBeVisible()
  })

  it("opens natural gas for a network that has no sections, and drops it from the address", async () => {
    const user = await open("/?net=water")
    expect(select()).toHaveTextContent("Natural gas")
    expect(loaded.keys).toEqual(["gas"])
    await user.click(
      list().getByRole("button", { name: "North line, 2 sections" })
    )
    expect(window.location.search).not.toContain("net=")
  })

  it("cannot be used while a change waits in the Agent", async () => {
    const user = await open()
    // A change the Agent offers waits in it as a row (as its edit offer
    // opens one; the map's bar offers no changes any more).
    act(() =>
      useStudio.getState().edit({ kind: "edit-pipeline", pipelineId: "p-1" })
    )
    const row = within(
      screen.getByRole("article", { name: /^Edit North line/ })
    )
    expect(select()).toBeDisabled()
    // Declined, the network can be switched again.
    await user.click(row.getByRole("button", { name: "Decline" }))
    expect(select()).toBeEnabled()
  })

  it("stays on its network while a geometry edit is open, and reads nothing", async () => {
    const user = await open()
    act(() => {
      store().openGeometryEdit("s-1")
      useCamera.setState({ zoom: 7, center: [1, 10] })
    })
    await user.click(select())
    await user.click(
      await screen.findByRole("menuitemradio", { name: "Electricity" })
    )
    expect(select()).toHaveTextContent("Natural gas")
    expect(loaded.keys).toEqual(["gas"])
    expect(useCamera.getState()).toMatchObject({ zoom: 7, center: [1, 10] })
    expect(store().geometryEditOf).toBe("s-1")
    expect(store().geometryEditRefused).toBe(1)

    act(() => store().closeGeometryEdit())
    await pick(user, "Electricity")
    expect(loaded.keys).toEqual(["gas", "electric"])
  })

  it("takes what was said about the network left with it: its toast and its Undo", async () => {
    await act(async () => {
      render(
        <>
          <StudioScreen />
          <Toaster />
        </>
      )
    })
    const user = userEvent.setup()
    await setNorthLineOwner(user, "Birch Gas Co.")
    expect(await screen.findByRole("button", { name: "Undo" })).toBeVisible()

    await pick(user, "Electricity")
    await waitFor(() =>
      expect(screen.queryByRole("button", { name: "Undo" })).toBeNull()
    )
    expect(document.body).not.toHaveTextContent(/pipeline/i)
  })

  it("names a fixture of one's own by the network it says it is", async () => {
    vi.stubEnv("VITE_FIXTURE_URL", "/fixtures/local/network.json")
    loaded.own = true
    const user = await open()
    expect(select()).toHaveTextContent("Electricity")
    // One network: nothing else is offered.
    await user.click(select())
    expect(
      (await screen.findAllByRole("menuitemradio")).map((i) => i.textContent)
    ).toEqual(["Electricity"])
  })
})
