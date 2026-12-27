import { act, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { parseNetwork } from "@/data/schema"
import { evidenceNetwork } from "@/test/network"
import { openAgent } from "@/test/open-agent"
import { exchange, recorded, resetRecorded } from "@/test/recorded-thread"

import "./panels/agent-conversation"
import { StudioScreen } from "./studio-screen"
import { useCamera, useStudio } from "./studio-store"

vi.mock(
  "@langchain/react",
  async () => (await import("@/test/recorded-thread")).fakeReact
)
vi.mock(
  "@langchain/langgraph-sdk",
  async () => (await import("@/test/recorded-thread")).fakeSdk
)
vi.mock("@/data/load-network", async (original) => ({
  ...(await original<typeof import("@/data/load-network")>()),
  dataSource: () => "store",
  loadNetwork: () => Promise.resolve(parseNetwork(evidenceNetwork())),
}))
vi.mock("./map/map-area", () => ({ MapArea: () => null }))

const thing = (text: string, ref: number) => ({
  text,
  kind: "thing",
  ref,
  sources: [],
})
const words = (text: string) => ({ text, kind: "words", sources: [] })

async function openChat() {
  recorded.messages = exchange(
    1,
    { words: "Which is it part of?" },
    {
      version: 5,
      checked: true,
      statements: [
        {
          kind: "answer",
          text: "Alder to Birch is part of North line.",
          refs: [
            { type: "feature", id: "s-1", label: "Alder to Birch" },
            { type: "feature", id: "p-1", label: "North line" },
          ],
          lines: [
            {
              item: false,
              pieces: [
                thing("Alder to Birch", 0),
                words(" is part of "),
                thing("North line", 1),
                words("."),
              ],
            },
          ],
        },
      ],
    }
  )
  await act(async () => {
    render(<StudioScreen />)
  })
  await openAgent()
  await waitFor(
    () => expect(screen.queryByText("Reading the conversation")).toBeNull(),
    { timeout: 10_000 }
  )
  return within(
    await screen.findByRole("article", { name: "The Agent's answer" })
  )
}

beforeEach(() => {
  resetRecorded()
  Element.prototype.scrollTo = () => undefined
  localStorage.clear()
  window.history.replaceState(null, "", "/")
  useStudio.setState(useStudio.getInitialState(), true)
  useCamera.setState(useCamera.getInitialState(), true)
})

describe("a name in an answer, pressed", () => {
  it("selects the section, which goes along with the next question", async () => {
    const answer = await openChat()
    await userEvent.click(
      answer.getByRole("button", { name: "Alder to Birch" })
    )
    expect([...useStudio.getState().selection]).toEqual(["s-1"])
    expect(
      screen.getByRole("button", { name: "Take off selection Alder to Birch" })
    ).toBeInTheDocument()
  })

  it("selects a pipeline's sections, and lights them while pointed at", async () => {
    const answer = await openChat()
    const pill = answer.getByRole("button", { name: "North line" })
    await userEvent.hover(pill)
    const lit = useStudio.getState().pointedIds
    expect(lit?.length).toBeGreaterThan(1)
    await userEvent.click(pill)
    expect(useStudio.getState().selection).toEqual(new Set(lit))
    await userEvent.unhover(pill)
    expect(useStudio.getState().pointedIds).toBeNull()
  })

  it("does nothing while a geometry edit is open on another section", async () => {
    const answer = await openChat()
    act(() => {
      useStudio.getState().openGeometryEdit("s-3")
      useStudio.getState().setRightTab("history")
      useStudio.setState({ view: [10, 10, 11, 11], fit: null })
    })
    for (const name of ["Alder to Birch", "North line"])
      await userEvent.click(answer.getByRole("button", { name }))
    expect(useStudio.getState()).toMatchObject({
      selection: new Set(["s-3"]),
      clicked: { kind: "section", id: "s-3" },
      rightTab: "history",
      fit: null,
      geometryEditRefused: 2,
    })
  })

  it("moves the map only when the thing is out of view", async () => {
    const answer = await openChat()
    const pill = answer.getByRole("button", { name: "Alder to Birch" })
    const world = [-180, -85, 180, 85] as const
    const elsewhere = [10, 10, 11, 11] as const
    act(() => useStudio.setState({ view: [...world], fit: null }))
    await userEvent.click(pill)
    expect(useStudio.getState().fit).toBeNull()
    act(() => useStudio.setState({ view: [...elsewhere] }))
    await userEvent.click(pill)
    expect(useStudio.getState().fit).not.toBeNull()
  })
})
