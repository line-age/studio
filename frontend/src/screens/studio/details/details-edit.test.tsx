import { act, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { Toaster } from "@/components/ui/sonner"
import { parseNetwork } from "@/data/schema"

import sample from "../../../../public/fixtures/sample.json"
import { StudioScreen } from "../studio-screen"
import { useCamera, useStudio } from "../studio-store"

/*
 * Details on the invented sample, the changes made in it: a fact's field
 * fitting the fact, "Find a source" handing a fact to the Agent without
 * sending anything, and a section's pipeline changed from its Pipeline row,
 * for one section or several. The map is not drawn here.
 */

vi.mock("@/data/load-network", async (original) => ({
  ...(await original<typeof import("@/data/load-network")>()),
  loadNetwork: () => Promise.resolve(parseNetwork(sample)),
}))
vi.mock("../map/map-area", () => ({ MapArea: () => null }))

async function renderScreen() {
  await act(async () => {
    render(
      <>
        <StudioScreen />
        <Toaster />
      </>
    )
  })
  return userEvent.setup()
}

const details = () => within(screen.getByRole("tabpanel", { name: "Details" }))
const list = () => within(screen.getByRole("navigation", { name: "Network" }))
const agent = () => within(screen.getByRole("complementary", { name: "Agent" }))

// A selection made without a click leaves the right panel shut: the bar
// above the map opens it.
const openDetails = (user: ReturnType<typeof userEvent.setup>) =>
  user.click(screen.getByRole("button", { name: "Details" }))

beforeEach(() => {
  localStorage.clear()
  window.history.replaceState(null, "", "/")
  useStudio.setState(useStudio.getInitialState(), true)
  useCamera.setState(useCamera.getInitialState(), true)
})

describe("a fact's field", () => {
  it("saves a bare number in the unit chosen beside it", async () => {
    const user = await renderScreen()
    act(() => useStudio.getState().selectSection("s-0142"))
    await user.click(
      details().getByRole("button", { name: /^Diameter: Unknown/ })
    )
    await user.click(
      details().getByRole("combobox", { name: "Unit of Diameter" })
    )
    await user.click(await screen.findByRole("option", { name: "mm" }))
    await user.type(
      details().getByRole("spinbutton", { name: "Diameter" }),
      "50{Enter}"
    )
    expect(
      await screen.findByText("Set Diameter on Harlow to Brecken.")
    ).toBeVisible()
    expect(
      details().getByRole("button", { name: /^Diameter: 50 mm/ })
    ).toBeVisible()
  })

  it("offers the names already used for a pipeline's Operator", async () => {
    const user = await renderScreen()
    await user.click(list().getByRole("button", { name: /^Calder Valley,/ }))
    await user.click(details().getByRole("button", { name: /^Operator:/ }))
    const field = details().getByRole("combobox", { name: "Operator" })
    const offered = document.getElementById(field.getAttribute("list") ?? "")
    expect(
      [...(offered?.querySelectorAll("option") ?? [])].map((o) => o.value)
    ).toContain("Calder Valley Gas Co.")
  })

  it("renames a pipeline from its Name row, in the heading and in the list", async () => {
    const user = await renderScreen()
    await user.click(list().getByRole("button", { name: /^Calder Valley,/ }))
    await user.click(details().getByRole("button", { name: /^Name:/ }))
    const field = details().getByRole("textbox", { name: "Name" })
    await user.clear(field)
    await user.type(field, "Calder main{Enter}")
    expect(
      await details().findByRole("heading", { name: "Calder main" })
    ).toBeVisible()
    expect(list().getByRole("button", { name: /^Calder main,/ })).toBeVisible()
  })

  it("names a pipeline no source names, from its Unknown Name row", async () => {
    const user = await renderScreen()
    await user.click(
      list().getByRole("button", { name: /^Unknown name P-017/ })
    )
    expect(
      details().getByRole("button", { name: /^Name: Unknown/ })
    ).toBeVisible()
  })

  it("reads Unknown for a pipeline's Operator no source gives", async () => {
    const user = await renderScreen()
    await user.click(
      list().getByRole("button", { name: /^Unknown name P-017/ })
    )
    expect(
      details().getByRole("button", { name: /^Operator: Unknown/ })
    ).toBeVisible()
  })
})

describe("Find a source", () => {
  it("writes the question in the Agent's box with the section and the fact attached, and sends nothing", async () => {
    const user = await renderScreen()
    act(() => useStudio.getState().selectSection("s-0140"))
    await user.click(
      details().getByRole("button", { name: "Find a source for Diameter" })
    )
    expect(agent().getByRole("textbox")).toHaveValue(
      "Find a source for the Diameter of S-0140"
    )
    expect(
      agent().getByRole("button", {
        name: /^Take off .* Marsh Fork to Calder Jct$/,
      })
    ).toBeVisible()
    expect(
      agent().getByRole("button", { name: "Take off asking about Diameter" })
    ).toBeVisible()
    expect(useStudio.getState().sentQuestions).toHaveLength(0)
  })

  it("does the same on the key F in a pipeline's fact row", async () => {
    const user = await renderScreen()
    await user.click(
      list().getByRole("button", { name: /^Unknown name P-017/ })
    )
    details()
      .getByRole("button", { name: /^Operator: Unknown/ })
      .focus()
    await user.keyboard("f")
    expect(agent().getByRole("textbox")).toHaveValue(
      "Find a source for the Operator of P-017"
    )
    expect(useStudio.getState().sentQuestions).toHaveLength(0)
  })

  it("is what the sparkle on an Unknown fact does", async () => {
    const user = await renderScreen()
    act(() => useStudio.getState().selectSection("s-0904"))
    const diameter = details().getByText("Diameter").parentElement
    await user.click(
      within(diameter ?? document.body).getByRole("button", {
        name: "Find a source for Diameter",
      })
    )
    expect(agent().getByRole("textbox")).toHaveValue(
      "Find a source for the Diameter of S-0904"
    )
  })
})

describe("a section's pipeline, changed in Details", () => {
  const change = async (
    user: ReturnType<typeof userEvent.setup>,
    name: RegExp,
    choice: string
  ) => {
    await user.click(details().getByRole("button", { name }))
    await user.click(await screen.findByRole("button", { name: choice }))
  }

  it("moves a section to another pipeline, and Undo puts it back", async () => {
    const user = await renderScreen()
    act(() => useStudio.getState().selectSection("s-0140"))
    await change(user, /^Change the pipeline of/, "Tolland")
    const toast = await screen.findByText(
      "Moved Marsh Fork to Calder Jct to Tolland."
    )
    expect(toast).toBeVisible()
    expect(details().getByRole("button", { name: "Tolland" })).toBeVisible()
    await user.click(
      within(toast.closest("li") ?? document.body).getByRole("button", {
        name: "Undo",
      })
    )
    expect(
      await details().findByRole("button", { name: "Calder Valley" })
    ).toBeVisible()
  })

  it("takes a section out of its pipeline", async () => {
    const user = await renderScreen()
    act(() => useStudio.getState().selectSection("s-0140"))
    await change(user, /^Change the pipeline of/, "Not in a pipeline")
    expect(await screen.findByText(/is in no pipeline now/)).toBeVisible()
    expect(details().getByText("In no pipeline")).toBeVisible()
  })

  it("moves several selected sections at once", async () => {
    const user = await renderScreen()
    act(() => useStudio.getState().select(["s-0140", "s-0141"]))
    await openDetails(user)
    await change(user, /^Change the pipeline of 2 sections/, "Tolland")
    expect(
      await screen.findByText("Moved 2 sections to Tolland.")
    ).toBeVisible()
    // Both in it now: the row names the one pipeline they share.
    expect(details().getByText("Tolland")).toBeVisible()
  })

  const startNew = async (
    user: ReturnType<typeof userEvent.setup>,
    typed: string
  ) => {
    act(() => useStudio.getState().select(["s-0900", "s-0901"]))
    await openDetails(user)
    await user.click(
      details().getByRole("button", {
        name: /^Change the pipeline of 2 sections/,
      })
    )
    if (typed)
      await user.type(
        await screen.findByRole("searchbox", {
          name: "Pipeline of 2 sections",
        }),
        typed
      )
    await user.click(
      await screen.findByRole("button", { name: /^New pipeline/ })
    )
    return within(await screen.findByRole("dialog", { name: "New pipeline" }))
  }

  it("asks what a new pipeline of the selected sections is, makes it and opens it", async () => {
    const user = await renderScreen()
    const dialog = await startNew(user, "Quill spur")
    expect(dialog.getByRole("textbox", { name: "Name" })).toHaveValue(
      "Quill spur"
    )
    await user.type(
      dialog.getByRole("combobox", { name: "Owner" }),
      "Quill Gas Co."
    )
    await user.click(dialog.getByRole("combobox", { name: "Status" }))
    await user.click(await screen.findByRole("option", { name: "Proposed" }))
    await user.click(dialog.getByRole("button", { name: "Create pipeline" }))
    const toast = await screen.findByText(
      "Made the pipeline Quill spur of 2 sections."
    )
    expect(list().getByRole("button", { name: /^Quill spur,/ })).toBeVisible()
    expect(
      details().getByRole("button", { name: /^Owner: Quill Gas Co\./ })
    ).toBeVisible()
    expect(details().getByText("Proposed")).toBeVisible()
    await user.click(
      within(toast.closest("li") ?? document.body).getByRole("button", {
        name: "Undo",
      })
    )
    await waitFor(() =>
      expect(list().queryByRole("button", { name: /^Quill spur,/ })).toBeNull()
    )
    expect(details().getByText("2 sections")).toBeVisible()
  })

  it("makes nothing when the new pipeline is cancelled", async () => {
    const user = await renderScreen()
    const dialog = await startNew(user, "")
    await user.click(dialog.getByRole("button", { name: "Cancel" }))
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    expect(details().getByText("2 sections")).toBeVisible()
  })

  it("sets a fact on every selected section at once", async () => {
    const user = await renderScreen()
    act(() => useStudio.getState().select(["s-0140", "s-0141"]))
    await openDetails(user)
    await user.click(details().getByRole("button", { name: /^Diameter:/ }))
    const field = details().getByRole("spinbutton", { name: "Diameter" })
    await user.clear(field)
    await user.type(field, "20")
    await user.click(
      details().getByRole("button", { name: "Save on 2 sections" })
    )
    expect(await screen.findByText("Set Diameter on 2 sections.")).toBeVisible()
    expect(
      details().getByRole("button", { name: /^Diameter: 20 in/ })
    ).toBeVisible()
  })

  it("lists the selected sections, and a press on one keeps the selection", async () => {
    const user = await renderScreen()
    act(() => useStudio.getState().select(["s-0140", "s-0141"]))
    await openDetails(user)
    const group = within(
      details().getByRole("region", { name: "All 2 sections" })
    )
    const names = group.getAllByRole("button", { name: /^Zoom to/ })
    expect(names).toHaveLength(2)
    await user.click(names[0])
    expect(useStudio.getState().fit).not.toBeNull()
    expect(useStudio.getState().selection.size).toBe(2)
  })
})
