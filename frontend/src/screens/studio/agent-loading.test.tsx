import { act, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { useEffect, useState } from "react"
import { beforeEach, expect, it, vi } from "vitest"

import { parseNetwork } from "@/data/schema"
import type { Session } from "@/data/session"
import { SessionContext } from "@/data/session-context"
import { evidenceNetwork } from "@/test/network"
import { openAgent } from "@/test/open-agent"

import { StudioScreen } from "./studio-screen"
import { useCamera, useStudio } from "./studio-store"

/*
 * The Agent's code loads after the screen, and then its thread is made ready:
 * the message box is drawn anew each time, and keeps what was typed.
 */

const { code, thread } = vi.hoisted(() => {
  const gate = () => {
    let open = () => undefined as void
    const passed = new Promise<void>((resolve) => (open = resolve))
    return { passed, open: () => open() }
  }
  return { code: gate(), thread: gate() }
})

vi.mock("@/data/load-network", async (original) => ({
  ...(await original<typeof import("@/data/load-network")>()),
  dataSource: () => "store",
  loadNetwork: () => Promise.resolve(parseNetwork(evidenceNetwork())),
}))
vi.mock("./map/map-area", () => ({ MapArea: () => null }))
vi.mock("./panels/agent-conversation", async (original) => {
  await code.passed
  return original()
})
vi.mock("@/data/agent/use-agent", async (original) => ({
  ...(await original<typeof import("@/data/agent/use-agent")>()),
  useSharedThread: () => {
    const [state, setState] = useState("starting")
    useEffect(() => void thread.passed.then(() => setState("ready")), [])
    return state
  },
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

async function typeWhileLoading(session: Session) {
  await act(async () => {
    render(
      <SessionContext value={session}>
        <StudioScreen />
      </SessionContext>
    )
  })
  await openAgent()
  await userEvent.type(box(), "Who owned it?")
  await act(async () => code.open())
}

const box = () => screen.getByRole("textbox", { name: "Message to the Agent" })
const slow = { timeout: 20000 }

// The first to run waits for the code; the gate stays open after it.
it("keeps what was typed when a signed-in person's chats are read next", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(() => new Promise(() => undefined))
  )
  await typeWhileLoading({
    kind: "signed-in",
    name: "Ana Rivera",
    login: "rivera-test",
  })
  await screen.findByText("Opening the conversation", {}, slow)
  expect(box()).toHaveValue("Who owned it?")
}, 40000)

it("keeps what was typed until the one chat of someone not signed in is ready", async () => {
  await typeWhileLoading({ kind: "local" })
  await screen.findByText("Opening the conversation", {}, slow)
  await act(async () => thread.open())
  await screen.findByText(/Ask about what is on screen/, {}, slow)
  expect(box()).toHaveValue("Who owned it?")
}, 40000)
