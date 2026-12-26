import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn, within, waitFor } from "storybook/test"

import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
} from "@/components/ui/context-menu"

import { MoreButton } from "./more-button"
import { TreeItem } from "./tree-item"

/**
 * The ⋮ at a row's right that opens its menu, as a right-click does (Figma:
 * the `more` IconButton of `TreeItem` `61:223` and ListRow `651:28422`).
 * Hidden until the row is hovered or focused; always shown on touch.
 */
const meta = {
  title: "Parts/MoreButton",
  component: MoreButton,
  args: { label: "More for Alder to Birch" },
  render: (args) => (
    <ContextMenu>
      <ContextMenuTrigger
        render={
          <TreeItem
            tabIndex={0}
            name="Alder to Birch"
            code="S-0149"
            trailing="2/3 cited"
            expanded={false}
            onToggle={fn()}
            toggleLabel="Claims of Alder to Birch"
            more={args.label}
          />
        }
      />
      <ContextMenuContent>
        <ContextMenuItem>Edit</ContextMenuItem>
        <ContextMenuItem>Ask</ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  ),
} satisfies Meta<typeof MoreButton>

export default meta
type Story = StoryObj<typeof meta>

/** At rest: not seen, and it takes no room from the row. */
export const AtRest: Story = {
  name: "At rest",
  play: async ({ canvas }) => {
    await expect(
      canvas.queryByRole("button", { name: "More for Alder to Birch" })
    ).toBeNull()
  },
}

/** The row in focus shows its ⋮ (as on hover), and a click opens its menu. */
export const Opens: Story = {
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.tab()
    const more = canvas.getByRole("button", { name: "More for Alder to Birch" })
    await expect(more).toHaveAttribute("aria-haspopup", "menu")
    await userEvent.click(more)
    const body = within(canvasElement.ownerDocument.body)
    await waitFor(() =>
      expect(body.getByRole("menuitem", { name: "Edit" })).toBeVisible()
    )
  },
}
