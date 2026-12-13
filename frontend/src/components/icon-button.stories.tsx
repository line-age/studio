import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn } from "storybook/test"

import { Icon } from "@/components/icons/icon"

import { IconButton } from "./icon-button"

/** An icon-only button named by a tooltip (Figma IconButton, `3:74`). */
const meta = {
  title: "Controls/IconButton",
  component: IconButton,
  args: {
    label: "Search a place",
    onClick: fn(),
    children: <Icon name="search" />,
  },
  parameters: { width: "fit" },
} satisfies Meta<typeof IconButton>

export default meta
type Story = StoryObj<typeof meta>

/**
 * Plain; a press calls `onClick`. Its tooltip is tested in
 * `icon-button.test.tsx`: hover in a story is flaky.
 */
export const Default: Story = {
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(
      canvas.getByRole("button", { name: "Search a place" })
    )
    await expect(args.onClick).toHaveBeenCalledOnce()
  },
}

/** On: the thing it opens is open. */
export const On: Story = {
  args: { on: true, label: "Close the table" },
  play: async ({ canvas }) => {
    await expect(
      canvas.getByRole("button", { name: "Close the table" })
    ).toHaveAttribute("aria-pressed", "true")
  },
}

/** Tile: on a panel heading. */
export const Tile: Story = {
  args: { kind: "tile", label: "Hide the panel" },
}
