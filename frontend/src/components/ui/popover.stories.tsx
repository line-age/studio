import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, screen, waitFor } from "storybook/test"

import { Button } from "./button"
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "./popover"

/**
 * shadcn's Popover, base-nova (no Figma component yet: Figma open item 5).
 * Studio uses it for Local developer's account note and the pickers.
 */
const meta = {
  title: "Menus and pop-ups/Popover",
  component: Popover,
  parameters: { width: "fit" },
} satisfies Meta<typeof Popover>

export default meta
type Story = StoryObj<typeof meta>

function Example() {
  return (
    <Popover>
      <PopoverTrigger render={<Button variant="outline" />}>
        Local developer
      </PopoverTrigger>
      <PopoverContent align="start">
        <PopoverHeader>
          <PopoverTitle>No sign-in here</PopoverTitle>
          <PopoverDescription>
            This Studio runs on your machine, so every change is made as the
            local developer.
          </PopoverDescription>
        </PopoverHeader>
      </PopoverContent>
    </Popover>
  )
}

/** Closed: the trigger alone. */
export const Closed: Story = { render: () => <Example /> }

/** A click opens it; Escape closes it and gives focus back. */
export const Open: Story = {
  render: () => <Example />,
  play: async ({ canvas, userEvent }) => {
    const trigger = canvas.getByRole("button", { name: "Local developer" })
    await userEvent.click(trigger)
    await waitFor(async () =>
      expect(await screen.findByText("No sign-in here")).toBeVisible()
    )
  },
}

/** Escape closes an open popover and focus goes back to the trigger. */
export const ClosedByEscape: Story = {
  name: "Closed by Escape",
  render: () => <Example />,
  play: async ({ canvas, userEvent }) => {
    const trigger = canvas.getByRole("button", { name: "Local developer" })
    await userEvent.click(trigger)
    await screen.findByText("No sign-in here")
    await userEvent.keyboard("{Escape}")
    // Gone, focus guards and all, before axe looks.
    await waitFor(() =>
      expect(screen.queryByText("No sign-in here")).not.toBeInTheDocument()
    )
    await waitFor(() => expect(trigger).toHaveFocus())
  },
}
