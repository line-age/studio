import { act, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { parseNetwork } from "@/data/schema"
import { testNetwork } from "@/test/network"
import { openAgent } from "@/test/open-agent"

import { StudioScreen } from "./studio-screen"
import { useCamera, useStudio } from "./studio-store"

/*
 * Where the map is, as a chip on the question (plan 2026-12-14-003, C12;
 * Figma `122:291`, "In the composer"): it goes with the next question unless
 * taken off, and comes back for the one after. No Mapbox token here, so no
 * place is named: "This part of the map".
 */

const service = vi.hoisted(() => ({
  working: false,
  listeners: new Set<() => void>(),
  subscribe(listener: () => void) {
    service.listeners.add(listener)
    return () => service.listeners.delete(listener)
  },
  setWorking(working: boolean) {
    service.working = working
    service.listeners.forEach((listener) => listener())
  },
  ask: vi.fn<(question: unknown) => Promise<void>>(() => Promise.resolve()),
}))

vi.mock("@/data/load-network", async (original) => ({
  ...(await original<typeof import("@/data/load-network")>()),
  dataSource: () => "store",
  loadNetwork: () => Promise.resolve(parseNetwork(testNetwork())),
}))
vi.mock("./map/map-area", () => ({ MapArea: () => null }))
vi.mock("@/data/agent/use-agent", async () => {
  const { useSyncExternalStore } = await import("react")
  return {
    useSharedThread: () => "ready",
    useAgent: () => ({
      turns: [],
      liveSteps: [],
      carried: 0,
      ask: service.ask,
      stop: () => Promise.resolve(),
      clear: () => Promise.resolve(),
      working: useSyncExternalStore(service.subscribe, () => service.working),
      error: null,
    }),
  }
})

const VIEW: [number, number, number, number] = [-97, 35, -96, 36]
const CHIP = "Do not send the map view, this part of the map"

async function open() {
  await act(async () => {
    render(<StudioScreen />)
  })
  await openAgent()
  await waitFor(
    () => expect(screen.queryByText("Reading the conversation")).toBeNull(),
    { timeout: 10_000 }
  )
  act(() => useStudio.getState().setView(VIEW))
  const agent = within(screen.getByRole("complementary", { name: "Agent" }))
  return { user: userEvent.setup(), agent, box: agent.getByRole("textbox") }
}

/** The map view the last question carried, if any. */
const lastMapView = () =>
  (service.ask.mock.calls.at(-1)?.[0] as { view?: { map_view?: unknown } })
    ?.view?.map_view

beforeEach(() => {
  // jsdom scrolls nothing; the thread asks to.
  Element.prototype.scrollTo = () => undefined
  service.ask.mockClear()
  service.working = false
  localStorage.clear()
  window.history.replaceState(null, "", "/")
  useStudio.setState(useStudio.getInitialState(), true)
  useCamera.setState(useCamera.getInitialState(), true)
})

describe("the map view on a question", { timeout: 30_000 }, () => {
  it("shows where the map is as a chip, and sends it with the question", async () => {
    const { user, agent, box } = await open()
    expect(agent.getByText("This part of the map")).toBeVisible()
    await user.type(box, "which of these here have no owner?{Enter}")
    await waitFor(() => expect(service.ask).toHaveBeenCalled())
    expect(lastMapView()).toEqual({
      place: null,
      across_km: 91,
      bounds: VIEW,
    })
  })

  it("sends nothing of the map once its chip is taken off, and brings it back for the next question", async () => {
    const { user, agent, box } = await open()
    await user.click(agent.getByRole("button", { name: CHIP }))
    expect(agent.queryByText("This part of the map")).toBeNull()
    await user.type(box, "what is the longest pipeline?{Enter}")
    await waitFor(() => expect(service.ask).toHaveBeenCalled())
    expect(lastMapView()).toBeUndefined()
    expect(await agent.findByText("This part of the map")).toBeVisible()
  })

  it("gives way to an attached section, which is what goes with the question", async () => {
    const { user, agent, box } = await open()
    expect(
      agent.queryByRole("region", { name: "Context for this chat" })
    ).toBeNull()
    act(() => useStudio.getState().select(["s-1"]))
    const card = within(
      await agent.findByRole("region", { name: "Context for this chat" })
    )
    expect(card.getByText("Section")).toBeVisible()
    expect(card.getByText("Alder to Birch")).toBeVisible()
    expect(card.getByText("Sent with your next question")).toBeVisible()
    expect(agent.queryByText("This part of the map")).toBeNull()

    await user.type(box, "what is near here?{Enter}")
    await waitFor(() => expect(service.ask).toHaveBeenCalled())
    expect(lastMapView()).toBeUndefined()
  })

  it("comes back once what was attached is cleared", async () => {
    const { user, agent, box } = await open()
    act(() => useStudio.getState().select(["s-1"]))
    const card = within(
      await agent.findByRole("region", { name: "Context for this chat" })
    )
    await user.click(card.getByRole("button", { name: "Clear" }))
    expect(
      agent.queryByRole("region", { name: "Context for this chat" })
    ).toBeNull()
    expect(agent.getByText("This part of the map")).toBeVisible()

    await user.type(box, "what is the longest pipeline?{Enter}")
    await waitFor(() => expect(service.ask).toHaveBeenCalled())
    const question = service.ask.mock.calls.at(-1)?.[0] as {
      about: unknown[]
    }
    expect(question.about).toEqual([])
    expect(lastMapView()).toMatchObject({ bounds: VIEW })
  })

  it("is taken off in the card while sections are being picked", async () => {
    const { user, agent } = await open()
    act(() => useStudio.getState().setAgentPicking(true))
    const card = within(
      await agent.findByRole("region", { name: "Context for this chat" })
    )
    expect(card.getByText("This part of the map")).toBeVisible()
    await user.click(card.getByRole("button", { name: "Take off Map view" }))
    expect(agent.queryByText("This part of the map")).toBeNull()
  })

  it("starts picking on the map from the card", async () => {
    const { user, agent } = await open()
    act(() => useStudio.getState().select(["s-1"]))
    const card = within(
      await agent.findByRole("region", { name: "Context for this chat" })
    )
    await user.click(card.getByRole("button", { name: "Pick on the map" }))
    expect(useStudio.getState().agentPicking).toBe(true)
    expect(card.queryByRole("button", { name: "Pick on the map" })).toBeNull()
  })

  it("sends a message that waited with the map as it was when Send was pressed", async () => {
    act(() => service.setWorking(true))
    const { user, box } = await open()
    await user.type(box, "which of these here have no owner?{Enter}")
    expect(service.ask).not.toHaveBeenCalled()
    // The person pans while the message waits.
    act(() => useStudio.getState().setView([-100, 40, -99, 41]))
    act(() => service.setWorking(false))
    await waitFor(() => expect(service.ask).toHaveBeenCalled())
    expect(lastMapView()).toMatchObject({ bounds: VIEW })
  })
})
