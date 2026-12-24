import { act, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it } from "vitest"

import { TooltipProvider } from "@/components/ui/tooltip"

import { focusQuietly } from "@/lib/quiet-focus"

import { Icon } from "./icons/icon"
import { IconButton } from "./icon-button"

describe("IconButton", () => {
  it("is named by its tooltip, shown when pointed at", async () => {
    const user = userEvent.setup()
    render(
      <TooltipProvider delay={0}>
        <IconButton label="Search a place">
          <Icon name="search" />
        </IconButton>
      </TooltipProvider>
    )
    await user.hover(screen.getByRole("button", { name: "Search a place" }))
    // The name shows as words only in the popup.
    expect(await screen.findByText("Search a place")).toBeVisible()
  })

  it("shows its name on keyboard focus, but not when focus is handed back quietly", async () => {
    const user = userEvent.setup()
    render(
      <TooltipProvider delay={0}>
        <button>Before</button>
        <IconButton label="Search a place">
          <Icon name="search" />
        </IconButton>
      </TooltipProvider>
    )
    const button = screen.getByRole("button", { name: "Search a place" })
    await user.tab()
    act(() => focusQuietly(button))
    expect(button).toHaveFocus()
    expect(screen.queryByText("Search a place")).toBeNull()
    await user.tab({ shift: true })
    await user.tab()
    expect(button).toHaveFocus()
    expect(await screen.findByText("Search a place")).toBeVisible()
  })
})
