import { act, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { AddToAgentMenu, type EditTarget } from "./add-to-agent"
import { LeftPanelContext } from "./left-panel-context"

function renderMenu(
  items: Parameters<typeof AddToAgentMenu>[0]["items"],
  edit?: EditTarget
) {
  render(
    <LeftPanelContext
      value={{
        panel: "pipelines",
        open: true,
        openPanel: () => {},
        togglePanel: () => {},
        toggleOpen: () => {},
        shown: true,
        rightShown: true,
        keep: () => {},
      }}
    >
      <AddToAgentMenu items={items} edit={edit}>
        <div>Target</div>
      </AddToAgentMenu>
    </LeftPanelContext>
  )
}

async function openMenu() {
  const user = userEvent.setup()
  await user.pointer({
    keys: "[MouseRight]",
    target: screen.getByText("Target"),
  })
  return user
}

describe("Ask, in the right-click menu", () => {
  it("opens no menu when there is nothing to add", async () => {
    const user = userEvent.setup()
    await act(async () => renderMenu([]))
    await user.pointer({
      keys: "[MouseRight]",
      target: screen.getByText("Target"),
    })
    expect(screen.queryByRole("menu")).not.toBeInTheDocument()
  })

  it("offers the items when there are some", async () => {
    const user = userEvent.setup()
    await act(async () =>
      renderMenu([{ pipelineId: "p-1", sectionIds: "all" }])
    )
    await user.pointer({
      keys: "[MouseRight]",
      target: screen.getByText("Target"),
    })
    expect(
      await screen.findByRole("menuitem", { name: "Ask" })
    ).toBeInTheDocument()
  })
})

describe("the Edit items on a section row", () => {
  it("offers only Edit and Ask when the row is on its own", async () => {
    await act(async () =>
      renderMenu([], {
        name: "Alder to Birch",
        onEditOne: vi.fn(),
        count: 1,
        onEditAll: vi.fn(),
      })
    )
    await openMenu()
    expect(
      await screen
        .findAllByRole("menuitem")
        .then((items) => items.map((i) => i.textContent))
    ).toEqual(["Edit", "Ask"])
    expect(screen.queryByText(/sections selected/)).not.toBeInTheDocument()
  })

  it("adds Edit selected, with a count and a header, when more rows are ticked", async () => {
    const onEditOne = vi.fn()
    const onEditAll = vi.fn()
    await act(async () =>
      renderMenu([], {
        name: "Alder to Birch",
        onEditOne,
        count: 2,
        onEditAll,
      })
    )
    const user = await openMenu()
    expect(screen.getByText("2 sections selected")).toBeInTheDocument()
    expect(
      await screen
        .findAllByRole("menuitem")
        .then((items) => items.map((i) => i.textContent))
    ).toEqual(["Edit", "Edit selected (2)", "Ask"])

    await user.click(
      screen.getByRole("menuitem", { name: "Edit selected (2)" })
    )
    expect(onEditAll).toHaveBeenCalled()
    expect(onEditOne).not.toHaveBeenCalled()
  })
})

/** A row a person can Tab to, as the list's and the tree's rows are. */
function renderFocusableRow() {
  render(
    <LeftPanelContext
      value={{
        panel: "pipelines",
        open: true,
        openPanel: () => {},
        togglePanel: () => {},
        toggleOpen: () => {},
        shown: true,
        rightShown: true,
        keep: () => {},
      }}
    >
      <AddToAgentMenu items={[{ pipelineId: "p-1", sectionIds: "all" }]}>
        <div role="option" aria-selected={false} tabIndex={0}>
          Target
        </div>
      </AddToAgentMenu>
    </LeftPanelContext>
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
      await screen.findByRole("menuitem", { name: "Ask" })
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
