import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn } from "storybook/test"

import { Textarea } from "./textarea"

/** shadcn's Textarea, base-nova. Grows with what is written in it. */
const meta = {
  title: "UI/Textarea",
  component: Textarea,
  args: { "aria-label": "Note", placeholder: "Add a note", onChange: fn() },
} satisfies Meta<typeof Textarea>

export default meta
type Story = StoryObj<typeof meta>

/** Empty, showing its placeholder. */
export const Empty: Story = {}

/** Several lines: the box grows to hold them. */
export const LongText: Story = {
  name: "Long text",
  args: {
    defaultValue:
      "Traced from the 1931 edition.\nThe line north of Birch is faint on the scan and may be a branch, not the main line.\nCheck the 1937 edition.",
  },
}

/** Typing reports each change. */
export const Typing: Story = {
  play: async ({ canvas, userEvent, args }) => {
    const box = canvas.getByRole("textbox", { name: "Note" })
    await userEvent.type(box, "Alder")
    await expect(box).toHaveValue("Alder")
    await expect(args.onChange).toHaveBeenCalled()
  },
}

/** A value that breaks a rule. */
export const Invalid: Story = {
  args: { defaultValue: "?", "aria-invalid": true },
}

/** Disabled. */
export const Disabled: Story = {
  args: { defaultValue: "Traced from the 1931 edition.", disabled: true },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("textbox", { name: "Note" })).toBeDisabled()
  },
}
