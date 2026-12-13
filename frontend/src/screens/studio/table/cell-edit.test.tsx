import { act, render, screen, within } from "@testing-library/react"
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
    const box = table.getByRole("textbox", {
      name: "Diameter of Alder to Birch",
    })
    expect(box).toHaveValue("12 in")
    await user.clear(box)
    await user.type(box, "14 in{Enter}")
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
      table.getByRole("textbox", { name: "Owner of Dale to Elm" }),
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
      table.getByRole("textbox", { name: "Diameter of Alder to Birch" }),
      "0{Escape}"
    )
    expect(table.queryByRole("textbox")).toBeNull()
    expect(
      rowOf(table, "Alder to Birch").getByRole("button", {
        name: "12 in, edit Diameter",
      })
    ).toBeVisible()
  })

  it("refuses a value the rules do not take, saying why", async () => {
    const { user, table } = await openTable()
    await user.click(
      rowOf(table, "Alder to Birch").getByRole("button", {
        name: "12 in, edit Diameter",
      })
    )
    const box = table.getByRole("textbox", {
      name: "Diameter of Alder to Birch",
    })
    await user.clear(box)
    await user.type(box, "14{Enter}")
    expect(table.getByRole("alert")).toHaveTextContent(
      "Not valid. Give the unit: in or mm."
    )
    expect(box).toBeVisible()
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
  })
})
