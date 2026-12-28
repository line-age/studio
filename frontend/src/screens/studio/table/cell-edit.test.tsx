import { act, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { Toaster } from "@/components/ui/sonner"
import { testNetwork } from "@/test/network"

import { StudioScreen } from "../studio-screen"
import { useCamera, useStudio } from "../studio-store"

vi.mock("@/data/load-network", async (original) => ({
  ...(await original<typeof import("@/data/load-network")>()),
  loadNetwork: () => Promise.resolve(testNetwork()),
}))
vi.mock("../map/map-area", () => ({ MapArea: () => null }))

async function openTable() {
  const user = userEvent.setup()
  await act(async () => {
    render(
      <>
        <StudioScreen />
        <Toaster />
      </>
    )
  })
  await user.click(screen.getByRole("button", { name: "Table" }))
  return { user, table: within(screen.getByRole("region", { name: "Table" })) }
}

/** The row of a section, by its name. */
const rowOf = (table: ReturnType<typeof within>, name: string) =>
  within(
    table
      .getByRole("button", { name: `Go to ${name} on the map` })
      .closest("tr") ?? document.body
  )

beforeEach(() => {
  localStorage.clear()
  window.history.replaceState(null, "", "/")
  useStudio.setState(useStudio.getInitialState(), true)
  useCamera.setState(useCamera.getInitialState(), true)
})

// The whole screen renders for each: slow on a busy machine.
describe("editing a cell", { timeout: 30_000 }, () => {
  it("saves a typed value on Enter, and says the earlier value is kept when it replaced one", async () => {
    const { user, table } = await openTable()
    await user.click(
      rowOf(table, "Alder to Birch").getByRole("button", {
        name: "12 in, edit Diameter",
      })
    )
    // The same field Details edits Diameter in: the number, its unit beside.
    const box = table.getByRole("spinbutton", {
      name: "Diameter of Alder to Birch",
    })
    expect(box).toHaveValue(12)
    expect(
      table.getByRole("combobox", { name: "Unit of Diameter" })
    ).toHaveTextContent("in")
    await user.clear(box)
    await user.type(box, "14{Enter}")
    expect(
      rowOf(table, "Alder to Birch").getByRole("button", {
        name: "14 in, edit Diameter",
      })
    ).toBeVisible()
    expect(
      await screen.findByText("Updated Diameter on Alder to Birch.")
    ).toBeVisible()
    expect(
      screen.getByText("Replaced 12 in with 14 in. The earlier value is kept.")
    ).toBeVisible()
  })

  it("adds a value to an Unknown fact, with Undo", async () => {
    const { user, table } = await openTable()
    await user.click(
      rowOf(table, "Dale to Elm").getByRole("button", {
        name: "Unknown, edit Owner",
      })
    )
    await user.type(
      // A name, with the names already used offered: a combobox.
      table.getByRole("combobox", { name: "Owner of Dale to Elm" }),
      "Elm Gas Co.{Enter}"
    )
    expect(rowOf(table, "Dale to Elm").getByText("Elm Gas Co.")).toBeVisible()
    const toast = await screen.findByText("Updated Owner on Dale to Elm.")
    await user.click(
      within(toast.closest("li") ?? document.body).getByRole("button", {
        name: "Undo",
      })
    )
    expect(
      rowOf(table, "Dale to Elm").getByRole("button", {
        name: "Unknown, edit Owner",
      })
    ).toBeVisible()
  })

  it("puts the value back on Esc", async () => {
    const { user, table } = await openTable()
    await user.click(
      rowOf(table, "Alder to Birch").getByRole("button", {
        name: "12 in, edit Diameter",
      })
    )
    await user.type(
      table.getByRole("spinbutton", { name: "Diameter of Alder to Birch" }),
      "0{Escape}"
    )
    expect(table.queryByRole("spinbutton")).toBeNull()
    expect(
      rowOf(table, "Alder to Birch").getByRole("button", {
        name: "12 in, edit Diameter",
      })
    ).toBeVisible()
  })

  it("saves a bare number in the network's usual unit, as Details does", async () => {
    const { user, table } = await openTable()
    await user.click(
      rowOf(table, "Dale to Elm").getByRole("button", {
        name: /, edit Diameter$/,
      })
    )
    const box = table.getByRole("spinbutton", {
      name: "Diameter of Dale to Elm",
    })
    await user.clear(box)
    await user.type(box, "50{Enter}")
    expect(table.queryByRole("alert")).toBeNull()
    expect(
      await rowOf(table, "Dale to Elm").findByRole("button", {
        name: "50 in, edit Diameter",
      })
    ).toBeVisible()
  })

  it("saves in the unit chosen beside the number", async () => {
    const { user, table } = await openTable()
    await user.click(
      rowOf(table, "Alder to Birch").getByRole("button", {
        name: "12 in, edit Diameter",
      })
    )
    const box = table.getByRole("spinbutton", {
      name: "Diameter of Alder to Birch",
    })
    await user.click(table.getByRole("combobox", { name: "Unit of Diameter" }))
    await user.click(await screen.findByRole("option", { name: "mm" }))
    // Choosing the unit keeps the cell open, the number as it was.
    expect(box).toBeVisible()
    await user.clear(box)
    await user.type(box, "300{Enter}")
    expect(
      await rowOf(table, "Alder to Birch").findByRole("button", {
        name: "300 mm, edit Diameter",
      })
    ).toBeVisible()
  })

  it("asks for the year when a status is there already, then saves it", async () => {
    const { user, table } = await openTable()
    await user.click(
      rowOf(table, "Alder to Birch").getByRole("button", {
        name: "In operation, edit Status",
      })
    )
    const box = within(
      await screen.findByRole("dialog", { name: "Status of Alder to Birch" })
    )
    await user.click(box.getByRole("combobox", { name: "Status" }))
    await user.click(
      await screen.findByRole("option", { name: "Decommissioned" })
    )
    expect(box.getByText(/^Give the year it holds from/)).toBeVisible()
    expect(box.getByRole("button", { name: "Save" })).toBeDisabled()
    await user.type(box.getByRole("textbox", { name: "Since" }), "1999{Enter}")
    expect(
      await rowOf(table, "Alder to Birch").findByRole("button", {
        name: "Decommissioned, edit Status",
      })
    ).toBeVisible()
  })

  it("renames a section from the pencil in its name cell", async () => {
    const { user, table } = await openTable()
    await user.click(
      table.getByRole("button", { name: "Rename Alder to Birch" })
    )
    const field = table.getByRole("combobox", {
      name: "Name of Alder to Birch",
    })
    await user.clear(field)
    await user.type(field, "Alder bend{Enter}")
    expect(
      await table.findByRole("button", { name: "Go to Alder bend on the map" })
    ).toBeVisible()
  })

  it("says why a worked-out fact does not edit", async () => {
    const { user, table } = await openTable()
    await user.click(
      rowOf(table, "Alder to Birch").getByRole("button", {
        name: "1931, why it does not edit",
      })
    )
    expect(
      await screen.findByText(
        "First seen is worked out from the maps that show the section."
      )
    ).toBeVisible()
  })

  it("moves a section to another pipeline from its cell, with Undo", async () => {
    const { user, table } = await openTable()
    await user.click(
      rowOf(table, "Alder to Birch").getByRole("button", {
        name: "North line, change the pipeline",
      })
    )
    const choices = within(await screen.findByRole("list", { name: "Choices" }))
    await user.click(choices.getByRole("button", { name: "South line" }))
    expect(
      rowOf(table, "Alder to Birch").getByRole("button", {
        name: "South line, change the pipeline",
      })
    ).toBeVisible()
    const toast = await screen.findByText("Moved Alder to Birch to South line.")
    await user.click(
      within(toast.closest("li") ?? document.body).getByRole("button", {
        name: "Undo",
      })
    )
    expect(
      await rowOf(table, "Alder to Birch").findByRole("button", {
        name: "North line, change the pipeline",
      })
    ).toBeVisible()
    await waitFor(() => expect(toast).not.toBeInTheDocument())
  })
})
