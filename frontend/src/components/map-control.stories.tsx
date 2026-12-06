import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, fn } from "storybook/test"

import { Icon } from "./icons/icon"
import { MapControl } from "./map-control"
import { Button } from "./ui/button"

/**
 * Buttons floating over the map (Figma `MapControl`, `81:492`; shadcn
 * button-group). Ghost icon buttons inside, with separators in a group.
 */
const meta = {
  title: "Parts/MapControl",
  component: MapControl,
  args: { children: null },
  parameters: { width: "fit" },
} satisfies Meta<typeof MapControl>

export default meta
type Story = StoryObj<typeof meta>

const zoomIn = fn()
const zoomOut = fn()
const north = fn()

/** One button on its own: not a group. */
export const Single: Story = {
  args: {
    children: (
      <Button variant="ghost" size="icon" aria-label="Search the list">
        <Icon name="search" />
      </Button>
    ),
  },
  play: async ({ canvas }) => {
    await expect(canvas.queryByRole("group")).toBeNull()
  },
}

/** The zoom group: three buttons with separators; each press calls its own. */
export const ZoomGroup: Story = {
  name: "Zoom group",
  args: {
    label: "Zoom",
    children: [
      <Button
        key="in"
        variant="ghost"
        size="icon"
        aria-label="Zoom in"
        onClick={zoomIn}
      >
        <Icon name="plus" />
      </Button>,
      <Button
        key="out"
        variant="ghost"
        size="icon"
        aria-label="Zoom out"
        onClick={zoomOut}
      >
        <Icon name="minus" />
      </Button>,
      <Button
        key="north"
        variant="ghost"
        size="icon"
        aria-label="Reset north"
        onClick={north}
      >
        <Icon name="north" />
      </Button>,
    ],
  },
  play: async ({ canvas, userEvent }) => {
    const group = canvas.getByRole("group", { name: "Zoom" })
    await expect(group).toBeVisible()
    await userEvent.click(canvas.getByRole("button", { name: "Zoom in" }))
    await userEvent.click(canvas.getByRole("button", { name: "Zoom out" }))
    await userEvent.click(canvas.getByRole("button", { name: "Reset north" }))
    await expect(zoomIn).toHaveBeenCalledOnce()
    await expect(zoomOut).toHaveBeenCalledOnce()
    await expect(north).toHaveBeenCalledOnce()
  },
}
