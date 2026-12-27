import { act, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { Toaster } from "@/components/ui/sonner"
import type { Question } from "@/data/question"
import { parseNetwork } from "@/data/schema"
import { SessionContext } from "@/data/session-context"
import { evidenceNetwork } from "@/test/network"
import { openAgent } from "@/test/open-agent"

// Loaded at collection, not by the first test's lazy import (as in agent-held).
import "./panels/agent-conversation"
import { StudioScreen } from "./studio-screen"
import { useCamera, useStudio } from "./studio-store"

/*
 * A signed-in person's chats: Studio opens on the last one, Chats goes back to
 * the list, which opens, renames and deletes, and New chat keeps the one it
 * leaves. The backend and the Agent are stand-ins; everything is invented.
 */

interface Kept {
  id: number
  /** The name it was given; its first question names it until then. */
  title: string | null
  words: string[]
  network?: string
  /** A change waits for Approve in its last answer. */
  waits?: boolean
}

const world = vi.hoisted(() => ({
  chats: [] as Kept[],
  lastOpen: null as number | null,
  refuses: [] as string[],
  requests: [] as string[],
  working: false,
  /** What a chat holds is still being read. */
  reading: false,
  /** The Agent lost what was said in every chat. */
  lost: false,
  /** Requests that answer only when let go. */
  holds: new Map<string, Promise<void>>(),
  stop: vi.fn(() => Promise.resolve()),
  ask: vi.fn<(question: Question) => Promise<void>>(() => Promise.resolve()),
}))

const offer = {
  id: "offer-1",
  kind: "rename",
  section_ids: [],
  pipeline_id: "p-1",
  name: "Alder line",
}

/** The Agent's thread of a chat, which is not the chat's own id. */
const threadOf = (chat: Kept) => `thread-${chat.id}`

function turnsOf(chat: Kept | undefined) {
  return (chat?.words ?? []).map((words, n) => ({
    id: `q${chat?.id}-${n}`,
    question: { words, about: [], network: chat?.network ?? "gas" },
    tools: [],
    steps: [],
    answer: {
      version: 5,
      checked: true,
      carried: [],
      statements: [
        chat?.waits
          ? {
              kind: "change_offer",
              text: "Rename it to Alder line",
              refs: [],
              change: offer,
            }
          : { kind: "answer", text: `About ${words}`, refs: [] },
      ],
    },
  }))
}

vi.mock("@/data/load-network", async (original) => ({
  ...(await original<typeof import("@/data/load-network")>()),
  dataSource: () => "store",
  loadNetwork: () => Promise.resolve(parseNetwork(evidenceNetwork())),
}))
vi.mock("./map/map-area", () => ({ MapArea: () => null }))
vi.mock("@/data/agent/use-agent", async (original) => ({
  ...(await original<typeof import("@/data/agent/use-agent")>()),
  useAgent: (thread: string, stopRuns: () => Promise<unknown>) => ({
    turns: world.lost
      ? []
      : turnsOf(world.chats.find((chat) => threadOf(chat) === thread)),
    liveSteps: [],
    carried: 0,
    ask: world.ask,
    stop: async () => {
      await stopRuns()
      await world.stop()
    },
    clear: () => Promise.resolve(),
    working: world.working,
    reading: world.reading,
    error: null,
  }),
}))

function backend(url: string, init: RequestInit = {}): Response {
  const method = init.method ?? "GET"
  world.requests.push(`${method} ${url}`)
  if (world.refuses.includes(`${method} ${url}`))
    return new Response("{}", { status: 502 })
  const [, id] = /\/(?:chats|agent\/threads)\/([^/]+)/.exec(url) ?? []
  const chat = world.chats.find(
    (c) => String(c.id) === id || threadOf(c) === id
  )
  if (method === "GET" && !id)
    return Response.json({
      chats: world.chats
        .filter((c) => c.words.length > 0)
        .map((c) => ({
          id: c.id,
          threadId: threadOf(c),
          title: c.title ?? c.words[0],
          askedAt: "2026-12-26T10:00:00Z",
          working: false,
        })),
      lastOpen: world.lastOpen,
    })
  if (method === "GET")
    return Response.json({
      values: {
        messages: turnsOf(chat).flatMap((turn) => [
          {
            type: "human",
            id: turn.id,
            content: turn.question.words,
            additional_kwargs: { question: turn.question },
          },
          {
            type: "ai",
            id: `answer-${turn.id}`,
            content: "",
            additional_kwargs: { answers: turn.id, answer: turn.answer },
          },
        ]),
      },
    })
  if (method === "POST" && !id) {
    const made = { id: 3, title: null, words: [] }
    if (!world.chats.some((c) => c.id === 3)) world.chats.push(made)
    return Response.json({ id: 3, threadId: threadOf(made) })
  }
  if (method === "POST" && chat)
    return Response.json({ id: chat.id, threadId: threadOf(chat) })
  if (method === "PATCH" && chat)
    chat.title = (JSON.parse(String(init.body)) as { title: string }).title
  if (method === "DELETE") world.chats = world.chats.filter((c) => c !== chat)
  return new Response(null, { status: 204 })
}

/** Holds a request's answer back until the returned function is called. */
function hold(request: string) {
  let letGo = () => undefined as void
  world.holds.set(request, new Promise((resolve) => (letGo = resolve)))
  return async () => {
    world.holds.delete(request)
    await act(async () => {
      letGo()
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
  }
}

async function show() {
  await act(async () => {
    render(
      <SessionContext
        value={{ kind: "signed-in", name: "Ana Rivera", login: "rivera-test" }}
      >
        <StudioScreen />
        <Toaster />
      </SessionContext>
    )
  })
  await openAgent()
  const agent = await screen.findByRole("complementary", { name: "Agent" })
  return { user: userEvent.setup(), agent: within(agent) }
}

async function open() {
  const studio = await show()
  await waitFor(() =>
    expect(studio.agent.queryByText("Opening the conversation")).toBeNull()
  )
  return studio
}

type Opened = Awaited<ReturnType<typeof open>>

/** Goes back to the list of chats, from Chats in the head. */
async function openList({ user, agent }: Opened) {
  await user.click(agent.getByRole("button", { name: "Chats" }))
  return within(await agent.findByRole("region", { name: "Your chats" }))
}

/** Rename or Delete, from the "..." of a chat in the list. */
async function press({ user, agent }: Opened, what: string, chat: string) {
  await user.click(agent.getByRole("button", { name: `More for ${chat}` }))
  await user.click(await screen.findByRole("menuitem", { name: what }))
}

/** Delete in a chat's menu, then Delete in the window that asks. */
async function deleteChat(studio: Opened, chat: string) {
  await press(studio, "Delete", chat)
  const window = within(await screen.findByRole("alertdialog"))
  await studio.user.click(window.getByRole("button", { name: "Delete" }))
  return window
}

/** The list's own New chat; the open chat under it has one too. */
const newChatOverList = ({ agent }: Opened) =>
  agent.getAllByRole("button", { name: "New chat" }).at(-1)!

const listShown = ({ agent }: Opened) =>
  agent.queryByRole("region", { name: "Your chats" }) !== null

beforeEach(() => {
  Element.prototype.scrollTo = () => undefined
  localStorage.clear()
  window.history.replaceState(null, "", "/")
  useStudio.setState(useStudio.getInitialState(), true)
  useCamera.setState(useCamera.getInitialState(), true)
  world.chats = [
    { id: 1, title: null, words: ["Who owned Alder to Birch?"] },
    { id: 2, title: "Sizes", words: ["Which have no diameter?"] },
  ]
  world.lastOpen = 2
  world.refuses = []
  world.requests = []
  world.working = false
  world.reading = false
  world.lost = false
  world.holds.clear()
  world.ask.mockClear()
  world.stop.mockClear()
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      const answer = backend(url, init)
      await world.holds.get(`${init?.method ?? "GET"} ${url}`)
      return answer
    })
  )
})

describe("a person's chats", () => {
  it("stops the answer of the open chat with the backend, by the chat's id", async () => {
    world.working = true
    const { user, agent } = await open()
    await user.click(agent.getAllByRole("button", { name: /Stop/ })[0])
    await waitFor(() => expect(world.stop).toHaveBeenCalledOnce())
    expect(world.requests).toContain("POST /chats/2/stop")
  })

  it("says so when an answer could not be stopped", async () => {
    world.working = true
    world.refuses = ["POST /chats/2/stop"]
    const { user, agent } = await open()
    await user.click(agent.getAllByRole("button", { name: /Stop/ })[0])
    expect(await screen.findByText("Couldn't stop the answer")).toBeVisible()
    expect(world.stop).not.toHaveBeenCalled()
  })

  it("forgets what a deleted chat had still to report", async () => {
    const report = { id: "offer-1", state: "done", network: "gas" }
    localStorage.setItem(
      "studio.agent-outcomes",
      JSON.stringify({ "thread-1": [report], "thread-9": [report] })
    )
    const studio = await open()
    await openList(studio)
    await deleteChat(studio, "Who owned Alder to Birch?")
    await waitFor(() =>
      expect(localStorage.getItem("studio.agent-outcomes")).toBe(
        JSON.stringify({ "thread-9": [report] })
      )
    )
  })

  it("opens on the chat last open, by its name", async () => {
    const { agent } = await open()
    expect(agent.getByRole("heading", { name: "Sizes" })).toBeVisible()
    expect(agent.getByText("Which have no diameter?")).toBeVisible()
    expect(world.requests).toContain("POST /chats/2/open")
  })

  it("starts with an empty chat when there is none", async () => {
    world.chats = []
    world.lastOpen = null
    const { agent } = await open()
    expect(agent.getByRole("heading", { name: "New chat" })).toBeVisible()
    expect(agent.queryByRole("button", { name: "New chat" })).toBeNull()
  })

  it("says so when the Agent lost what was said, and keeps the chat's name", async () => {
    world.lost = true
    const { agent } = await open()
    expect(agent.getByRole("heading", { name: "Sizes" })).toBeVisible()
    expect(
      agent.getByText(/no longer has what was said in this chat/)
    ).toBeVisible()
  })

  it("opens another from the list, named by its first question", async () => {
    const studio = await open()
    const list = await openList(studio)
    await studio.user.click(
      list.getByRole("button", { name: /^Who owned Alder to Birch\?/ })
    )
    expect(
      await studio.agent.findByRole("heading", {
        name: "Who owned Alder to Birch?",
      })
    ).toBeVisible()
    expect(listShown(studio)).toBe(false)
  })

  it("goes back to the open chat when it is pressed in the list, with nothing opened again", async () => {
    const studio = await open()
    await studio.user.type(studio.agent.getByRole("textbox"), "Half a question")
    const list = await openList(studio)
    world.requests = []
    await studio.user.click(list.getByRole("button", { name: "Sizes" }))
    expect(listShown(studio)).toBe(false)
    expect(world.requests).toEqual([])
    expect(studio.agent.getByRole("textbox")).toHaveValue("Half a question")
  })

  it("starts a new chat from the list", async () => {
    const studio = await open()
    await openList(studio)
    await studio.user.click(newChatOverList(studio))
    await studio.agent.findByRole("heading", { name: "New chat" })
    expect(listShown(studio)).toBe(false)
  })

  it("puts the list away when something is handed to the Agent", async () => {
    const studio = await open()
    await openList(studio)
    act(() => useStudio.getState().askAgent([], { words: "Who owned it?" }))
    expect(listShown(studio)).toBe(false)
  })

  it("keeps the chat it leaves when a new one is started, and asks nothing first", async () => {
    const { user, agent } = await open()
    await user.click(agent.getByRole("button", { name: "New chat" }))
    expect(
      await agent.findByRole("heading", { name: "New chat" })
    ).toBeVisible()
    expect(agent.queryByRole("article")).toBeNull()
    expect(world.chats.map((chat) => chat.id)).toContain(2)
  })

  it("takes typed words and a waiting message to the next chat's box, unsent", async () => {
    world.working = true
    const { user, agent } = await open()
    await user.type(agent.getByRole("textbox"), "And the owner?{Enter}")
    await user.type(agent.getByRole("textbox"), "And the year?")
    world.working = false
    await user.click(agent.getByRole("button", { name: "New chat" }))
    await agent.findByRole("heading", { name: "New chat" })
    expect(agent.getByRole("textbox")).toHaveValue(
      "And the owner?\n\nAnd the year?"
    )
    expect(world.ask).not.toHaveBeenCalled()
  })

  it("keeps a thing named with @ named, after words that waited, in the next chat", async () => {
    world.working = true
    const { user, agent } = await open()
    await user.type(agent.getByRole("textbox"), "First this{Enter}")
    await user.type(agent.getByRole("textbox"), "Who owned @Alder")
    await user.click((await agent.findAllByRole("option"))[0])
    world.working = false
    await user.click(agent.getByRole("button", { name: "New chat" }))
    await agent.findByRole("heading", { name: "New chat" })
    await user.type(agent.getByRole("textbox"), "{Enter}")
    await waitFor(() => expect(world.ask).toHaveBeenCalled())
    const [{ words, tags }] = world.ask.mock.calls[0]
    expect(tags).toHaveLength(1)
    expect(words.slice(tags?.[0].start, tags?.[0].end)).toMatch(/^@?Alder/)
    expect(words).toMatch(/^First this\n\nWho owned/)
  })

  it("shows a new name in the list and the head once it is saved", async () => {
    const studio = await open()
    const list = await openList(studio)
    await press(studio, "Rename", "Sizes")
    const box = list.getByRole("textbox")
    await studio.user.clear(box)
    await studio.user.type(box, "Diameters{Enter}")
    await waitFor(() =>
      expect(
        list.getByRole("button", { name: "Diameters" })
      ).toBeInTheDocument()
    )
    expect(
      studio.agent.getByRole("heading", { name: "Diameters" })
    ).toBeInTheDocument()
  })

  it("says what still waits in a chat before deleting it, then opens an empty one", async () => {
    world.chats[1].waits = true
    const studio = await open()
    await openList(studio)
    await press(studio, "Delete", "Sizes")
    const window = within(await screen.findByRole("alertdialog"))
    expect(await window.findByText(/1 card in it still waits/)).toBeVisible()
    await studio.user.click(window.getByRole("button", { name: "Delete" }))
    expect(
      await studio.agent.findByRole("heading", { name: "New chat" })
    ).toBeInTheDocument()
    expect(world.chats.map((chat) => chat.id)).toEqual([1, 3])
    expect(listShown(studio)).toBe(true)
  })

  it("offers the other chats when none could take a deleted one's place", async () => {
    const studio = await open()
    world.refuses = ["POST /chats"]
    const list = await openList(studio)
    await deleteChat(studio, "Sizes")
    expect(
      await studio.agent.findByText(/The chat could not be opened/)
    ).toBeInTheDocument()
    expect(list.getByRole("button", { name: /^Who owned/ })).toBeInTheDocument()
  })

  it("keeps a chat that could not be deleted", async () => {
    world.refuses = ["DELETE /chats/2"]
    const studio = await open()
    await openList(studio)
    const window = await deleteChat(studio, "Sizes")
    expect(await window.findByRole("alert")).toHaveTextContent(
      "Couldn't delete the chat."
    )
    expect(world.chats).toHaveLength(2)
  })

  it("stays in the open chat when another cannot be opened, and says so", async () => {
    world.refuses = ["POST /chats/1/open"]
    const studio = await open()
    const list = await openList(studio)
    await studio.user.click(list.getByRole("button", { name: /^Who owned/ }))
    expect(await screen.findByText("Couldn't open the chat")).toBeVisible()
    expect(studio.agent.getByRole("heading", { name: "Sizes" })).toBeVisible()
  })

  it("says the list could not be read, and that a new chat could not be started", async () => {
    const studio = await open()
    world.refuses = ["GET /chats", "POST /chats"]
    const list = await openList(studio)
    expect(await list.findByRole("alert")).toBeVisible()
    await studio.user.click(newChatOverList(studio))
    expect(await screen.findByText("Couldn't start a new chat")).toBeVisible()
  })

  it("says so when the chats cannot be opened at all", async () => {
    world.refuses = ["GET /chats"]
    const { agent } = await open()
    expect(agent.getByText(/Your chats could not be opened/)).toBeVisible()
  })

  it("still offers the other chats when the last one cannot be opened", async () => {
    world.refuses = ["POST /chats/2/open"]
    const studio = await open()
    expect(studio.agent.getByText(/The chat could not be opened/)).toBeVisible()
    expect(studio.agent.getByRole("button", { name: "New chat" })).toBeVisible()
    const list = await openList(studio)
    await studio.user.click(list.getByRole("button", { name: /^Who owned/ }))
    expect(
      await studio.agent.findByRole("heading", {
        name: "Who owned Alder to Birch?",
      })
    ).toBeInTheDocument()
  })

  it("lets the Agent go on in the chat it leaves", async () => {
    world.working = true
    const { user, agent } = await open()
    await user.click(agent.getByRole("button", { name: "New chat" }))
    await agent.findByRole("heading", { name: "New chat" })
    expect(world.stop).not.toHaveBeenCalled()
  })
})

describe("chats, when answers are slow", () => {
  it("takes the cursor from nobody when the first chat opens", async () => {
    const letGo = hold("POST /chats/2/open")
    const { user, agent } = await show()
    const elsewhere = document.createElement("input")
    document.body.append(elsewhere)
    await user.click(elsewhere)
    await letGo()
    await agent.findByRole("heading", { name: "Sizes" })
    expect(elsewhere).toHaveFocus()
    elsewhere.remove()
  })

  it("keeps words typed before the first chat is open", async () => {
    const letGo = hold("POST /chats/2/open")
    const { user, agent } = await show()
    await user.type(agent.getByRole("textbox"), "Who owned")
    await letGo()
    await agent.findByRole("heading", { name: "Sizes" })
    expect(agent.getByRole("textbox")).toHaveValue("Who owned")
  })

  it("holds a question until what the chat holds is read", async () => {
    world.reading = true
    const { user, agent } = await open()
    await user.type(agent.getByRole("textbox"), "And the owner?{Enter}")
    expect(world.ask).not.toHaveBeenCalled()
    world.reading = false
    // The stand-in tells nobody it changed: the panel is drawn again here.
    act(() =>
      useStudio.setState((state) => ({ agentAsked: state.agentAsked + 1 }))
    )
    await waitFor(() => expect(world.ask).toHaveBeenCalledOnce())
  })

  it("opens the chat asked for last, however long an earlier one takes", async () => {
    const letGo = hold("POST /chats/1/open")
    const studio = await open()
    const list = await openList(studio)
    await studio.user.click(list.getByRole("button", { name: /^Who owned/ }))
    await studio.user.click(newChatOverList(studio))
    await studio.agent.findByRole("heading", { name: "New chat" })
    await letGo()
    expect(
      studio.agent.getByRole("heading", { name: "New chat" })
    ).toBeInTheDocument()
  })

  it("leaves the open chat as it is when another is deleted", async () => {
    const studio = await open()
    const list = await openList(studio)
    await deleteChat(studio, "Who owned Alder to Birch?")
    await waitFor(() => expect(list.queryByText(/Who owned Alder/)).toBeNull())
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull())
    await studio.user.click(list.getByRole("button", { name: /^Sizes/ }))
    expect(
      await studio.agent.findByRole("heading", { name: "Sizes" })
    ).toBeInTheDocument()
    expect(world.requests).not.toContain("POST /chats")
  })

  it("never sends a waiting message into a chat being deleted", async () => {
    world.working = true
    const letGo = hold("DELETE /chats/2")
    const studio = await open()
    await studio.user.type(
      studio.agent.getByRole("textbox"),
      "And the owner?{Enter}"
    )
    await openList(studio)
    await deleteChat(studio, "Sizes")
    world.working = false
    await letGo()
    await studio.agent.findByRole("heading", { name: "New chat" })
    expect(studio.agent.getByRole("textbox")).toHaveValue("And the owner?")
    expect(world.ask).not.toHaveBeenCalled()
  })

  it("does not list a deleted chat again when an older list arrives late", async () => {
    const studio = await open()
    const letGo = hold("GET /chats")
    const list = await openList(studio)
    await deleteChat(studio, "Who owned Alder to Birch?")
    await waitFor(() => expect(list.queryByText(/Who owned Alder/)).toBeNull())
    await letGo()
    expect(list.queryByText(/Who owned Alder/)).toBeNull()
  })
})

describe("a card in a chat about another network", () => {
  it("is read but not acted on, and says which network to switch to", async () => {
    Object.assign(world.chats[1], { waits: true, network: "electric" })
    const { agent } = await open()
    expect(agent.getByRole("button", { name: "Approve" })).toBeDisabled()
    expect(agent.getByRole("button", { name: "Decline" })).toBeDisabled()
    expect(
      agent.getByText(
        "This was asked about Electricity. Switch to it to act on it."
      )
    ).toBeVisible()
  })

  it("acts as before on the network on screen", async () => {
    world.chats[1].waits = true
    const { agent } = await open()
    expect(agent.getByRole("button", { name: "Approve" })).toBeEnabled()
    expect(agent.queryByText(/Switch to it to act/)).toBeNull()
  })
})
