import type { Meta, StoryObj } from "@storybook/react-vite"
import type { ComponentProps } from "react"
import { expect, fn } from "storybook/test"

import { controlled } from "@/test/controlled"

import { RadioGroup, RadioGroupItem } from "./radio-group"

/** shadcn's Radio Group, base-nova (Figma `Radio` `80:327`, `RadioItem` `80:349`). */
const meta = {
  title: "Inputs/RadioGroup",
  component: RadioGroup,
  args: { value: "solid", onValueChange: fn(), "aria-label": "Line style" },
  decorators: [
    // Controlled: a choice stays.
    controlled<ComponentProps<typeof RadioGroup>>(
      "onValueChange",
      (_current, value: unknown) => ({ value })
    ),
  ],
  render: (args) => (
    <RadioGroup {...args}>
      {["Solid", "Dotted", "Dashed"].map((word) => (
        <label key={word} className="flex items-center gap-2 type-ui-sm">
          <RadioGroupItem value={word.toLowerCase()} />
          {word}
        </label>
      ))}
    </RadioGroup>
  ),
} satisfies Meta<typeof RadioGroup>

export default meta
type Story = StoryObj<typeof meta>

/** One chosen. */
export const Default: Story = {}

/** A click chooses another and reports it. */
export const Choosing: Story = {
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(canvas.getByText("Dotted"))
    await expect(canvas.getByRole("radio", { name: "Dotted" })).toBeChecked()
    await expect(canvas.getByRole("radio", { name: "Solid" })).not.toBeChecked()
    await expect(args.onValueChange).toHaveBeenCalled()
  },
}

/** Arrow keys move the choice. */
export const Keyboard: Story = {
  play: async ({ canvas, userEvent }) => {
    await userEvent.tab()
    await expect(canvas.getByRole("radio", { name: "Solid" })).toHaveFocus()
    await userEvent.keyboard("{ArrowDown}")
    await expect(canvas.getByRole("radio", { name: "Dotted" })).toBeChecked()
  },
}

/** Disabled: nothing can be chosen. */
export const Disabled: Story = {
  args: { disabled: true },
}
