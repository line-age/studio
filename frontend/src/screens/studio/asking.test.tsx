import { act, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { parseNetwork } from "@/data/schema"
import { evidenceNetwork } from "@/test/network"

import { StudioScreen } from "./studio-screen"
import { agentBarShown, useCamera, useStudio } from "./studio-store"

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
vi.mock("./map/map-area", () => ({ MapArea: () => null }))

async function open() {
  await act(async () => {
    render(<StudioScreen />)
  })
  return userEvent.setup()
}

const agent = () => screen.getByRole("complementary", { name: "Agent" })
const message = () => within(agent()).getByRole("textbox")

async function openSection(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole("treeitem", { name: /North line/ }))
  await user.click(screen.getByRole("treeitem", { name: /Birch to Cedar/ }))
  return within(screen.getByRole("group", { name: "Claims of Birch to Cedar" }))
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
  it("offers Edit, then Edit selected, then Ask, on a section row", async () => {
    const user = await open()
    await user.click(screen.getByRole("treeitem", { name: /North line/ }))
    const section = screen.getByRole("treeitem", { name: /Birch to Cedar/ })
    // The row is ticked with its pipeline, so the changes are the selection's,
    // under the Edit items (Figma 472:17496); one of several can be picked
    // alone without unticking the rest (B4).
    expect(await menu(user, section)).toEqual([
      "Edit",
      "Edit selected (2)",
      "Select only this",
      "Make pipeline",
      "Add to a pipeline",
      "Ask",
    ])
  })

  it("opens the same menu from a row's ⋮ as from a right-click", async () => {
    const user = await open()
    await user.click(screen.getByRole("treeitem", { name: /North line/ }))
    const section = screen.getByRole("treeitem", { name: /Birch to Cedar/ })
    const byRightClick = await menu(user, section)
    await user.keyboard("{Escape}")
    // The menu can be found by looking, not only by a right-click (A4).
    await user.click(
      within(section).getByRole("button", { name: "More for Birch to Cedar" })
    )
    expect(
      (await screen.findAllByRole("menuitem")).map((i) => i.textContent)
    ).toEqual(byRightClick)
    await user.keyboard("{Escape}")
    // The list's pipeline rows have one too.
    expect(
      within(screen.getByRole("treeitem", { name: /North line/ })).getByRole(
        "button",
        { name: "More for North line" }
      )
    ).toHaveAttribute("aria-haspopup", "menu")
  })

  it("picks a section to attach with # or the attach button", async () => {
    const user = await open()
    await user.click(screen.getByRole("button", { name: /^Agent/ }))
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

    await user.click(
      within(agent()).getByRole("button", { name: "Attach a section" })
    )
    expect(within(agent()).getByRole("combobox")).toBeInTheDocument()
  })

  it("offers the Agent for a selection made in the list", async () => {
    const user = await open()
    await user.click(screen.getByRole("treeitem", { name: /North line/ }))
    const s = useStudio.getState()
    expect(s.selection.size).toBeGreaterThan(0)
    expect(agentBarShown(s)).toBe(true)
  })

  it("offers the Agent for a selection made with the boxes", async () => {
    const user = await open()
    // A section's box in the properties panel.
    await user.click(screen.getByRole("treeitem", { name: /North line/ }))
    await user.click(
      screen.getByRole("checkbox", { name: "Select Birch to Cedar" })
    )
    expect([...useStudio.getState().selection]).toEqual(["s-1"])
    expect(agentBarShown(useStudio.getState())).toBe(true)
    // A row's box in the list.
    useStudio.getState().dismissAgentBar()
    await user.click(
      screen.getByRole("checkbox", { name: "Select South line" })
    )
    expect(useStudio.getState().selection.has("s-3")).toBe(true)
    expect(agentBarShown(useStudio.getState())).toBe(true)
  })

  it("offers Edit and Ask on a claim; Edit opens that section's Edit window", async () => {
    const user = await open()
    const claims = await openSection(user)
    const row = (name: string) =>
      claims
        .getAllByRole("treeitem")
        .find((r) => r.textContent?.startsWith(name))!

    // Edit the section, or Ask: nothing more (the owner, 2026-11-22).
    expect(await menu(user, row("Diameter"))).toEqual(["Edit", "Ask"])
    await user.click(screen.getByRole("menuitem", { name: "Edit" }))
    expect(
      await screen.findByRole("dialog", { name: /Edit section Birch to Cedar/ })
    ).toBeTruthy()
  })

  it("asks about a claim: attaches it, opens the chat, the box empty for the words", async () => {
    const user = await open()
    const claims = await openSection(user)
    const build = claims
      .getAllByRole("treeitem")
      .find((r) => r.textContent?.startsWith("Build date"))!
    await menu(user, build)
    await user.click(screen.getByRole("menuitem", { name: "Ask" }))

    expect(message()).toHaveValue("")
    expect(message()).toHaveFocus()
    expect(agent()).toHaveTextContent("Build date")
    expect(agent()).toHaveTextContent("Claim · Birch to Cedar")
    // The person can change the words before sending.
    await user.clear(message())
    await user.type(message(), "Why is the build date Unknown?")
    expect(message()).toHaveValue("Why is the build date Unknown?")
  })

  it("keeps a sent question, says the Agent cannot answer yet, and clears the box", async () => {
    const user = await open()
    const claims = await openSection(user)
    const build = claims
      .getAllByRole("treeitem")
      .find((r) => r.textContent?.startsWith("Build date"))!
    await menu(user, build)
    await user.click(screen.getByRole("menuitem", { name: "Ask" }))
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
        {
          kind: "claim",
          id: null,
          on: { sectionId: "s-2", attribute: "Build date" },
        },
      ],
      network: "gas",
    })
  })

  it("says nothing about what was asked about when nothing was attached", async () => {
    const user = await open()
    await user.click(screen.getByRole("button", { name: /Agent/ }))
    await user.type(message(), "What is a section?")
    await user.click(within(agent()).getByRole("button", { name: "Send" }))
    const log = within(agent()).getByRole("log")
    expect(log).toHaveTextContent("What is a section?")
    expect(log).not.toHaveTextContent(/Asked about/)
  })

  it("asks about a proposal from under it, and decides nothing", async () => {
    const user = await open()
    act(() => useStudio.getState().openCitation("s-6", "Last seen"))
    await user.click(
      screen.getByRole("button", { name: /Ask the Agent about this/ })
    )
    expect(message()).toHaveValue("What is proposed here, and why?")
    expect(agent()).toHaveTextContent("Proposed end")
    expect(agent()).toHaveTextContent("Proposal · Fir to Gale")
    // The section's Last seen is as it was.
    const lastSeen = evidenceNetwork()
      .sections.find((s) => s.id === "s-6")!
      .claims!.find((c) => c.attribute === "Last seen")
    expect(lastSeen?.value).toBeNull()
  })

  it("attaches a pipeline's own claim and a source by right click", async () => {
    const user = await open()
    screen.getByRole("treeitem", { name: /North line/ }).focus()
    await user.keyboard("{ArrowRight}")
    const own = screen.getByRole("group", { name: "Claims about North line" })
    const owner = within(own).getAllByText("Owner")[1].closest("div")!
    await menu(user, owner)
    await user.click(screen.getByRole("menuitem", { name: "Ask" }))
    expect(useStudio.getState().agentRefs).toEqual([
      {
        kind: "claim",
        owner: "pipeline",
        ownerId: "p-1",
        attribute: "Owner",
        index: 1,
      },
    ])

    act(() => useStudio.getState().openCitation("s-1", "Diameter"))
    const sources = screen.getByRole("list", { name: "Sources" })
    await menu(user, within(sources).getByRole("listitem"))
    await user.click(screen.getByRole("menuitem", { name: "Ask" }))
    expect(useStudio.getState().agentRefs).toHaveLength(2)
    expect(useStudio.getState().agentRefs[1]).toMatchObject({
      kind: "citation",
      sectionId: "s-1",
      attribute: "Diameter",
    })
  })

  it("shows an answer's statements with what each rests on; a click opens it", async () => {
    const user = await open()
    await user.click(
      within(screen.getByRole("navigation", { name: "Panels" })).getByRole(
        "button",
        { name: /^Agent/ }
      )
    )
    const log = within(agent()).getByRole("log")
    expect(log).toHaveTextContent("No source says when it was built.")

    await user.click(
      within(log).getByRole("button", { name: /Diameter, proposed/ })
    )
    expect(useStudio.getState()).toMatchObject({
      selectedSectionId: "s-2",
      selectedAttribute: "Diameter",
    })

    await user.click(within(log).getByRole("button", { name: /^Open Owner/ }))
    expect(useStudio.getState().selectedPipelineId).toBe("p-1")
    expect(useStudio.getState().selection).toEqual(new Set(["s-1", "s-2"]))
  })
})

describe("what is selected while the Agent is open", () => {
  it("is what a question is about, and is let go once the question is sent", async () => {
    const user = await open()
    await user.click(screen.getByRole("button", { name: /^Agent/ }))
    // Selected with the Agent already open: no "Ask the Agent" needed.
    act(() => useStudio.getState().selectSection("s-2"))
    expect(useStudio.getState().agentAttachments).toEqual([
      { pipelineId: "p-1", sectionIds: ["s-2"] },
    ])
    await user.type(message(), "How long is it?")
    await user.click(within(agent()).getByRole("button", { name: "Send" }))
    const [{ question }] = useStudio.getState().sentQuestions
    expect(question.about).toEqual([{ kind: "section", id: "s-2" }])
    // Sent: the message box is empty again, and the same selection is not put back.
    expect(useStudio.getState().agentAttachments).toEqual([])
    // Selecting something else attaches that.
    act(() => useStudio.getState().selectSection("s-1"))
    expect(useStudio.getState().agentAttachments).toHaveLength(1)
  })

  it("stays off once the person takes it off", async () => {
    const user = await open()
    await user.click(screen.getByRole("button", { name: /^Agent/ }))
    act(() => useStudio.getState().selectSection("s-2"))
    expect(useStudio.getState().agentAttachments).toHaveLength(1)
    act(() => useStudio.getState().detachFromAgent("p-1"))
    expect(useStudio.getState().agentAttachments).toEqual([])
  })
})
