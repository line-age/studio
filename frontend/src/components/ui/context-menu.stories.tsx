import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn, screen, waitFor } from "storybook/test"

import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuGroup,
  ContextMenuItem,
  ContextMenuLabel,
  ContextMenuSeparator,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
  ContextMenuTrigger,
} from "./context-menu"

/**
 * shadcn's Context Menu, base-nova: Studio's one menu, the right click, the
 * same in the list and on the map (Figma section 20, `472:17474` for one
 * section, `472:17496` for several). Items carry no dots.
 */
const meta = {
  title: "Menus and pop-ups/ContextMenu",
  component: ContextMenu,
  args: { onOpenChange: fn() },
  parameters: { width: "panel-right" },
} satisfies Meta<typeof ContextMenu>

export default meta
type Story = StoryObj<typeof meta>

const edit = fn()

function Row({
  onOpenChange,
  children,
}: {
  onOpenChange?: () => void
  children: React.ReactNode
}) {
  return (
    <div className="pb-48">
      <ContextMenu onOpenChange={onOpenChange}>
        <ContextMenuTrigger className="block rounded-md border p-3 type-ui-sm">
          Harlow to Brecken
        </ContextMenuTrigger>
        <ContextMenuContent className="w-56">{children}</ContextMenuContent>
      </ContextMenu>
    </div>
  )
}

const ONE_SECTION = (
  <>
    <ContextMenuItem onClick={edit}>Edit</ContextMenuItem>
    <ContextMenuItem>Move to a pipeline</ContextMenuItem>
    <ContextMenuItem variant="destructive">
      Remove from North line
    </ContextMenuItem>
    <ContextMenuSeparator />
    <ContextMenuItem>Ask</ContextMenuItem>
  </>
)

/** Closed: the row a right click opens it on. */
export const Closed: Story = {
  render: (args) => <Row {...args}>{ONE_SECTION}</Row>,
}

/** One section in a pipeline: Edit, Move, Remove, then Ask. */
export const OneSection: Story = {
  name: "One section",
  render: (args) => <Row {...args}>{ONE_SECTION}</Row>,
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.pointer({
      keys: "[MouseRight]",
      target: canvas.getByText("Harlow to Brecken"),
    })
    await waitFor(async () =>
      expect(
        await screen.findByRole("menuitem", { name: "Move to a pipeline" })
      ).toBeVisible()
    )
    await expect(args.onOpenChange).toHaveBeenCalled()
  },
}

/** Choosing Edit calls it and closes the menu. */
export const ChooseEdit: Story = {
  name: "Choose Edit",
  render: (args) => <Row {...args}>{ONE_SECTION}</Row>,
  play: async ({ canvas, userEvent }) => {
    await userEvent.pointer({
      keys: "[MouseRight]",
      target: canvas.getByText("Harlow to Brecken"),
    })
    await userEvent.click(await screen.findByRole("menuitem", { name: "Edit" }))
    await expect(edit).toHaveBeenCalled()
    await waitFor(() =>
      expect(screen.queryByRole("menu")).not.toBeInTheDocument()
    )
  },
}

/** Several sections: a muted count, then what can be done to all of them. */
export const SeveralSections: Story = {
  name: "Several sections",
  render: (args) => (
    <Row {...args}>
      <ContextMenuGroup>
        <ContextMenuLabel>3 sections selected</ContextMenuLabel>
        <ContextMenuItem>Edit selected (3)</ContextMenuItem>
        <ContextMenuItem>Make pipeline</ContextMenuItem>
        <ContextMenuSub>
          <ContextMenuSubTrigger>Add to a pipeline</ContextMenuSubTrigger>
          <ContextMenuSubContent>
            <ContextMenuItem>North line</ContextMenuItem>
            <ContextMenuItem>Calder</ContextMenuItem>
          </ContextMenuSubContent>
        </ContextMenuSub>
      </ContextMenuGroup>
      <ContextMenuSeparator />
      <ContextMenuItem>Ask</ContextMenuItem>
    </Row>
  ),
  play: async ({ canvas, userEvent }) => {
    await userEvent.pointer({
      keys: "[MouseRight]",
      target: canvas.getByText("Harlow to Brecken"),
    })
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Add to a pipeline" })
    )
    await waitFor(async () =>
      expect(
        await screen.findByRole("menuitem", { name: "Calder" })
      ).toBeVisible()
    )
  },
}
