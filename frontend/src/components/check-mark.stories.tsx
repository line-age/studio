import type { Meta, StoryObj } from "@storybook/react-vite"
import type { ComponentProps } from "react"
import { expect, fn } from "storybook/test"

import { controlled } from "@/test/controlled"

import { CheckMark } from "./check-mark"

/**
 * The look of a Checkbox without the control (Figma `Checkbox`, `58:206`).
 * A row's tick; with `onChange` a real box of its own.
 */
const meta = {
  title: "Parts/CheckMark",
  component: CheckMark,
  args: { value: "unchecked" },
} satisfies Meta<typeof CheckMark>

export default meta
type Story = StoryObj<typeof meta>

/** The three looks: none, all and some of a row's sections. */
export const EveryValue: Story = {
  name: "Every value",
  render: () => (
    <div className="flex items-center gap-3">
      <CheckMark value="unchecked" />
      <CheckMark value="checked" />
      <CheckMark value="indeterminate" />
    </div>
  ),
}

/** A real box: clicked, it reports and shows the tick. */
export const Clickable: Story = {
  args: {
    label: "Select Alder to Birch",
    onChange: fn(),
    tabIndex: 0,
  },
  decorators: [
    controlled<ComponentProps<typeof CheckMark>>("onChange", (current) => ({
      value: current.value === "checked" ? "unchecked" : "checked",
    })),
  ],
  play: async ({ canvas, userEvent, args }) => {
    const box = canvas.getByRole("checkbox", { name: "Select Alder to Birch" })
    await expect(box).not.toBeChecked()
    await userEvent.click(box)
    await expect(args.onChange).toHaveBeenCalledOnce()
    await expect(box).toBeChecked()
  },
}

/** Some of the row's sections selected: heard as mixed. */
export const Mixed: Story = {
  args: {
    value: "indeterminate",
    label: "Select Alder to Birch",
    onChange: fn(),
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("checkbox")).toHaveAttribute(
      "aria-checked",
      "mixed"
    )
  },
}
