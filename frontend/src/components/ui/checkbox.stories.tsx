import type { Meta, StoryObj } from "@storybook/react-vite"
import type { ComponentProps } from "react"
import { expect, fn } from "storybook/test"

import { controlled } from "@/test/controlled"

import { Checkbox } from "./checkbox"

/** shadcn's Checkbox, base-nova (Figma `Checkbox`, `58:206`). */
const meta = {
  title: "Inputs/Checkbox",
  component: Checkbox,
  args: { "aria-label": "Alder", checked: false, onCheckedChange: fn() },
  decorators: [
    // Controlled: a tick stays.
    controlled<ComponentProps<typeof Checkbox>>(
      "onCheckedChange",
      (_current, checked: boolean) => ({ checked })
    ),
  ],
  parameters: { width: "fit" },
} satisfies Meta<typeof Checkbox>

export default meta
type Story = StoryObj<typeof meta>

/** Not ticked. */
export const Unchecked: Story = {}

/** Ticked. */
export const Checked: Story = {
  args: { checked: true },
}

/** A click ticks it and reports it. */
export const Ticking: Story = {
  play: async ({ canvas, userEvent, args }) => {
    const box = canvas.getByRole("checkbox", { name: "Alder" })
    await userEvent.click(box)
    await expect(box).toBeChecked()
    await expect(args.onCheckedChange).toHaveBeenCalledOnce()
  },
}

/** Keyboard focus shows the ring; Space ticks. */
export const Focused: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.tab()
    const box = canvas.getByRole("checkbox", { name: "Alder" })
    await expect(box).toHaveFocus()
    await userEvent.keyboard(" ")
    await expect(box).toBeChecked()
  },
}

/** Marked invalid. */
export const Invalid: Story = {
  args: { "aria-invalid": true },
}

/** Disabled, ticked and not. */
export const Disabled: Story = {
  render: (args) => (
    <div className="flex gap-3">
      <Checkbox {...args} aria-label="Alder" disabled />
      <Checkbox {...args} aria-label="Birch" checked disabled />
    </div>
  ),
}

/** With a label beside it, as the filters use it. */
export const WithLabel: Story = {
  name: "With label",
  render: (args) => (
    <label className="flex items-center gap-2 type-ui-sm">
      <Checkbox {...args} aria-label={undefined} />
      Alder
    </label>
  ),
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByText("Alder"))
    await expect(canvas.getByRole("checkbox", { name: "Alder" })).toBeChecked()
  },
}

/** Some: a group with part of its sections selected. */
export const Some: Story = {
  args: { indeterminate: true },
  play: async ({ canvas }) => {
    await expect(
      canvas.getByRole("checkbox", { name: "Alder" })
    ).toHaveAttribute("aria-checked", "mixed")
  },
}
