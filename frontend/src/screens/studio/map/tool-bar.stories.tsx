import type { Meta, StoryObj } from "@storybook/react-vite"
import type { ComponentProps } from "react"
import { expect, fn, screen, waitFor } from "storybook/test"

import { controlled } from "@/test/controlled"

import type { MapTool } from "../studio-store"
import { ToolBar } from "./tool-bar"

/** The bar at the foot of the map (Figma ToolBar, `6:236`). */
const meta = {
  title: "Studio/Map/ToolBar",
  component: ToolBar,
  args: { tool: "select", onToolChange: fn() },
  decorators: [
    controlled<ComponentProps<typeof ToolBar>>(
      "onToolChange",
      (_current, tool: MapTool) => ({ tool })
    ),
    (Story) => (
      <div className="flex min-h-48 items-end justify-center">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof ToolBar>

export default meta
type Story = StoryObj<typeof meta>

/**
 * Select in hand, as the map opens. Comment is not built yet: drawn in the
 * normal icon colour, and its tooltip says so. Bookmark, Undo and Redo are
 * left out for now.
 */
export const SelectInHand: Story = {
  name: "Select in hand",
  play: async ({ canvas, userEvent }) => {
    await expect(
      canvas.getByRole("button", { name: "Select (V)" })
    ).toHaveAttribute("aria-pressed", "true")
    for (const gone of [/^Bookmark/, /^Undo/, /^Redo/])
      await expect(canvas.queryByRole("button", { name: gone })).toBeNull()
    const comment = canvas.getByRole("button", {
      name: "Comment: not built yet",
    })
    await userEvent.hover(comment)
    // Once its fade in has run: at its start it is still transparent.
    await waitFor(() =>
      expect(screen.getByText("Comment: not built yet")).toBeVisible()
    )
    // Not washed out: the same colour as the chevron beside the tool.
    await expect(getComputedStyle(comment).color).toBe(
      getComputedStyle(canvas.getByRole("button", { name: "Change the tool" }))
        .color
    )
  },
}

/**
 * The chevron changes the tool: the Lasso takes the first place and the
 * menu closes, so the next press on the map draws.
 */
export const LassoChosen: Story = {
  name: "Lasso chosen",
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(
      canvas.getByRole("button", { name: "Change the tool" })
    )
    await userEvent.click(
      await screen.findByRole("menuitemradio", { name: /Lasso/ })
    )
    await expect(args.onToolChange).toHaveBeenCalledWith("lasso")
    await expect(
      canvas.getByRole("button", { name: "Lasso (L)" })
    ).toBeVisible()
    await waitFor(() => expect(screen.queryByRole("menu")).toBeNull())
  },
}

/** One section whose map can be shown is selected: its geometry can be edited. */
export const WithEditGeometry: Story = {
  name: "With Edit geometry",
  args: { onEditGeometry: fn() },
  play: async ({ canvas, userEvent, args }) => {
    await userEvent.click(canvas.getByRole("button", { name: "Edit geometry" }))
    await expect(args.onEditGeometry).toHaveBeenCalledOnce()
  },
}
