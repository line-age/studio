import { act, render, screen, waitFor, within } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { Network } from "@/data/schema"
import type { Session } from "@/data/session"
import { SessionGate } from "@/screens/sign-in/session-gate"
import { testNetwork } from "@/test/network"
import { openAgent } from "@/test/open-agent"

import { StudioLoading, StudioScreen } from "./studio-screen"
import { useCamera, useStudio } from "./studio-store"

/*
 * Opening Studio: the frame paints before the network is read, each region
 * with skeletons where its content will be, and the content takes their
 * place once the read is in. Invented data.
 */

/** The first read, answered when a test says so. */
const read = vi.hoisted(() => {
  const state: {
    source: "fixture" | "store"
    answer: (network: Network) => void
    fail: (error: Error) => void
    calls: number
  } = {
    source: "fixture",
    answer: () => undefined,
    fail: () => undefined,
    calls: 0,
  }
  return state
})

vi.mock("@/data/load-network", async (original) => ({
  ...(await original<typeof import("@/data/load-network")>()),
  dataSource: () => read.source,
  storeNetworks: () => Promise.resolve(["gas"]),
  loadNetwork: () => {
    read.calls++
    return new Promise<Network>((resolve, reject) => {
      read.answer = resolve
      read.fail = reject
    })
  },
}))
vi.mock("./map/map-area", () => ({ MapArea: () => null }))
vi.mock("@/data/agent/use-agent", () => ({
  useSharedThread: () => "ready",
  useAgent: () => ({
    turns: [],
    liveSteps: [],
    ask: () => Promise.resolve(),
    stop: () => Promise.resolve(),
    clear: () => Promise.resolve(),
    working: false,
    reading: false,
    error: null,
  }),
}))

beforeEach(() => {
  read.source = "fixture"
  read.calls = 0
  Element.prototype.scrollTo = () => undefined
  localStorage.clear()
  window.history.replaceState(null, "", "/")
  useStudio.setState(useStudio.getInitialState(), true)
  useCamera.setState(useCamera.getInitialState(), true)
})

const agentPanel = () => screen.getByRole("complementary", { name: "Agent" })
const listPanel = () => screen.getByRole("complementary", { name: "List" })

/** Opens Studio; the first read stays unanswered until `answer`. */
async function open() {
  await act(async () => {
    render(<StudioScreen />)
  })
}

async function answer(network: Network = testNetwork()) {
  await act(async () => {
    read.answer(network)
  })
}

describe("while the network is read", () => {
  it("paints the frame: the top bar, the Agent, the list and the map's bar", async () => {
    await open()
    expect(screen.getByRole("button", { name: /^Agent/ })).toBeVisible()
    expect(
      screen.getByRole("button", { name: "Network: Natural gas" })
    ).toBeDisabled()
    expect(
      within(listPanel()).getByRole("heading", { name: "Network" })
    ).toBeVisible()
    expect(screen.getByRole("navigation", { name: "Trail" })).toHaveTextContent(
      "Natural gas"
    )
    expect(screen.getByRole("main", { name: "Map" })).toBeInTheDocument()
  })

  it("shows skeletons in the list and the Agent, and says it is loading", async () => {
    await open()
    await openAgent()
    expect(within(listPanel()).getByRole("status")).toHaveTextContent(
      "Loading the network"
    )
    expect(
      listPanel().querySelectorAll("[data-slot=skeleton-row]")
    ).toHaveLength(8)
    expect(
      within(listPanel()).queryByRole("button", { name: /All sections/ })
    ).toBeNull()
    expect(within(agentPanel()).getByRole("status")).toHaveTextContent(
      "Reading the conversation"
    )
  })

  it("draws the message box where it will be, and off", async () => {
    await open()
    await openAgent()
    const agent = within(agentPanel())
    expect(
      agent.getByRole("textbox", { name: "Message to the Agent" })
    ).toBeDisabled()
    expect(agent.getByRole("button", { name: "Send" })).toBeDisabled()
  })

  it("keeps the table open from the link, with skeleton rows", async () => {
    window.history.replaceState(null, "", "/?t=1")
    await open()
    const table = screen.getByRole("region", { name: "Table" })
    expect(
      table.querySelectorAll("[data-slot=skeleton-row]").length
    ).toBeGreaterThan(0)
  })

  it("pulses the trail's next step when the link opens on a section", async () => {
    window.history.replaceState(null, "", "/?sel=s-1")
    await open()
    const trail = screen.getByRole("navigation", { name: "Trail" })
    expect(trail.querySelector("[data-slot=skeleton]")).not.toBeNull()
  })

  it("pulses no trail step when the link names nothing", async () => {
    await open()
    const trail = screen.getByRole("navigation", { name: "Trail" })
    expect(trail.querySelector("[data-slot=skeleton]")).toBeNull()
  })
})

describe("once the network is in", () => {
  it("puts the rows, the thread and a working box in the skeletons' place", async () => {
    await open()
    await openAgent()
    await answer()
    expect(
      await within(listPanel()).findByRole("button", { name: /All sections/ })
    ).toBeVisible()
    expect(within(listPanel()).queryByRole("status")).toBeNull()
    expect(document.querySelectorAll("[data-slot=skeleton-row]")).toHaveLength(
      0
    )
    expect(
      within(agentPanel()).getByRole("textbox", {
        name: "Message to the Agent",
      })
    ).toBeEnabled()
    expect(
      within(agentPanel()).queryByText("Reading the conversation")
    ).toBeNull()
  })

  it("puts the section in the trail the link opened on", async () => {
    window.history.replaceState(null, "", "/?sel=s-1")
    await open()
    await answer()
    await screen.findByRole("button", { name: /All sections/ })
    const trail = screen.getByRole("navigation", { name: "Trail" })
    expect(trail.querySelector("[data-slot=skeleton]")).toBeNull()
    expect(trail).toHaveTextContent(/Natural gas.+/)
  })
})

describe("when the network cannot be read", () => {
  it("says so in place, with a way to load again", async () => {
    await open()
    await act(async () => {
      read.fail(new Error("The file is not there."))
    })
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "The network could not be loaded"
    )
    expect(screen.getByRole("button", { name: "Load again" })).toBeVisible()
    expect(document.querySelectorAll("[data-slot=skeleton-row]")).toHaveLength(
      0
    )
  })
})

describe("on store's data, before the session is known", () => {
  it("paints the frame and starts reading beside the session check, once", async () => {
    read.source = "store"
    let signIn: (session: Session) => void = () => undefined
    await act(async () => {
      render(
        <SessionGate
          pending={<StudioLoading />}
          load={() =>
            new Promise<Session>((resolve) => {
              signIn = resolve
            })
          }
        >
          <StudioScreen />
        </SessionGate>
      )
    })
    expect(within(listPanel()).getByRole("status")).toHaveTextContent(
      "Loading the network"
    )
    // The top bar as the screen will have it: nothing moves when it opens.
    expect(screen.getByRole("button", { name: /^Agent/ })).toBeVisible()
    expect(
      screen.getByRole("button", { name: "Network: Natural gas" })
    ).toBeDisabled()
    expect(read.calls).toBe(1)
    await act(async () => {
      signIn({ kind: "local" })
    })
    // The screen takes the read already on its way; it reads nothing again.
    expect(read.calls).toBe(1)
    await answer()
    await waitFor(
      () =>
        expect(
          within(listPanel()).getByRole("button", { name: /All sections/ })
        ).toBeVisible(),
      { timeout: 10_000 }
    )
    expect(read.calls).toBe(1)
  })
})
