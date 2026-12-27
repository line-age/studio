import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn, waitFor } from "storybook/test"

import { Input } from "./input"

/** shadcn's Input, base-nova (Figma `Input`, `58:187`). */
const meta = {
  title: "Inputs/Input",
  component: Input,
  args: {
    "aria-label": "Owner",
    placeholder: "Owner",
    onChange: fn(),
  },
} satisfies Meta<typeof Input>

export default meta
type Story = StoryObj<typeof meta>

/** Empty, showing its placeholder. */
export const Empty: Story = {}

/** With a value. */
export const Filled: Story = {
  args: { defaultValue: "Alder Gas Co." },
}

/** Typing reports each change. */
export const Typing: Story = {
  play: async ({ canvas, userEvent, args }) => {
    const box = canvas.getByRole("textbox", { name: "Owner" })
    await userEvent.type(box, "Birch")
    await expect(box).toHaveValue("Birch")
    await expect(args.onChange).toHaveBeenCalledTimes(5)
  },
}

/** Focused: white, with a blue edge. */
export const Focused: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.tab()
    const box = canvas.getByRole("textbox", { name: "Owner" })
    await expect(box).toHaveFocus()
    await waitFor(() =>
      expect(getComputedStyle(box).borderTopColor).toBe("rgb(36, 99, 223)")
    )
  },
}

/** A value that breaks a rule: red edge on white. */
export const Invalid: Story = {
  args: { defaultValue: "20", "aria-invalid": true },
}

/** Disabled: faded, takes no typing. */
export const Disabled: Story = {
  args: { defaultValue: "Alder Gas Co.", disabled: true },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("textbox", { name: "Owner" })).toBeDisabled()
  },
}

/** A value longer than the box scrolls inside it. */
export const LongText: Story = {
  name: "Long text",
  args: {
    defaultValue:
      "Alder and Birch Interstate Natural Gas Transmission Company of the Plains",
  },
}
