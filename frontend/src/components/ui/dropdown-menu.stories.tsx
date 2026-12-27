import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn, screen, waitFor } from "storybook/test"

import { Icon } from "@/components/icons/icon"

import { Button } from "./button"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "./dropdown-menu"

/**
 * shadcn's Dropdown Menu, base-nova (no Figma component yet: Figma open
 * item 5). Studio's Help button and the account menu are built on it. Items
 * carry no dots (frontend AGENTS.md).
 */
const meta = {
  title: "Menus and pop-ups/DropdownMenu",
  component: DropdownMenu,
  args: { onOpenChange: fn() },
  parameters: { width: "fit" },
} satisfies Meta<typeof DropdownMenu>

export default meta
type Story = StoryObj<typeof meta>

const help = fn()

function HelpMenu(props: { onOpenChange?: () => void }) {
  return (
    <div className="pb-36">
      <DropdownMenu {...props}>
        <DropdownMenuTrigger render={<Button variant="outline" />}>
          <Icon name="help" data-icon="inline-start" />
          Help
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          <DropdownMenuItem onClick={help}>
            <Icon name="tour" />
            Take the tour
          </DropdownMenuItem>
          <DropdownMenuItem>
            <Icon name="ask" />
            Ask the Agent
            <DropdownMenuShortcut>A</DropdownMenuShortcut>
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem>Help topics</DropdownMenuItem>
          <DropdownMenuItem disabled>Export</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}

/** Closed: the trigger alone. */
export const Closed: Story = { render: (args) => <HelpMenu {...args} /> }

/** A click opens the items; one is disabled until its feature exists. */
export const Open: Story = {
  render: (args) => <HelpMenu {...args} />,
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Help" }))
    await waitFor(async () =>
      expect(
        await screen.findByRole("menuitem", { name: "Take the tour" })
      ).toBeVisible()
    )
    await expect(
      screen.getByRole("menuitem", { name: "Export" })
    ).toHaveAttribute("aria-disabled", "true")
    await expect(args.onOpenChange).toHaveBeenCalled()
  },
}

/** Choosing an item calls it and closes the menu. */
export const ChooseItem: Story = {
  name: "Choose an item",
  render: (args) => <HelpMenu {...args} />,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Help" }))
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Take the tour" })
    )
    await expect(help).toHaveBeenCalled()
    await waitFor(() =>
      expect(screen.queryByRole("menu")).not.toBeInTheDocument()
    )
  },
}

/** Grouped items with a label, ticked boxes, a radio choice and a submenu. */
export const Everything: Story = {
  render: () => (
    <div className="pb-80">
      <DropdownMenu defaultOpen>
        <DropdownMenuTrigger render={<Button variant="outline" />}>
          View
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-56">
          <DropdownMenuGroup>
            <DropdownMenuLabel>On the map</DropdownMenuLabel>
            <DropdownMenuCheckboxItem defaultChecked>
              Proposed by a tool
            </DropdownMenuCheckboxItem>
            <DropdownMenuCheckboxItem>
              Left out by the filters
            </DropdownMenuCheckboxItem>
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuGroup>
            <DropdownMenuLabel>Show</DropdownMenuLabel>
            <DropdownMenuRadioGroup defaultValue="all">
              <DropdownMenuRadioItem value="all">All</DropdownMenuRadioItem>
              <DropdownMenuRadioItem value="pipelines">
                Pipelines
              </DropdownMenuRadioItem>
              <DropdownMenuRadioItem value="unplaced">
                Unplaced
              </DropdownMenuRadioItem>
            </DropdownMenuRadioGroup>
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuSub>
            <DropdownMenuSubTrigger>Move to a pipeline</DropdownMenuSubTrigger>
            <DropdownMenuSubContent>
              <DropdownMenuItem>North line</DropdownMenuItem>
              <DropdownMenuItem>Calder</DropdownMenuItem>
            </DropdownMenuSubContent>
          </DropdownMenuSub>
          <DropdownMenuItem variant="destructive">
            Remove from the pipeline
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  ),
  play: async () => {
    await expect(
      await screen.findByRole("menuitemcheckbox", {
        name: "Proposed by a tool",
      })
    ).toHaveAttribute("aria-checked", "true")
    await expect(
      screen.getByRole("menuitemradio", { name: "All" })
    ).toHaveAttribute("aria-checked", "true")
  },
}
