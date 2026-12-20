import { act, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { toast } from "sonner"

import { Toaster } from "@/components/ui/sonner"
import { testNetwork } from "@/test/network"
import { openAgent } from "@/test/open-agent"

import { StudioScreen } from "./studio-screen"
import { useCamera, useStudio } from "./studio-store"

/*
 * A person changes pipelines and decides proposals. On the sample a change
 * is made in memory, so this runs without store.
 */

const reads = vi.hoisted(() => ({ count: 0 }))
vi.mock("@/data/load-network", async (original) => ({
  ...(await original<typeof import("@/data/load-network")>()),
  loadNetwork: () => {
    reads.count += 1
    return Promise.resolve(testNetwork())
  },
}))
vi.mock("./map/map-area", () => ({ MapArea: () => null }))
// The inbox is hidden in Studio for now; these tests decide proposals in it.
vi.mock("./panels/inbox-shown", () => ({ INBOX_SHOWN: true }))
// The real change, counted: a decision pressed twice must be made once.
const applied = vi.hoisted(() => ({
  count: 0,
  decidedElsewhere: false,
  // The next change gets no answer, as when store did it but the reply is lost.
  loseNext: false,
  keys: [] as string[],
}))
vi.mock("@/data/changes", async (original) => {
  const real = await original<typeof import("@/data/changes")>()
  const { WriteError } = await import("@/data/store/write")
  return {
    ...real,
    applyChange: (...args: Parameters<typeof real.applyChange>) => {
      applied.count += 1
      applied.keys.push(args[2])
      if (applied.decidedElsewhere) throw new WriteError("decided")
      if (applied.loseNext) {
        applied.loseNext = false
        throw new WriteError("unreachable")
      }
      return real.applyChange(...args)
    },
  }
})

beforeEach(() => {
  // Sonner keeps its toasts between renders: start each test with none.
  toast.dismiss()
  applied.keys = []
  applied.loseNext = false
  localStorage.clear()
  window.history.replaceState(null, "", "/")
  useStudio.setState(useStudio.getInitialState(), true)
  useCamera.setState(useCamera.getInitialState(), true)
})

async function open() {
  await act(async () => {
    render(
      <>
        <StudioScreen />
        <Toaster />
      </>
    )
  })
  await openAgent()
  return userEvent.setup()
}

const agent = () => screen.getByRole("complementary", { name: "Agent" })

describe("deciding proposals in the Agent", () => {
  it("lists what tools proposed, and a confirm places the section", async () => {
    const user = await open()
    const inbox = within(agent())
    await user.click(inbox.getByRole("button", { name: /proposals? waiting/ }))
    const proposals = inbox.getByRole("list", { name: "Proposals waiting" })
    const before = within(proposals).getAllByRole("listitem").length
    const pipeline = within(proposals)
      .getByRole("article", { name: "Make one pipeline of 1 section" })
      .closest("li")!
    await user.click(
      within(pipeline as HTMLElement).getByRole("button", {
        name: "Confirm all 1",
      })
    )
    expect(
      within(proposals).queryByRole("article", {
        name: "Make one pipeline of 1 section",
      })
    ).toBeNull()
    expect(within(proposals).getAllByRole("listitem")).toHaveLength(before - 1)
  })

  it("confirms a candidate claim", async () => {
    const user = await open()
    const inbox = within(agent())
    await user.click(inbox.getByRole("button", { name: /proposals? waiting/ }))
    const item = inbox.getByRole("article", {
      name: /^Diameter of Birch to Cedar/,
    })
    await user.click(
      within(item as HTMLElement).getByRole("button", { name: "Confirm" })
    )
    expect(
      inbox.queryByRole("article", { name: /^Diameter of Birch to Cedar/ })
    ).toBeNull()
  })
})

describe("a decision pressed twice", () => {
  it("is made once", async () => {
    const user = await open()
    const inbox = within(agent())
    await user.click(inbox.getByRole("button", { name: /proposals? waiting/ }))
    const item = inbox.getByRole("article", {
      name: /^Diameter of Birch to Cedar/,
    })
    const accept = within(item as HTMLElement).getByRole("button", {
      name: "Confirm",
    })
    applied.count = 0
    await act(async () => {
      accept.click()
      accept.click()
    })
    expect(applied.count).toBe(1)
  })
})

describe("a proposal someone else decided first", () => {
  it("says so and reads the network again", async () => {
    const user = await open()
    const inbox = within(agent())
    await user.click(inbox.getByRole("button", { name: /proposals? waiting/ }))
    const item = inbox.getByRole("article", {
      name: /^Diameter of Birch to Cedar/,
    })
    applied.decidedElsewhere = true
    const before = reads.count
    try {
      await user.click(
        within(item as HTMLElement).getByRole("button", { name: "Confirm" })
      )
    } finally {
      applied.decidedElsewhere = false
    }
    expect(reads.count).toBe(before + 1)
    expect(within(item as HTMLElement).queryByText(/Couldn't save/)).toBeNull()
  })
})

describe("a decision that could not be saved", () => {
  it("says so on the card and keeps its buttons, so it can be pressed again", async () => {
    const user = await open()
    const inbox = within(agent())
    await user.click(inbox.getByRole("button", { name: /proposals? waiting/ }))
    const item = inbox.getByRole("article", {
      name: /^Diameter of Birch to Cedar/,
    })
    applied.loseNext = true
    await user.click(within(item).getByRole("button", { name: "Confirm" }))
    expect(within(item).getByRole("status")).toHaveTextContent(
      "Couldn't save. Nothing was changed."
    )
    await user.click(within(item).getByRole("button", { name: "Confirm" }))
    expect(
      inbox.queryByRole("article", { name: /^Diameter of Birch to Cedar/ })
    ).toBeNull()
  })
})

/*
 * A change from a menu waits in the Agent as a row Studio made (no windows;
 * KTD8): Approve writes it through the same change as before, then one done
 * line "Saved" with Undo. The menu items themselves are on the selection bar
 * (its stories); here the row each opens, through the store's `edit`.
 */
const row = (name: RegExp | string) =>
  within(agent()).getByRole("article", { name })

async function opened(
  editing: Parameters<ReturnType<typeof useStudio.getState>["edit"]>[0]
) {
  const user = await open()
  act(() => useStudio.getState().edit(editing))
  return user
}

describe("a change waits in the Agent", () => {
  it("removes a section from its pipeline on Approve, with no window", async () => {
    const user = await opened({
      kind: "move",
      sectionIds: ["s-1"],
      removing: true,
    })
    expect(screen.queryByRole("dialog")).toBeNull()
    const it = within(row("Remove 1 section from North line"))
    expect(it.getByText("S-0001")).toBeVisible()
    await user.click(it.getByRole("button", { name: "Approve" }))
    expect(
      await within(agent()).findByText("1 section in no pipeline now.")
    ).toBeVisible()
    expect(within(agent()).getByText("Saved")).toBeVisible()
    expect(screen.queryByRole("article", { name: /Remove/ })).toBeNull()
  })

  it("moves only once a pipeline is chosen, and Undo puts it back", async () => {
    const user = await opened({ kind: "move", sectionIds: ["s-1"] })
    const it = within(row("Move 1 section to a pipeline"))
    expect(it.getByRole("button", { name: "Approve" })).toBeDisabled()
    await user.click(it.getByRole("combobox", { name: "Choose a pipeline" }))
    await user.click(await screen.findByRole("option", { name: /South line/ }))
    await user.click(
      within(row(/^Move 1 section to South line/)).getByRole("button", {
        name: "Approve",
      })
    )
    expect(
      await screen.findByText("1 section in South line now.")
    ).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Undo" }))
    expect(
      await screen.findByText("Undone: 1 section in South line now.")
    ).toBeInTheDocument()
  })

  it("says why when not saved, and Try again sends the same change with the same key", async () => {
    const user = await opened({
      kind: "move",
      sectionIds: ["s-1"],
      removing: true,
    })
    applied.loseNext = true
    await user.click(
      within(row(/^Remove/)).getByRole("button", { name: "Approve" })
    )
    const alert = await within(agent()).findByRole("alert")
    expect(alert).toHaveTextContent("Couldn't save. Nothing was changed.")
    await user.click(within(agent()).getByRole("button", { name: "Try again" }))
    expect(
      await within(agent()).findByText("1 section in no pipeline now.")
    ).toBeVisible()
    expect(applied.keys).toHaveLength(2)
    expect(applied.keys[1]).toBe(applied.keys[0])
  })

  it("writes nothing on Decline, and says so", async () => {
    const user = await opened({ kind: "make", sectionIds: ["s-4"] })
    await user.click(
      within(row(/^Make a pipeline/)).getByRole("button", { name: "Decline" })
    )
    expect(
      within(agent()).getByText("Not saved. Nothing was changed.")
    ).toBeVisible()
    expect(applied.keys).toHaveLength(0)
  })

  it("makes a pipeline in one change", async () => {
    const user = await opened({ kind: "make", sectionIds: ["s-4"] })
    await user.click(
      within(row("Make a pipeline from 1 section")).getByRole("button", {
        name: "Approve",
      })
    )
    expect(
      await within(agent()).findByText("Made a pipeline of 1 section.")
    ).toBeVisible()
    expect(applied.keys).toHaveLength(1)
  })

  it("edits a pipeline's name: Approve waits for a change, then saves it", async () => {
    const user = await opened({ kind: "edit-pipeline", pipelineId: "p-2" })
    const it = within(row(/^Edit South line/))
    expect(it.getByRole("button", { name: "Approve" })).toBeDisabled()
    const name = it.getByRole("textbox", { name: "Name" })
    await user.clear(name)
    await user.type(name, "South trunk")
    expect(it.getByText("Will set Name to South trunk")).toBeVisible()
    await user.click(it.getByRole("button", { name: "Approve" }))
    expect(await within(agent()).findByText(/^Updated Name on /)).toBeVisible()
  })

  it("edits several sections: several values say so, and a value that breaks the rules stops Approve", async () => {
    const user = await opened({
      kind: "edit-sections",
      sectionIds: ["s-1", "s-3"],
    })
    const it = within(row("Edit 2 sections"))
    const diameter = it.getByRole("textbox", { name: "Diameter" })
    expect(diameter).toHaveAttribute("placeholder", "Several values")
    await user.type(diameter, "wide")
    expect(diameter).toHaveAttribute("aria-invalid", "true")
    expect(it.getByRole("button", { name: "Approve" })).toBeDisabled()
    await user.clear(diameter)
    await user.type(diameter, "16 in")
    await user.click(it.getByRole("button", { name: "Approve" }))
    expect(
      await within(agent()).findByText(/^Updated Diameter on 2 sections/)
    ).toBeVisible()
  })
})
