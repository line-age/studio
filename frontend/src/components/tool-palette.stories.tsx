import type { Meta, StoryObj } from "@storybook/react-vite"
import type { ComponentProps } from "react"
import { expect, fn } from "storybook/test"

import { controlled } from "@/test/controlled"

import { ToolPalette, type MapTool } from "./tool-palette"

/**
 * The map tools (Figma `ToolPalette` `81:518`, `ToolButton` `81:514`; shadcn
 * toggle-group). Exactly one is on. Studio shows only Select and Lasso.
 */
const meta = {
  title: "Parts/ToolPalette",
  component: ToolPalette,
  args: { value: "select", onValueChange: fn(), only: ["select", "lasso"] },
  decorators: [
    // Controlled: the tool pressed stays on.
    controlled<ComponentProps<typeof ToolPalette>>(
      "onValueChange",
      (_current, value: MapTool) => ({ value })
    ),
  ],
  parameters: { width: "fit" },
} satisfies Meta<typeof ToolPalette>

export default meta
type Story = StoryObj<typeof meta>

/** As Studio shows it: Select and Lasso, Select on. */
export const AsShown: Story = { name: "As shown" }

/** Every tool Figma draws, for when they work. */
export const EveryTool: Story = {
  name: "Every tool",
  args: { only: undefined },
}

/** Pressing Lasso turns it on and Select off; pressing it again keeps it on. */
export const PickLasso: Story = {
  name: "Pick Lasso",
  play: async ({ canvas, userEvent, args }) => {
    const select = canvas.getByRole("button", { name: "Select (V)" })
    const lasso = canvas.getByRole("button", { name: "Lasso (L)" })
    await expect(select).toHaveAttribute("aria-pressed", "true")
    await userEvent.click(lasso)
    await expect(args.onValueChange).toHaveBeenLastCalledWith("lasso")
    await expect(lasso).toHaveAttribute("aria-pressed", "true")
    await expect(select).toHaveAttribute("aria-pressed", "false")
    await userEvent.click(lasso)
    await expect(lasso).toHaveAttribute("aria-pressed", "true")
    await expect(args.onValueChange).toHaveBeenCalledOnce()
  },
}
