import { act, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { parseNetwork } from "@/data/schema"
import { evidenceNetwork } from "@/test/network"
import { openAgent } from "@/test/open-agent"

import { StudioScreen } from "./studio-screen"
import { useCamera, useStudio } from "./studio-store"

/*
 * Asking the Agent about what is on screen. Every question only reads; the
 * Agent does not answer yet, and the chat says so. An answer in the data
 * shows what each statement rests on, and a click opens it.
 */

const answered = () => {
  const network = evidenceNetwork()
  return parseNetwork({
    ...network,
    agentThread: [
      {
        kind: "assistant",
        text: "Store holds these claims about Birch to Cedar.",
        statements: [
          {
            text: "Its diameter is Unknown; 8 in is proposed.",
            refs: [
              {
                kind: "proposal",
                sectionId: "s-2",
                what: "value",
                attribute: "Diameter",
                key: "0",
              },
            ],
          },
          {
            text: "Owner is a claim on North line.",
            refs: [
              {
                kind: "claim",
                owner: "pipeline",
                ownerId: "p-1",
                attribute: "Owner",
              },
            ],
          },
          { text: "No source says when it was built." },
        ],
      },
    ],
  })
}

vi.mock("@/data/load-network", async (original) => ({
  ...(await original<typeof import("@/data/load-network")>()),
  loadNetwork: () => Promise.resolve(answered()),
}))
// The map is not drawn; the bar over it, which offers the Agent, is.
vi.mock("./map/map-area", async () => {
  const { AgentBar } = await import("./map/selection-bar")
  return { MapArea: () => <AgentBar /> }
})

async function open() {
  await act(async () => {
    render(<StudioScreen />)
  })
  await openAgent()
  return userEvent.setup()
}

const agent = () => screen.getByRole("complementary", { name: "Agent" })
const message = () => within(agent()).getByRole("textbox")

/** Details, reading the thing clicked last. */
const details = () => within(screen.getByRole("tabpanel", { name: "Details" }))

/** Birch to Cedar read in Details; its Unknown Operator asked about with its sparkle. */
async function searchOperator(user: ReturnType<typeof userEvent.setup>) {
  act(() => useStudio.getState().selectSection("s-2"))
  const row = details().getByRole("button", {
    name: /^Operator:/,
  }).parentElement!
  await user.click(
    within(row).getByRole("button", { name: "Find a source for Operator" })
  )
}

async function menu(
  user: ReturnType<typeof userEvent.setup>,
  target: HTMLElement
) {
  await user.pointer({ keys: "[MouseRight]", target })
  return (await screen.findAllByRole("menuitem")).map((i) => i.textContent)
}

beforeEach(() => {
  localStorage.clear()
  window.history.replaceState(null, "", "/")
  useStudio.setState(useStudio.getInitialState(), true)
  useCamera.setState(useCamera.getInitialState(), true)
})

describe("asking the Agent", () => {
  it("opens the same menu from a list row's ⋮ as from a right-click", async () => {
    const user = await open()
    const list = within(screen.getByRole("navigation", { name: "Network" }))
    const row = list.getByRole("button", { name: "North line, 2 sections" })
    const byRightClick = await menu(user, row)
    await user.keyboard("{Escape}")
    // The menu can be found by looking, not only by a right-click (A4).
    await user.click(list.getByRole("button", { name: "More for North line" }))
    expect(
      (await screen.findAllByRole("menuitem")).map((i) => i.textContent)
    ).toEqual(byRightClick)
  })

  it("picks a section to attach with # or @", async () => {
    const user = await open()
    await user.click(message())
    await user.keyboard("#")
    // "#" opened the picker and did not go into the message.
    expect(screen.getByLabelText("Message to the Agent")).toHaveValue("")
    const find = within(agent()).getByRole("combobox", {
      name: "Find a section or pipeline to attach",
    })
    await user.type(find, "Birch")
    await user.click(
      await screen.findByRole("option", { name: /Birch to Cedar/ })
    )
    expect(useStudio.getState().agentAttachments).toEqual([
      { pipelineId: "p-1", sectionIds: ["s-2"] },
    ])
    expect(within(agent()).queryByRole("combobox")).toBeNull()

    // Inside a word "#" is just a character.
    await user.type(message(), "pipe#")
    expect(message()).toHaveValue("pipe#")

    // "@" at the start of a word opens the picker too (Figma Composer).
    await user.type(message(), " @")
    expect(within(agent()).getByRole("combobox")).toBeInTheDocument()
  })

  it("offers the Agent for a selection made with a table group's box", async () => {
    const user = await open()
    await user.click(screen.getByRole("button", { name: "Table" }))
    const table = within(screen.getByRole("region", { name: "Table" }))
    await user.click(table.getByRole("button", { name: /^Group/ }))
    await user.click(
      await screen.findByRole("menuitem", { name: /First seen/ })
    )
    await user.click(
      table.getByRole("checkbox", { name: "Select every section of 1937" })
    )
    expect(useStudio.getState().selection.size).toBeGreaterThan(1)
    const bar = within(screen.getByRole("group", { name: "Selection" }))
    await user.click(bar.getByRole("button", { name: /^Ask the Agent about / }))
    expect(useStudio.getState().agentSelection).not.toEqual([])
    expect(message()).toHaveFocus()
  })

  it("asks about an Unknown claim from Details: attaches it, opens the chat, the words in the box", async () => {
    const user = await open()
    await searchOperator(user)

    expect(message()).toHaveValue("Find a source for the Operator of S-0002")
    expect(message()).toHaveFocus()
    expect(
      within(agent()).getByRole("button", {
        name: "Take off asking about Operator",
      })
    ).toBeVisible()
    // The person can change the words before sending.
    await user.clear(message())
    await user.type(message(), "Why is the operator Unknown?")
    expect(message()).toHaveValue("Why is the operator Unknown?")
  })

  it("keeps a sent question, says the Agent cannot answer yet, and clears the box", async () => {
    const user = await open()
    await searchOperator(user)
    await user.clear(message())
    await user.type(message(), "Why is this Unknown?")
    await user.click(within(agent()).getByRole("button", { name: "Send" }))

    const log = within(agent()).getByRole("log")
    expect(log).toHaveTextContent("Why is this Unknown?")
    expect(log).toHaveTextContent("The Agent cannot answer yet.")
    expect(message()).toHaveValue("")
    expect(useStudio.getState().agentRefs).toEqual([])

    // What the later service will receive, and nothing more.
    const [{ question }] = useStudio.getState().sentQuestions
    expect(question).toEqual({
      words: "Why is this Unknown?",
      about: [
        // The Agent opens open: what was selected goes with the question.
        { kind: "section", id: "s-2" },
        {
          kind: "claim",
          id: null,
          on: { sectionId: "s-2", attribute: "Operator" },
        },
      ],
      network: "gas",
    })
  })

  it("says nothing about what was asked about when nothing was attached", async () => {
    const user = await open()
    await user.type(message(), "What is a section?")
    await user.click(within(agent()).getByRole("button", { name: "Send" }))
    const log = within(agent()).getByRole("log")
    expect(log).toHaveTextContent("What is a section?")
    expect(log).not.toHaveTextContent(/Asked about/)
  })

  it("shows an answer's statements with what each rests on; a click opens it", async () => {
    const user = await open()
    const log = within(agent()).getByRole("log")
    expect(log).toHaveTextContent("No source says when it was built.")

    await user.click(
      within(log).getByRole("button", { name: /Diameter, proposed/ })
    )
    expect(useStudio.getState().selectedSectionId).toBe("s-2")
    expect(
      await screen.findByRole("group", { name: "Claims of Diameter" })
    ).toBeVisible()

    await user.click(within(log).getByRole("button", { name: /^Open Owner/ }))
    expect(useStudio.getState().selectedPipelineId).toBe("p-1")
    expect(useStudio.getState().selection).toEqual(new Set(["s-1", "s-2"]))
  })
})

describe("what is selected while the Agent is open", () => {
  it("is what a question is about, and is let go once the question is sent", async () => {
    const user = await open()
    // Selected with the Agent already open: no "Ask the Agent" needed.
    act(() => useStudio.getState().selectSection("s-2"))
    expect(useStudio.getState().agentSelection).toEqual([
      { pipelineId: "p-1", sectionIds: ["s-2"] },
    ])
    await user.type(message(), "How long is it?")
    await user.click(within(agent()).getByRole("button", { name: "Send" }))
    const [{ question }] = useStudio.getState().sentQuestions
    expect(question.about).toEqual([{ kind: "section", id: "s-2" }])
    // Sent: the message box is empty again, and the same selection is not put back.
    expect(useStudio.getState().agentSelection).toEqual([])
    // Selecting something else attaches that.
    act(() => useStudio.getState().selectSection("s-1"))
    expect(useStudio.getState().agentSelection).toHaveLength(1)
  })

  it("stays off once the person takes it off", async () => {
    const user = await open()
    act(() => useStudio.getState().selectSection("s-2"))
    expect(useStudio.getState().agentSelection).toHaveLength(1)
    await user.click(
      within(agent()).getByRole("button", {
        name: "Take off selection Birch to Cedar",
      })
    )
    expect(useStudio.getState().agentSelection).toEqual([])
  })

  it("goes beside what was attached by hand, and never replaces it", async () => {
    const user = await open()
    act(() =>
      useStudio
        .getState()
        .attachToAgent([{ pipelineId: "p-2", sectionIds: ["s-3"] }])
    )
    act(() => useStudio.getState().selectSection("s-2"))
    act(() => useStudio.getState().selectSection("s-1"))
    await user.type(message(), "Who owns these?{Enter}")
    const [{ question }] = useStudio.getState().sentQuestions
    expect(question.about).toEqual([
      { kind: "section", id: "s-3" },
      { kind: "section", id: "s-1" },
    ])
  })

  it("goes off the question when nothing is selected any more", async () => {
    await open()
    act(() => useStudio.getState().selectSection("s-2"))
    act(() => useStudio.getState().select([]))
    expect(useStudio.getState().agentSelection).toEqual([])
  })
})
