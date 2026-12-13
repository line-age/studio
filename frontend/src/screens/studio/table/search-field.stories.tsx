import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn } from "storybook/test"

import { controlled } from "@/test/controlled"

import { SearchField } from "./search-field"

type Args = Parameters<typeof SearchField>[0]

/** The table's search (Figma SearchField, `13:1029`). */
const meta = {
  title: "Studio/Table/SearchField",
  component: SearchField,
  decorators: [controlled<Args>("onChange", (_, value: string) => ({ value }))],
  args: { value: "", onChange: fn(), onClose: fn() },
} satisfies Meta<typeof SearchField>

export default meta
type Story = StoryObj<typeof meta>

/** Just opened: empty, the cursor in it. */
export const Empty: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("searchbox")).toHaveFocus()
  },
}

/** Typed into: the words narrow the rows; Esc closes it. */
export const Searching: Story = {
  play: async ({ canvas, args, userEvent }) => {
    await userEvent.type(canvas.getByRole("searchbox"), "castell")
    await expect(canvas.getByRole("searchbox")).toHaveValue("castell")
    await userEvent.keyboard("{Escape}")
    await expect(args.onClose).toHaveBeenCalled()
  },
}
