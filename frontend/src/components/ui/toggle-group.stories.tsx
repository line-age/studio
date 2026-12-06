import type { Meta, StoryObj } from "@storybook/react-vite"
import type { ComponentProps } from "react"
import { expect, fn } from "storybook/test"

import { Icon } from "@/components/icons/icon"
import { controlled } from "@/test/controlled"

import { ToggleGroup, ToggleGroupItem } from "./toggle-group"

/**
 * shadcn's Toggle Group, base-nova (Figma `ToolPalette`, `81:518`). One tool
 * in hand at a time.
 */
const meta = {
  title: "UI/ToggleGroup",
  component: ToggleGroup,
  args: { value: ["select"], onValueChange: fn(), "aria-label": "Tools" },
  decorators: [
    // Controlled: the tool chosen stays.
    controlled<ComponentProps<typeof ToggleGroup>>(
      "onValueChange",
      (_current, value: string[]) => ({ value })
    ),
  ],
  render: (args) => (
    <ToggleGroup {...args}>
      <ToggleGroupItem value="select" aria-label="Select">
        <Icon name="tool-select" />
      </ToggleGroupItem>
      <ToggleGroupItem value="lasso" aria-label="Lasso">
        <Icon name="tool-lasso" />
      </ToggleGroupItem>
      <ToggleGroupItem value="split" aria-label="Split">
        <Icon name="tool-split" />
      </ToggleGroupItem>
    </ToggleGroup>
  ),
  parameters: { width: "fit" },
} satisfies Meta<typeof ToggleGroup>

export default meta
type Story = StoryObj<typeof meta>

/** One tool pressed. */
export const Default: Story = {}

/** A click on another tool presses it and lets the first go. */
export const Choosing: Story = {
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Lasso" }))
    await expect(canvas.getByRole("button", { name: "Lasso" })).toHaveAttribute(
      "aria-pressed",
      "true"
    )
    await expect(
      canvas.getByRole("button", { name: "Select" })
    ).toHaveAttribute("aria-pressed", "false")
    await expect(args.onValueChange).toHaveBeenCalled()
  },
}

/** Outline, joined with no gap between the items. */
export const OutlineJoined: Story = {
  name: "Outline, joined",
  args: { variant: "outline", spacing: 0 },
}

/** With words, small, as the list's switch uses it. */
export const WithText: Story = {
  name: "With text",
  // Token question for Figma: pressed `primary` on `primary-subtle` at the
  // small size's 12.8px is under AA 4.5:1.
  parameters: { a11y: { test: "todo" } },
  args: { value: ["all"], size: "sm", "aria-label": "Show" },
  render: (args) => (
    <ToggleGroup {...args}>
      <ToggleGroupItem value="all">All</ToggleGroupItem>
      <ToggleGroupItem value="pipelines">Pipelines</ToggleGroupItem>
      <ToggleGroupItem value="unplaced">Unplaced</ToggleGroupItem>
    </ToggleGroup>
  ),
}

/** Vertical. */
export const Vertical: Story = {
  args: { orientation: "vertical" },
}

/** Disabled: nothing can be pressed. */
export const Disabled: Story = {
  args: { disabled: true },
}
