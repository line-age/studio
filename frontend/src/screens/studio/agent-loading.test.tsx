import { act, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, expect, it, vi } from "vitest"

import { parseNetwork } from "@/data/schema"
import { evidenceNetwork } from "@/test/network"
import { openAgent } from "@/test/open-agent"

import { StudioScreen } from "./studio-screen"
import { useCamera, useStudio } from "./studio-store"

/*
 * The Agent's code loads after the screen, and then its thread is made ready:
 * the message box is drawn anew each time, and keeps what was typed.
 */

const gate = vi.hoisted(() => {
  let letGo = () => undefined as void
  const loaded = new Promise<void>((resolve) => (letGo = resolve))
  return { loaded, letGo: () => letGo() }
})

vi.mock("@/data/load-network", async (original) => ({
  ...(await original<typeof import("@/data/load-network")>()),
  dataSource: () => "store",
  loadNetwork: () => Promise.resolve(parseNetwork(evidenceNetwork())),
}))
vi.mock("./map/map-area", () => ({ MapArea: () => null }))
vi.mock("./panels/agent-conversation", async (original) => {
  await gate.loaded
  return original()
})
vi.mock("@/data/agent/use-agent", async (original) => ({
  ...(await original<typeof import("@/data/agent/use-agent")>()),
  useSharedThread: () => "ready",
  useAgent: () => ({
    turns: [],
    liveSteps: [],
    carried: 0,
    ask: vi.fn(),
    stop: vi.fn(),
    clear: vi.fn(),
    working: false,
    reading: false,
    error: null,
  }),
}))

beforeEach(() => {
  Element.prototype.scrollTo = () => undefined
  window.history.replaceState(null, "", "/")
  useStudio.setState(useStudio.getInitialState(), true)
  useCamera.setState(useCamera.getInitialState(), true)
})

it("keeps what was typed while the Agent was still loading", async () => {
  await act(async () => {
    render(<StudioScreen />)
  })
  await openAgent()
  await userEvent.type(
    await screen.findByRole("textbox", { name: "Message to the Agent" }),
    "Who owned it?"
  )
  await act(async () => gate.letGo())
  await screen.findByText(/Ask about what is on screen/, {}, { timeout: 20000 })
  expect(
    screen.getByRole("textbox", { name: "Message to the Agent" })
  ).toHaveValue("Who owned it?")
}, 40000)
