import { act, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it } from "vitest"

import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
} from "@/components/ui/context-menu"

import { openFromKeyboard } from "./add-to-agent"

/** A row a person can Tab to, with a menu, as the list's rows are. */
function renderFocusableRow() {
  render(
    <ContextMenu>
      <ContextMenuTrigger
        render={<div role="option" aria-selected={false} tabIndex={0} />}
        onKeyDown={openFromKeyboard}
      >
        Target
      </ContextMenuTrigger>
      <ContextMenuContent>
        <ContextMenuItem>Ask the Agent</ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  )
}

describe("the menu from the keyboard", () => {
  // A Mac keyboard has no menu key, so Shift+F10, the other key every
  // desktop gives the context menu, must open it on a focused row.
  it("opens on Shift+F10 on a focused row", async () => {
    const user = userEvent.setup()
    await act(async () => renderFocusableRow())
    await user.tab()
    expect(screen.getByRole("option", { name: "Target" })).toHaveFocus()
    await user.keyboard("{Shift>}{F10}{/Shift}")
    expect(
      await screen.findByRole("menuitem", { name: "Ask the Agent" })
    ).toBeInTheDocument()
  })

  it("leaves Shift with other keys alone", async () => {
    const user = userEvent.setup()
    await act(async () => renderFocusableRow())
    await user.tab()
    await user.keyboard("{Shift>}{F9}{/Shift}{F10}")
    expect(screen.queryByRole("menu")).not.toBeInTheDocument()
  })
})
