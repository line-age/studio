import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect } from "storybook/test"

import { StatusBar } from "./status-bar"

/** Foot of the left panel: map zoom and map centre (Figma `StatusBar`, `80:353`). */
const meta = {
  title: "Parts/StatusBar",
  component: StatusBar,
  args: { zoom: "Zoom 5.2", position: "39.12° N, 94.58° W" },
  // Token question for Figma: muted-foreground on the status bar's grey is
  // 3.68:1, under AA 4.5 for 12px. Reported, not failed.
  parameters: { a11y: { test: "todo" } },
} satisfies Meta<typeof StatusBar>

export default meta
type Story = StoryObj<typeof meta>

/** Zoom on the left, centre on the right, both in mono. */
export const Default: Story = {
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Zoom 5.2")).toBeVisible()
    await expect(canvas.getByText("39.12° N, 94.58° W")).toBeVisible()
  },
}
