import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn } from "storybook/test"

import { FilterField } from "./filter-field"

/** One part of a filter row that opens a menu (Figma FilterField, `13:723`). */
const meta = {
  title: "Studio/Table/FilterField",
  component: FilterField,
  args: { children: "is any of", onClick: fn() },
} satisfies Meta<typeof FilterField>

export default meta
type Story = StoryObj<typeof meta>

/** A comparison or values: words and a chevron. */
export const Default: Story = {
  play: async ({ canvas, args, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: "is any of" }))
    await expect(args.onClick).toHaveBeenCalled()
  },
}

/** The fact: its type badge first. */
export const Fact: Story = { args: { children: "Owner", badge: "text" } }

/** Values not chosen yet: a white box with its prompt (FilterRow, not finished). */
export const Empty: Story = { args: { children: "Choose", empty: true } }
