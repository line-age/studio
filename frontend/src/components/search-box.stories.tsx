import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn } from "storybook/test"

import { controlled } from "@/test/controlled"

import { SearchBox } from "./search-box"

/** The one box for finding something: in the list, the table, a picker, on the map. */
const meta = {
  title: "Inputs/SearchBox",
  component: SearchBox,
  args: {
    "aria-label": "Search facts",
    placeholder: "Search facts",
    value: "",
    onChange: fn(),
  },
  decorators: [
    controlled("onChange", (_args, event: { target: { value: string } }) => ({
      value: event.target.value,
    })),
  ],
} satisfies Meta<typeof SearchBox>

export default meta
type Story = StoryObj<typeof meta>

/** Nothing typed: what it searches, in grey. */
export const Empty: Story = {}

/** Typed in: what is typed shows, the magnifier stays. */
export const Typed: Story = {
  play: async ({ canvas, userEvent }) => {
    const box = canvas.getByRole("searchbox", { name: "Search facts" })
    await userEvent.type(box, "Owner")
    await expect(box).toHaveValue("Owner")
  },
}

/** Pressed on the magnifier: the cursor goes in the box. */
export const PressedOnTheIcon: Story = {
  name: "Pressed on the icon",
  play: async ({ canvas, canvasElement, userEvent }) => {
    const icon = canvasElement.querySelector("svg")
    if (!icon) throw new Error("No magnifier")
    await userEvent.click(icon)
    await expect(canvas.getByRole("searchbox")).toHaveFocus()
  },
}

/** One that can be put away has a ×. */
export const CanClose: Story = {
  args: { onClose: fn() },
  play: async ({ canvas, args, userEvent }) => {
    await userEvent.click(
      canvas.getByRole("button", { name: "Close the search" })
    )
    await expect(args.onClose).toHaveBeenCalledOnce()
  },
}

/** Cannot search now: half strength, takes no words. */
export const Disabled: Story = { args: { disabled: true } }
